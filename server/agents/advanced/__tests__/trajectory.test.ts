import { describe, it, expect, beforeEach } from 'bun:test';
import { TrajectoryEngine } from '../trajectory-engine';
import type { StreamEvent, RunStopReason } from '../../stream-types';

function makeEvent(overrides: Partial<StreamEvent> & { type: StreamEvent['type'] }): StreamEvent {
  const base = {
    agentId: 'test-agent',
    runId: 'run-1',
    timestamp: new Date().toISOString(),
    iteration: 0,
  };
  switch (overrides.type) {
    case 'text_delta': return { ...base, type: 'text_delta', delta: 'hello', ...overrides } as StreamEvent;
    case 'thinking_delta': return { ...base, type: 'thinking_delta', delta: 'hmm', ...overrides } as StreamEvent;
    case 'tool_call': return { ...base, type: 'tool_call', name: 'get_weather', args: { city: 'NYC' }, toolCallId: 'tc-1', ...overrides } as StreamEvent;
    case 'tool_result': return { ...base, type: 'tool_result', name: 'get_weather', toolCallId: 'tc-1', result: 'sunny', durationMs: 100, ...overrides } as StreamEvent;
    case 'error': return { ...base, type: 'error', code: 'ERR', message: 'fail', fatal: false, ...overrides } as StreamEvent;
    case 'done': return { ...base, type: 'done', reason: 'completed' as RunStopReason, finalContent: 'done', totalIterations: 1, totalToolCalls: 1, totalDurationMs: 500, ...overrides } as StreamEvent;
  }
}

