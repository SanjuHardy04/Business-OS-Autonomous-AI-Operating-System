import { describe, test, expect, beforeEach } from 'bun:test';
import { LifecycleManager, steeringController } from '..';

function freshManager(): LifecycleManager {
  const mgr = new LifecycleManager();
  steeringController.clear('test-agent');
  steeringController.clear('other-agent');
  return mgr;
}

describe('LifecycleManager', () => {
  let manager: LifecycleManager;

  beforeEach(() => {
    manager = freshManager();
  });

  describe('initial state', () => {
    test('unknown agent returns idle', () => {
      expect(manager.getState('unknown')).toBe('idle');
    });

    test('getRecord returns undefined for unknown agent', () => {
      expect(manager.getRecord('unknown')).toBeUndefined();
    });

    test('getAllRecords returns empty initially', () => {
      expect(manager.getAllRecords()).toEqual([]);
    });
  });

  describe('state transitions', () => {
    test('start transitions idle -> running', () => {
      const record = manager.start('test-agent');
      expect(record.state).toBe('running');
      expect(record.agentId).toBe('test-agent');
      expect(record.startedAt).not.toBeNull();
      expect(record.error).toBeNull();
      expect(manager.getState('test-agent')).toBe('running');
    });

    test('start sets steering signal to RUN', () => {
      manager.start('test-agent');
      expect(steeringController.getSignal('test-agent')).toBe('RUN');
    });

    test('start with runId stores it', () => {
      const record = manager.start('test-agent', 'run-123');
      expect(record.currentRunId).toBe('run-123');
    });

    test('pause transitions running -> paused', () => {
      manager.start('test-agent');
      const record = manager.pause('test-agent');
      expect(record.state).toBe('paused');
      expect(manager.getState('test-agent')).toBe('paused');
    });

    test('pause sets steering signal to PAUSE', () => {
      manager.start('test-agent');
      manager.pause('test-agent');
      expect(steeringController.getSignal('test-agent')).toBe('PAUSE');
    });

    test('resume transitions paused -> running', () => {
      manager.start('test-agent');
      manager.pause('test-agent');
      const record = manager.resume('test-agent');
      expect(record.state).toBe('running');
      expect(manager.getState('test-agent')).toBe('running');
    });

    test('resume sets steering signal to RUN', () => {
      manager.start('test-agent');
      manager.pause('test-agent');
      manager.resume('test-agent');
      expect(steeringController.getSignal('test-agent')).toBe('RUN');
    });

    test('stop transitions running -> stopping', () => {
      manager.start('test-agent');
      const record = manager.stop('test-agent');
      expect(record.state).toBe('stopping');
      expect(manager.getState('test-agent')).toBe('stopping');
    });

    test('stop sets steering signal to STOP', () => {
      manager.start('test-agent');
      manager.stop('test-agent');
      expect(steeringController.getSignal('test-agent')).toBe('STOP');
    });

    test('markStopped transitions stopping -> stopped', () => {
      manager.start('test-agent');
      manager.stop('test-agent');
      const record = manager.markStopped('test-agent');
      expect(record.state).toBe('stopped');
      expect(manager.getState('test-agent')).toBe('stopped');
    });

    test('markError transitions running -> errored', () => {
      manager.start('test-agent');
      const record = manager.markError('test-agent', 'Something failed');
      expect(record.state).toBe('errored');
      expect(record.error).toBe('Something failed');
      expect(manager.getState('test-agent')).toBe('errored');
    });

    test('markError sets steering signal to STOP', () => {
      manager.start('test-agent');
      manager.markError('test-agent', 'fail');
      expect(steeringController.getSignal('test-agent')).toBe('STOP');
    });

    test('reset transitions errored -> idle', () => {
      manager.start('test-agent');
      manager.markError('test-agent', 'fail');
      const record = manager.reset('test-agent');
      expect(record.state).toBe('idle');
      expect(manager.getState('test-agent')).toBe('idle');
    });

    test('reset clears steering signal', () => {
      manager.start('test-agent');
      manager.markError('test-agent', 'fail');
      manager.reset('test-agent');
      expect(steeringController.getSignal('test-agent')).toBe('RUN');
    });

    test('restart on stopped agent transitions to running', () => {
      manager.start('test-agent');
      manager.stop('test-agent');
      manager.markStopped('test-agent');
      const record = manager.restart('test-agent');
      expect(record.state).toBe('running');
    });

    test('restart preserves runId', () => {
      manager.start('test-agent', 'run-1');
      manager.stop('test-agent');
      manager.markStopped('test-agent');
      const record = manager.restart('test-agent', 'run-2');
      expect(record.currentRunId).toBe('run-2');
    });

    test('can stop from paused state', () => {
      manager.start('test-agent');
      manager.pause('test-agent');
      const record = manager.stop('test-agent');
      expect(record.state).toBe('stopping');
    });

    test('can markError from paused state', () => {
      manager.start('test-agent');
      manager.pause('test-agent');
      const record = manager.markError('test-agent', 'err');
      expect(record.state).toBe('errored');
    });
  });

  describe('invalid transitions', () => {
    test('cannot pause an idle agent', () => {
      expect(() => manager.pause('test-agent')).toThrow('Invalid lifecycle transition');
    });

    test('cannot stop an idle agent', () => {
      expect(() => manager.stop('test-agent')).toThrow('Invalid lifecycle transition');
    });

    test('cannot resume an idle agent', () => {
      expect(() => manager.resume('test-agent')).toThrow('Invalid lifecycle transition');
    });

    test('cannot resume a running agent', () => {
      manager.start('test-agent');
      expect(() => manager.resume('test-agent')).toThrow('Invalid lifecycle transition');
    });

    test('cannot pause a stopped agent', () => {
      manager.start('test-agent');
      manager.stop('test-agent');
      manager.markStopped('test-agent');
      expect(() => manager.pause('test-agent')).toThrow('Invalid lifecycle transition');
    });

    test('cannot start an already running agent', () => {
      manager.start('test-agent');
      expect(() => manager.start('test-agent')).toThrow('Invalid lifecycle transition');
    });

    test('cannot markStopped without stopping first', () => {
      manager.start('test-agent');
      expect(() => manager.markStopped('test-agent')).toThrow('Invalid lifecycle transition');
    });
  });

  describe('guards', () => {
    test('canStart returns true for idle agent', () => {
      expect(manager.canStart('test-agent')).toBe(true);
    });

    test('canStart returns false for running agent', () => {
      manager.start('test-agent');
      expect(manager.canStart('test-agent')).toBe(false);
    });

    test('canPause returns true for running agent', () => {
      manager.start('test-agent');
      expect(manager.canPause('test-agent')).toBe(true);
    });

    test('canPause returns false for idle agent', () => {
      expect(manager.canPause('test-agent')).toBe(false);
    });

    test('canStop returns true for running agent', () => {
      manager.start('test-agent');
      expect(manager.canStop('test-agent')).toBe(true);
    });

    test('canStop returns false for idle agent', () => {
      expect(manager.canStop('test-agent')).toBe(false);
    });

    test('canStop returns true for paused agent', () => {
      manager.start('test-agent');
      manager.pause('test-agent');
      expect(manager.canStop('test-agent')).toBe(true);
    });
  });

  describe('event callbacks', () => {
    test('fires on start', () => {
      const events: string[] = [];
      manager.onEvent(e => events.push(`${e.from}->${e.to}`));
      manager.start('test-agent');
      expect(events).toContain('idle->running');
    });

    test('fires on pause', () => {
      const events: string[] = [];
      manager.onEvent(e => events.push(`${e.from}->${e.to}`));
      manager.start('test-agent');
      manager.pause('test-agent');
      expect(events).toContain('running->paused');
    });

    test('fires on error with error message', () => {
      const events: LifecycleEvent[] = [];
      manager.onEvent(e => events.push(e));
      manager.start('test-agent');
      manager.markError('test-agent', 'boom');
      const errorEvent = events.find(e => e.type === 'lifecycle:error');
      expect(errorEvent).toBeDefined();
      expect(errorEvent!.error).toBe('boom');
    });

    test('fires correct event types for each transition', () => {
      const events: LifecycleEvent[] = [];
      manager.onEvent(e => events.push(e));
      manager.start('test-agent', 'r1');
      expect(events[0].type).toBe('lifecycle:start');
      manager.pause('test-agent');
      expect(events[1].type).toBe('lifecycle:pause');
      manager.resume('test-agent');
      expect(events[2].type).toBe('lifecycle:resume');
      manager.stop('test-agent');
      expect(events[3].type).toBe('lifecycle:stop');
      manager.markStopped('test-agent');
      expect(events[4].type).toBe('lifecycle:stopped');
    });

    test('allows multiple listeners', () => {
      let count = 0;
      manager.onEvent(() => count++);
      manager.onEvent(() => count++);
      manager.start('test-agent');
      expect(count).toBe(2);
    });

    test('bad listener does not crash manager', () => {
      manager.onEvent(() => { throw new Error('bad'); });
      manager.onEvent((e) => {
        expect(e.from).toBe('idle');
      });
      manager.start('test-agent');
    });
  });

  describe('getAllRecords', () => {
    test('returns all tracked agents', () => {
      manager.start('agent-a');
      manager.start('agent-b');
      const all = manager.getAllRecords();
      expect(all).toHaveLength(2);
      expect(all.map(r => r.agentId).sort()).toEqual(['agent-a', 'agent-b']);
    });

    test('records reflect latest state', () => {
      manager.start('test-agent');
      manager.pause('test-agent');
      const records = manager.getAllRecords();
      expect(records[0].state).toBe('paused');
    });
  });

  describe('startedAt preservation', () => {
    test('startedAt is preserved across pause/resume', () => {
      const r1 = manager.start('test-agent');
      const started = r1.startedAt;
      manager.pause('test-agent');
      const r3 = manager.resume('test-agent');
      expect(r3.startedAt).toBe(started);
    });

    test('startedAt is null for agents that never ran', () => {
      const record = manager.getRecord('test-agent');
      expect(record).toBeUndefined();
    });
  });

  describe('independent agents', () => {
    test('states are isolated per agent', () => {
      manager.start('agent-a');
      manager.start('agent-b');
      manager.pause('agent-a');
      expect(manager.getState('agent-a')).toBe('paused');
      expect(manager.getState('agent-b')).toBe('running');
    });
  });
});

import type { LifecycleEvent, LifecycleState } from '../lifecycle';