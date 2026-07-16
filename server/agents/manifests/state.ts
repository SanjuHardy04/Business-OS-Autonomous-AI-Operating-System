import { z } from 'zod';

export const AGENT_STATUSES = ['idle', 'running', 'paused', 'errored', 'stopping'] as const;
export type AgentStatus = (typeof AGENT_STATUSES)[number];

export const AgentStateSchema = z.object({
  agentId: z.string().min(1),
  status: z.enum(AGENT_STATUSES).default('idle'),
  lastActive: z.number().default(0),
  lastStartedAt: z.number().default(0),
  lastStoppedAt: z.number().default(0),
  configVersion: z.number().int().nonnegative().default(1),
  currentTask: z.string().max(256).optional(),
  errorMessage: z.string().max(1024).optional(),
  errorCount: z.number().int().nonnegative().default(0),
  errorAt: z.number().default(0),
  runCount: z.number().int().nonnegative().default(0),
  successfulRuns: z.number().int().nonnegative().default(0),
  failedRuns: z.number().int().nonnegative().default(0),
  totalRuntimeMs: z.number().nonnegative().default(0),
  metadata: z.record(z.string(), z.unknown()).default({}),
});

export type AgentState = z.infer<typeof AgentStateSchema>;

const TRANSITIONS: Record<AgentStatus, AgentStatus[]> = {
  idle: ['running'],
  running: ['idle', 'paused', 'errored', 'stopping'],
  paused: ['running', 'idle'],
  errored: ['idle', 'running'],
  stopping: ['idle', 'errored'],
};

export function canTransition(from: AgentStatus, to: AgentStatus): boolean {
  if (from === to) return true;
  return TRANSITIONS[from]?.includes(to) ?? false;
}

export function getValidTransitions(status: AgentStatus): AgentStatus[] {
  return TRANSITIONS[status] ?? [];
}

export class AgentStateStore {
  private states = new Map<string, AgentState>();

  constructor() {
    this.seedDefaults();
  }

  private seedDefaults(): void {
    const defaultAgents = ['ceo-ai', 'execops-head-ai', 'execops-scheduler-ai'];
    for (const id of defaultAgents) {
      this.states.set(id, AgentStateSchema.parse({
        agentId: id,
        status: 'idle',
        lastActive: 0,
        configVersion: 1,
      }));
    }
  }

  get(id: string): AgentState | undefined {
    return this.states.get(id);
  }

  upsert(id: string, partial: Partial<AgentState>): AgentState {
    const existing = this.states.get(id);
    const merged = { ...(existing || { agentId: id }), ...partial, agentId: id };
    const state = AgentStateSchema.parse(merged);
    this.states.set(id, state);
    return state;
  }

  updateStatus(id: string, newStatus: AgentStatus, extra?: Partial<AgentState>): AgentState | null {
    const existing = this.states.get(id);
    if (!existing) return null;
    if (!canTransition(existing.status, newStatus)) return null;

    const update: Partial<AgentState> = {
      ...extra,
      status: newStatus,
      lastActive: Date.now(),
    };

    if (newStatus === 'running') {
      update.lastStartedAt = Date.now();
      update.runCount = (existing.runCount || 0) + 1;
    }
    if (newStatus === 'idle') {
      update.lastStoppedAt = Date.now();
      if (existing.lastStartedAt > 0) {
        update.totalRuntimeMs = (existing.totalRuntimeMs || 0) + (Date.now() - existing.lastStartedAt);
      }
    }
    if (newStatus === 'errored') {
      update.errorCount = (existing.errorCount || 0) + 1;
      update.errorAt = Date.now();
      update.failedRuns = (existing.failedRuns || 0) + 1;
    }

    return this.upsert(id, update);
  }

  recordSuccess(id: string): AgentState | null {
    const existing = this.states.get(id);
    if (!existing) return null;
    return this.upsert(id, {
      successfulRuns: (existing.successfulRuns || 0) + 1,
      lastActive: Date.now(),
    });
  }

  recordError(id: string, errorMessage: string): AgentState | null {
    const existing = this.states.get(id);
    if (!existing) return null;
    return this.upsert(id, {
      status: 'errored',
      errorMessage,
      errorAt: Date.now(),
      errorCount: (existing.errorCount || 0) + 1,
      failedRuns: (existing.failedRuns || 0) + 1,
      lastActive: Date.now(),
    });
  }

  incrementConfigVersion(id: string): AgentState | null {
    const existing = this.states.get(id);
    if (!existing) return null;
    return this.upsert(id, { configVersion: (existing.configVersion || 1) + 1 });
  }

  list(): AgentState[] {
    return [...this.states.values()];
  }

  listByStatus(status: AgentStatus): AgentState[] {
    return this.list().filter((s) => s.status === status);
  }

  remove(id: string): boolean {
    return this.states.delete(id);
  }

  clear(): void {
    this.states.clear();
  }

  getHealth() {
    const all = this.list();
    return {
      total: all.length,
      running: all.filter((s) => s.status === 'running').length,
      paused: all.filter((s) => s.status === 'paused').length,
      errored: all.filter((s) => s.status === 'errored').length,
      idle: all.filter((s) => s.status === 'idle').length,
    };
  }

  getStats(): { totalStateChanges: number; totalRunCount: number; totalErrors: number; totalRuntimeMs: number } {
    const all = this.list();
    return {
      totalStateChanges: 0,
      totalRunCount: all.reduce((a, s) => a + (s.runCount || 0), 0),
      totalErrors: all.reduce((a, s) => a + (s.errorCount || 0), 0),
      totalRuntimeMs: all.reduce((a, s) => a + (s.totalRuntimeMs || 0), 0),
    };
  }
}