describe('TrajectoryEngine', () => {
  let engine: TrajectoryEngine;

  beforeEach(() => {
    engine = new TrajectoryEngine();
  });

  describe('record', () => {
    it('records a trajectory from events', () => {
      const events: StreamEvent[] = [
        makeEvent({ type: 'text_delta', delta: 'Hello' }),
        makeEvent({ type: 'tool_call', name: 'get_weather', toolCallId: 'tc-1' }),
        makeEvent({ type: 'tool_result', name: 'get_weather', toolCallId: 'tc-1', result: 'sunny' }),
        makeEvent({ type: 'text_delta', delta: 'The weather is sunny' }),
        makeEvent({ type: 'done', reason: 'completed' }),
      ];

      const record = engine.record(events, 'agent-1', 'run-1', 'Get weather');

      expect(record.id).toBeTruthy();
      expect(record.agentId).toBe('agent-1');
      expect(record.runId).toBe('run-1');
      expect(record.task).toBe('Get weather');
      expect(record.events).toHaveLength(5);
      expect(record.stats.totalEvents).toBe(5);
      expect(record.stats.toolCallCount).toBe(1);
      expect(record.events[0].type).toBe('text_delta');
      expect(record.events[0].data.delta).toBe('Hello');
    });

    it('computes stats correctly', () => {
      const events: StreamEvent[] = [
        makeEvent({ type: 'text_delta', delta: 'a' }),
        makeEvent({ type: 'error', message: 'err', code: 'E1' }),
        makeEvent({ type: 'tool_call', name: 't1', toolCallId: 't1' }),
        makeEvent({ type: 'tool_result', name: 't1', toolCallId: 't1', result: 'ok' }),
        makeEvent({ type: 'done', reason: 'completed' }),
      ];

      const record = engine.record(events, 'agent-1', 'run-1');

      expect(record.stats.totalEvents).toBe(5);
      expect(record.stats.toolCallCount).toBe(1);
      expect(record.stats.errorCount).toBe(1);
      expect(record.stats.totalDurationMs).toBe(500);
      expect(record.stats.stoppedReason).toBe('completed');
    });

    it('handles empty events', () => {
      const record = engine.record([], 'agent-1', 'run-1');
      expect(record.events).toHaveLength(0);
      expect(record.stats.totalEvents).toBe(0);
      expect(record.stats.toolCallCount).toBe(0);
    });
  });

  describe('getTrajectory / getTrajectoryByRunId', () => {
    it('gets by id and runId', () => {
      const events: StreamEvent[] = [makeEvent({ type: 'done', reason: 'completed' })];
      const record = engine.record(events, 'agent-1', 'run-42');

      expect(engine.getTrajectory(record.id)).toBeDefined();
      expect(engine.getTrajectory('nonexistent')).toBeUndefined();
      expect(engine.getTrajectoryByRunId('run-42')).toBeDefined();
      expect(engine.getTrajectoryByRunId('run-x')).toBeUndefined();
    });
  });

  describe('listTrajectories', () => {
    it('lists with filters', () => {
      engine.record([makeEvent({ type: 'done', reason: 'completed' })], 'agent-1', 'run-1', 'Task A', {}, ['urgent']);
      engine.record([makeEvent({ type: 'done', reason: 'completed' })], 'agent-2', 'run-2', 'Task B');
      engine.record([makeEvent({ type: 'done', reason: 'completed' })], 'agent-1', 'run-3', 'Task C');

      const all = engine.listTrajectories({ limit: 10 });
      expect(all.total).toBe(3);

      const filtered = engine.listTrajectories({ agentId: 'agent-1', limit: 10 });
      expect(filtered.total).toBe(2);

      const tagged = engine.listTrajectories({ tags: ['urgent'], limit: 10 });
      expect(tagged.total).toBe(1);

      const textSearch = engine.listTrajectories({ text: 'Task A', limit: 10 });
      expect(textSearch.total).toBe(1);

      const textSearch2 = engine.listTrajectories({ text: 'nonexistent', limit: 10 });
      expect(textSearch2.total).toBe(0);
    });

    it('paginates correctly', () => {
      for (let i = 0; i < 5; i++) {
        engine.record([makeEvent({ type: 'done', reason: 'completed' })], 'agent-1', `run-${i}`, `Task ${i}`);
      }

      const page1 = engine.listTrajectories({ limit: 2, offset: 0 });
      expect(page1.trajectories).toHaveLength(2);
      expect(page1.total).toBe(5);

      const page2 = engine.listTrajectories({ limit: 2, offset: 2 });
      expect(page2.trajectories).toHaveLength(2);

      const page3 = engine.listTrajectories({ limit: 2, offset: 4 });
      expect(page3.trajectories).toHaveLength(1);
    });
  });

  describe('deleteTrajectory', () => {
    it('deletes and cleans up replay sessions', () => {
      const record = engine.record([makeEvent({ type: 'done', reason: 'completed' })], 'agent-1', 'run-1');
      engine.createReplaySession(record.id, 'step');

      expect(engine.deleteTrajectory('nonexistent')).toBe(false);
      expect(engine.deleteTrajectory(record.id)).toBe(true);
      expect(engine.getTrajectory(record.id)).toBeUndefined();
      expect(engine.listReplaySessions(record.id)).toHaveLength(0);
    });
  });

  describe('replay sessions', () => {
    it('creates and steps through a session', () => {
      const events: StreamEvent[] = [
        makeEvent({ type: 'text_delta', delta: 'Hello', iteration: 0 }),
        makeEvent({ type: 'tool_call', name: 'get_weather', toolCallId: 'tc-1', iteration: 1 }),
        makeEvent({ type: 'tool_result', name: 'get_weather', toolCallId: 'tc-1', result: 'sunny', iteration: 1 }),
        makeEvent({ type: 'done', reason: 'completed', iteration: 2 }),
      ];
      const record = engine.record(events, 'agent-1', 'run-1');
      const session = engine.createReplaySession(record.id, 'step');

      expect(session).toBeDefined();
      expect(session!.session.mode).toBe('step');
      expect(session!.session.currentPosition).toBe(0);

      const step1 = engine.replayStep(session!.session.id);
      expect(step1).toBeDefined();
      expect(step1!.event.type).toBe('text_delta');
      expect(step1!.currentPosition).toBe(1);
      expect(step1!.isComplete).toBe(false);

      const step2 = engine.replayStep(session!.session.id);
      expect(step2!.event.type).toBe('tool_call');

      const step3 = engine.replayStep(session!.session.id);
      expect(step3!.event.type).toBe('tool_result');

      const step4 = engine.replayStep(session!.session.id);
      expect(step4!.event.type).toBe('done');
      expect(step4!.isComplete).toBe(true);

      const step5 = engine.replayStep(session!.session.id);
      expect(step5!.isComplete).toBe(true);
    });

    it('auto-replays all events', () => {
      const events: StreamEvent[] = [
        makeEvent({ type: 'text_delta', delta: 'a', iteration: 0 }),
        makeEvent({ type: 'done', reason: 'completed', iteration: 0 }),
      ];
      const record = engine.record(events, 'agent-1', 'run-1');
      const { session } = engine.createReplaySession(record.id, 'auto')!;

      const results = engine.replayAuto(session.id);
      expect(results).toHaveLength(2);
      expect(results![0].event.type).toBe('text_delta');
      expect(results![1].event.type).toBe('done');
      expect(results![1].isComplete).toBe(true);
    });

    it('jumps to position', () => {
      const events: StreamEvent[] = [
        makeEvent({ type: 'text_delta', delta: 'a', iteration: 0 }),
        makeEvent({ type: 'tool_call', name: 't1', toolCallId: 't1', iteration: 1 }),
        makeEvent({ type: 'tool_result', name: 't1', toolCallId: 't1', result: 'r', iteration: 1 }),
        makeEvent({ type: 'done', reason: 'completed', iteration: 2 }),
      ];
      const record = engine.record(events, 'agent-1', 'run-1');
      const { session } = engine.createReplaySession(record.id, 'jump')!;

      const jumped = engine.replayJump(session.id, 2);
      expect(jumped!.event.type).toBe('tool_result');
      expect(session.currentPosition).toBe(2);
    });

    it('handles invalid session', () => {
      expect(engine.replayStep('bad')).toBeUndefined();
      expect(engine.replayAuto('bad')).toBeUndefined();
      expect(engine.replayJump('bad', 0)).toBeUndefined();
    });

    it('handles missing trajectory', () => {
      const { session } = engine.createReplaySession('nonexistent', 'step') ?? {};
      expect(session).toBeUndefined();
    });

    it('pause/resume', () => {
      const events: StreamEvent[] = [makeEvent({ type: 'done', reason: 'completed' })];
      const record = engine.record(events, 'agent-1', 'run-1');
      const { session } = engine.createReplaySession(record.id, 'step')!;

      engine.pauseReplay(session.id);
      expect(engine.replayStep(session.id)).toBeUndefined();

      engine.resumeReplay(session.id);
      expect(engine.replayStep(session.id)).toBeDefined();
    });

    it('getReplaySession / deleteReplaySession / listReplaySessions', () => {
      const events: StreamEvent[] = [makeEvent({ type: 'done', reason: 'completed' })];
      const record = engine.record(events, 'agent-1', 'run-1');
      const { session } = engine.createReplaySession(record.id, 'step')!;

      expect(engine.getReplaySession(session.id)).toBeDefined();
      expect(engine.listReplaySessions(record.id)).toHaveLength(1);
      expect(engine.listReplaySessions()).toHaveLength(1);

      engine.deleteReplaySession(session.id);
      expect(engine.getReplaySession(session.id)).toBeUndefined();
    });
  });

  describe('export/import', () => {
    it('exports and imports trajectory JSON', async () => {
      const events: StreamEvent[] = [makeEvent({ type: 'done', reason: 'completed' })];
      const record = engine.record(events, 'agent-1', 'run-1', 'Export test');

      const json = await engine.exportTrajectory(record.id);
      expect(json).toBeTruthy();

      engine.clear();
      expect(engine.getHealth().trajectoryCount).toBe(0);

      const imported = await engine.importTrajectory(json!);
      expect(imported).toBeDefined();
      expect(imported!.id).toBe(record.id);
      expect(imported!.agentId).toBe('agent-1');
      expect(imported!.task).toBe('Export test');
      expect(imported!.events).toHaveLength(1);

      const invalid = await engine.importTrajectory('invalid json');
      expect(invalid).toBeUndefined();

      const missingFields = await engine.importTrajectory(JSON.stringify({ foo: 'bar' }));
      expect(missingFields).toBeUndefined();
    });
  });

  describe('getHealth', () => {
    it('reports health with counts', () => {
      const health = engine.getHealth();
      expect(health.status).toBe('healthy');
      expect(health.trajectoryCount).toBe(0);

      engine.record([makeEvent({ type: 'done', reason: 'completed' })], 'agent-1', 'run-1');

      const health2 = engine.getHealth();
      expect(health2.trajectoryCount).toBe(1);
      expect(health2.totalEvents).toBe(1);
      expect(health2.oldestTrajectory).toBeTruthy();
    });
  });
});
