import { steeringController } from './steering';
import { logger } from '../observability/logger';

export const LIFECYCLE_STATES = [
  'idle',
  'running',
  'paused',
  'stopping',
  'stopped',
  'errored',
] as const;

export type LifecycleState = typeof LIFECYCLE_STATES[number];

const VALID_TRANSITIONS: Record<LifecycleState, LifecycleState[]> = {
  idle: ['running', 'errored'],
  running: ['paused', 'stopping', 'errored'],
  paused: ['running', 'stopping', 'errored'],
  stopping: ['stopped', 'errored'],
  stopped: ['running', 'idle', 'errored'],
  errored: ['idle', 'running'],
};

export interface LifecycleRecord {
  agentId: string;
  state: LifecycleState;
  startedAt: string | null;
  lastTransitionAt: string;
  currentRunId: string | null;
  error: string | null;
}

export type LifecycleEventType =
  | 'lifecycle:start'
  | 'lifecycle:pause'
  | 'lifecycle:resume'
  | 'lifecycle:stop'
  | 'lifecycle:stopped'
  | 'lifecycle:error'
  | 'lifecycle:reset';

export interface LifecycleEvent {
  type: LifecycleEventType;
  agentId: string;
  from: LifecycleState;
  to: LifecycleState;
  timestamp: string;
  runId?: string;
  error?: string;
}

export type LifecycleCallback = (event: LifecycleEvent) => void;

function now(): string {
  return new Date().toISOString();
}

export class LifecycleManager {
  private records = new Map<string, LifecycleRecord>();
  private listeners: LifecycleCallback[] = [];

  onEvent(cb: LifecycleCallback): void {
    this.listeners.push(cb);
  }

  private emit(event: LifecycleEvent): void {
    for (const cb of this.listeners) {
      try {
        cb(event);
      } catch {
      }
    }
  }

  getRecord(agentId: string): LifecycleRecord | undefined {
    return this.records.get(agentId);
  }

  getState(agentId: string): LifecycleState {
    return this.records.get(agentId)?.state ?? 'idle';
  }

  getAllRecords(): LifecycleRecord[] {
    return Array.from(this.records.values());
  }

  private transition(agentId: string, to: LifecycleState, runId?: string, error?: string): LifecycleRecord {
    const current = this.records.get(agentId);
    const from = current?.state ?? 'idle';
    if (!VALID_TRANSITIONS[from]?.includes(to)) {
      throw new Error(`Invalid lifecycle transition: ${from} → ${to} for agent "${agentId}"`);
    }
    const record: LifecycleRecord = {
      agentId,
      state: to,
      startedAt: current?.startedAt ?? (to === 'running' ? now() : null),
      lastTransitionAt: now(),
      currentRunId: runId ?? current?.currentRunId ?? null,
      error: error ?? null,
    };
    this.records.set(agentId, record);

    const eventType = this.toEventType(from, to);
    this.emit({ type: eventType, agentId, from, to, timestamp: now(), runId, error });

    logger.info('lifecycle', `Agent "${agentId}": ${from} → ${to}${runId ? ` (run: ${runId})` : ''}${error ? ` error: ${error}` : ''}`);
    return record;
  }

  private toEventType(from: LifecycleState, to: LifecycleState): LifecycleEventType {
    if (to === 'running' && from === 'paused') return 'lifecycle:resume';
    if (to === 'running' && from !== 'running') return 'lifecycle:start';
    if (to === 'paused') return 'lifecycle:pause';
    if (to === 'stopping') return 'lifecycle:stop';
    if (to === 'stopped') return 'lifecycle:stopped';
    if (to === 'errored') return 'lifecycle:error';
    if (to === 'idle') return 'lifecycle:reset';
    return 'lifecycle:start';
  }

  start(agentId: string, runId?: string): LifecycleRecord {
    const record = this.transition(agentId, 'running', runId);
    steeringController.setSignal(agentId, 'RUN', 'Lifecycle start');
    return record;
  }

  pause(agentId: string): LifecycleRecord {
    const record = this.transition(agentId, 'paused');
    steeringController.setSignal(agentId, 'PAUSE', 'Lifecycle pause');
    return record;
  }

  resume(agentId: string): LifecycleRecord {
    const current = this.records.get(agentId);
    if (current?.state !== 'paused') {
      throw new Error(`Invalid lifecycle transition: ${current?.state ?? 'idle'} → running for agent "${agentId}" (resume only valid from paused)`);
    }
    const record = this.transition(agentId, 'running');
    steeringController.setSignal(agentId, 'RUN', 'Lifecycle resume');
    return record;
  }

  stop(agentId: string): LifecycleRecord {
    const record = this.transition(agentId, 'stopping');
    steeringController.setSignal(agentId, 'STOP', 'Lifecycle stop');
    return record;
  }

  markStopped(agentId: string): LifecycleRecord {
    return this.transition(agentId, 'stopped');
  }

  markError(agentId: string, error: string): LifecycleRecord {
    const record = this.transition(agentId, 'errored', undefined, error);
    steeringController.setSignal(agentId, 'STOP', `Lifecycle error: ${error}`);
    return record;
  }

  reset(agentId: string): LifecycleRecord {
    steeringController.clear(agentId);
    return this.transition(agentId, 'idle');
  }

  restart(agentId: string, runId?: string): LifecycleRecord {
    const current = this.records.get(agentId);
    if (current?.state === 'running') {
      steeringController.setSignal(agentId, 'RESTART', 'Lifecycle restart');
      const record = this.stop(agentId);
      return { ...record, currentRunId: runId ?? record.currentRunId };
    }
    if (current?.state === 'stopping') {
      steeringController.setSignal(agentId, 'RESTART', 'Lifecycle restart');
      return this.transition(agentId, 'running', runId);
    }
    const record = this.transition(agentId, 'running', runId);
    steeringController.setSignal(agentId, 'RUN', 'Lifecycle restart');
    return record;
  }

  canStart(agentId: string): boolean {
    const state = this.getState(agentId);
    return VALID_TRANSITIONS[state]?.includes('running') ?? false;
  }

  canPause(agentId: string): boolean {
    const state = this.getState(agentId);
    return VALID_TRANSITIONS[state]?.includes('paused') ?? false;
  }

  canStop(agentId: string): boolean {
    const state = this.getState(agentId);
    return VALID_TRANSITIONS[state]?.includes('stopping') ?? false;
  }
}

export const lifecycleManager = new LifecycleManager();
