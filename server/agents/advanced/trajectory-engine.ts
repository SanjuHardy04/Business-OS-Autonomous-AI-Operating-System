import type {
  TrajectoryRecord,
  TrajectoryEvent,
  TrajectoryStats,
  TrajectorySearchQuery,
  TrajectoryListResult,
  TrajectoryHealth,
  ReplaySession,
  ReplayStepResult,
  ReplayMode,
} from './trajectory-types';
import { EVENT_TYPES } from './trajectory-types';
import type { StreamEvent, RunStopReason } from '../stream-types';

function generateId(): string {
  return crypto.randomUUID();
}

function now(): string {
  return new Date().toISOString();
}

function streamEventToTrajectoryEvent(event: StreamEvent, index: number): TrajectoryEvent {
  const base = {
    iteration: event.iteration,
    timestamp: event.timestamp,
  };

  switch (event.type) {
    case 'text_delta':
      return { ...base, type: 'text_delta', data: { delta: event.delta } };
    case 'thinking_delta':
      return { ...base, type: 'thinking_delta', data: { delta: event.delta } };
    case 'tool_call':
      return { ...base, type: 'tool_call', data: { name: event.name, args: event.args, toolCallId: event.toolCallId } };
    case 'tool_result':
      return { ...base, type: 'tool_result', data: { name: event.name, toolCallId: event.toolCallId, result: event.result, error: event.error, durationMs: event.durationMs } };
    case 'error':
      return { ...base, type: 'error', data: { code: event.code, message: event.message, fatal: event.fatal } };
    case 'done':
      return { ...base, type: 'done', data: { reason: event.reason, finalContent: event.finalContent, totalIterations: event.totalIterations, totalToolCalls: event.totalToolCalls, totalDurationMs: event.totalDurationMs } };
  }
}

function extractStopReason(events: StreamEvent[]): RunStopReason {
  const done = events.find(e => e.type === 'done') as { reason: RunStopReason } | undefined;
  return done?.reason ?? 'completed';
}

function computeStats(events: StreamEvent[]): TrajectoryStats {
  const totalEvents = events.length;
  const toolCalls = events.filter(e => e.type === 'tool_call');
  const errors = events.filter(e => e.type === 'error');
  const doneEvent = events.find(e => e.type === 'done') as { totalDurationMs: number } | undefined;
  const iterSet = new Set(events.map(e => e.iteration));
  const maxIter = Math.max(0, ...iterSet);

  return {
    totalIterations: doneEvent ? Math.max(...events.filter(e => e.type === 'done').map(e => (e as unknown as { totalIterations: number }).totalIterations), maxIter + 1) : maxIter + 1,
    totalEvents,
    toolCallCount: toolCalls.length,
    errorCount: errors.length,
    totalDurationMs: doneEvent?.totalDurationMs ?? 0,
    stoppedReason: extractStopReason(events),
    tokenEstimate: 0,
  };
}

export class TrajectoryEngine {
  private trajectories: Map<string, TrajectoryRecord> = new Map();
  private replaySessions: Map<string, ReplaySession> = new Map();

  record(events: StreamEvent[], agentId: string, runId: string, task?: string, metadata?: Record<string, unknown>, tags?: string[]): TrajectoryRecord {
    const id = generateId();
    const ts = now();
    const trajectoryEvents = events.map((e, i) => streamEventToTrajectoryEvent(e, i));
    const stats = computeStats(events);

    const record: TrajectoryRecord = {
      id,
      agentId,
      runId,
      task: task ?? '',
      events: trajectoryEvents,
      stats,
      metadata: metadata ?? {},
      createdAt: ts,
      updatedAt: ts,
      tags: tags ?? [],
    };

    this.trajectories.set(id, record);
    return record;
  }

  getTrajectory(id: string): TrajectoryRecord | undefined {
    return this.trajectories.get(id);
  }

  getTrajectoryByRunId(runId: string): TrajectoryRecord | undefined {
    for (const t of this.trajectories.values()) {
      if (t.runId === runId) return t;
    }
    return undefined;
  }

  listTrajectories(query?: TrajectorySearchQuery): TrajectoryListResult {
    let list = Array.from(this.trajectories.values());

    const limit = query?.limit ?? 50;
    const offset = query?.offset ?? 0;

    if (query?.agentId) {
      list = list.filter(t => t.agentId === query.agentId);
    }
    if (query?.tags && query.tags.length > 0) {
      list = list.filter(t => query.tags!.some(tag => t.tags.includes(tag)));
    }
    if (query?.text) {
      const lower = query.text.toLowerCase();
      list = list.filter(t =>
        t.task.toLowerCase().includes(lower) ||
        t.events.some(e =>
          JSON.stringify(e.data).toLowerCase().includes(lower)
        )
      );
    }
    if (query?.eventType) {
      list = list.filter(t => t.events.some(e => e.type === query.eventType));
    }
    if (query?.dateFrom) {
      const from = new Date(query.dateFrom).getTime();
      list = list.filter(t => new Date(t.createdAt).getTime() >= from);
    }
    if (query?.dateTo) {
      const to = new Date(query.dateTo).getTime();
      list = list.filter(t => new Date(t.createdAt).getTime() <= to);
    }

    list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const total = list.length;
    const trajectories = list.slice(offset, offset + limit);

    return { trajectories, total, limit, offset };
  }

  deleteTrajectory(id: string): boolean {
    const existed = this.trajectories.has(id);
    this.trajectories.delete(id);
    for (const [sId, session] of this.replaySessions) {
      if (session.trajectoryId === id) {
        this.replaySessions.delete(sId);
      }
    }
    return existed;
  }

  createReplaySession(trajectoryId: string, mode: ReplayMode = 'step', speed: number = 1): { session: ReplaySession; trajectory: TrajectoryRecord } | undefined {
    const trajectory = this.trajectories.get(trajectoryId);
    if (!trajectory) return undefined;

    const id = generateId();
    const ts = now();

    const session: ReplaySession = {
      id,
      trajectoryId,
      mode,
      speed: Math.max(0.1, Math.min(10, speed)),
      currentPosition: 0,
      isPaused: false,
      startedAt: ts,
      lastStepAt: ts,
    };

    this.replaySessions.set(id, session);
    return { session, trajectory: { ...trajectory } };
  }

  replayStep(sessionId: string): ReplayStepResult | undefined {
    const session = this.replaySessions.get(sessionId);
    if (!session) return undefined;
    if (session.isPaused) return undefined;

    const trajectory = this.trajectories.get(session.trajectoryId);
    if (!trajectory) return undefined;

    if (session.currentPosition >= trajectory.events.length) {
      const lastEvent = trajectory.events[trajectory.events.length - 1];
      return {
        sessionId,
        event: lastEvent,
        currentPosition: trajectory.events.length,
        totalEvents: trajectory.events.length,
        isComplete: true,
      };
    }

    const event = trajectory.events[session.currentPosition];
    session.currentPosition += 1;
    session.lastStepAt = now();

    return {
      sessionId,
      event,
      currentPosition: session.currentPosition,
      totalEvents: trajectory.events.length,
      isComplete: session.currentPosition >= trajectory.events.length,
    };
  }

  replayAuto(sessionId: string): ReplayStepResult[] | undefined {
    const session = this.replaySessions.get(sessionId);
    if (!session) return undefined;
    if (session.isPaused) return undefined;

    const trajectory = this.trajectories.get(session.trajectoryId);
    if (!trajectory) return undefined;

    const results: ReplayStepResult[] = [];
    const events = trajectory.events.slice(session.currentPosition);

    for (const event of events) {
      session.currentPosition += 1;
      session.lastStepAt = now();
      results.push({
        sessionId,
        event,
        currentPosition: session.currentPosition,
        totalEvents: trajectory.events.length,
        isComplete: session.currentPosition >= trajectory.events.length,
      });
    }

    return results;
  }

  replayJump(sessionId: string, position: number): ReplayStepResult | undefined {
    const session = this.replaySessions.get(sessionId);
    if (!session) return undefined;

    const trajectory = this.trajectories.get(session.trajectoryId);
    if (!trajectory) return undefined;

    const clampedPos = Math.max(0, Math.min(position, trajectory.events.length));
    session.currentPosition = clampedPos;
    session.lastStepAt = now();

    if (clampedPos >= trajectory.events.length) {
      const lastEvent = trajectory.events[trajectory.events.length - 1];
      return {
        sessionId,
        event: lastEvent,
        currentPosition: trajectory.events.length,
        totalEvents: trajectory.events.length,
        isComplete: true,
      };
    }

    return {
      sessionId,
      event: trajectory.events[clampedPos],
      currentPosition: clampedPos,
      totalEvents: trajectory.events.length,
      isComplete: false,
    };
  }

  pauseReplay(sessionId: string): boolean {
    const session = this.replaySessions.get(sessionId);
    if (!session) return false;
    session.isPaused = true;
    return true;
  }

  resumeReplay(sessionId: string): boolean {
    const session = this.replaySessions.get(sessionId);
    if (!session) return false;
    session.isPaused = false;
    return true;
  }

  getReplaySession(sessionId: string): ReplaySession | undefined {
    return this.replaySessions.get(sessionId);
  }

  deleteReplaySession(sessionId: string): boolean {
    return this.replaySessions.delete(sessionId);
  }

  listReplaySessions(trajectoryId?: string): ReplaySession[] {
    const sessions = Array.from(this.replaySessions.values());
    if (trajectoryId) {
      return sessions.filter(s => s.trajectoryId === trajectoryId);
    }
    return sessions;
  }

  searchTrajectories(query: TrajectorySearchQuery): TrajectoryListResult {
    return this.listTrajectories(query);
  }

  async exportTrajectory(id: string): Promise<string | undefined> {
    const trajectory = this.trajectories.get(id);
    if (!trajectory) return undefined;
    return JSON.stringify(trajectory, null, 2);
  }

  async importTrajectory(json: string): Promise<TrajectoryRecord | undefined> {
    try {
      const data = JSON.parse(json);
      if (!data.id || !data.agentId || !data.runId || !Array.isArray(data.events)) {
        return undefined;
      }
      const record: TrajectoryRecord = {
        id: data.id,
        agentId: data.agentId,
        runId: data.runId,
        task: data.task ?? '',
        events: data.events,
        stats: data.stats ?? computeStats([]),
        metadata: data.metadata ?? {},
        createdAt: data.createdAt ?? now(),
        updatedAt: now(),
        tags: data.tags ?? [],
      };
      this.trajectories.set(record.id, record);
      return record;
    } catch {
      return undefined;
    }
  }

  getHealth(): TrajectoryHealth {
    const list = Array.from(this.trajectories.values());
    const totalEvents = list.reduce((sum, t) => sum + t.events.length, 0);
    const sorted = [...list].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    return {
      status: 'healthy',
      trajectoryCount: list.length,
      totalEvents,
      oldestTrajectory: sorted.length > 0 ? sorted[0].id : null,
      newestTrajectory: sorted.length > 0 ? sorted[sorted.length - 1].id : null,
    };
  }

  clear(): void {
    this.trajectories.clear();
    this.replaySessions.clear();
  }
}

export const trajectoryEngine = new TrajectoryEngine();
