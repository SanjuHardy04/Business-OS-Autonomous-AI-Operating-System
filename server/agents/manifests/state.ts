import { z } from 'zod';

export const AGENT_STATUSES = ['idle', 'running', 'paused', 'errored', 'offline'] as const;
export type AgentStatus = (typeof AGENT_STATUSES)[number];

export const VALID_TRANSITIONS: Record<AgentStatus, AgentStatus[]> = {
  idle: ['running', 'offline'],
  running: ['idle', 'paused', 'errored', 'offline'],
  paused: ['running', 'idle', 'offline'],
  errored: ['idle', 'running', 'offline'],
  offline: ['idle', 'running'],
};

export const AgentStateEntrySchema = z.object({
  agentId: z.string().min(1).max(64),
  status: z.enum(AGENT_STATUSES),
  previousStatus: z.enum(AGENT_STATUSES).optional(),
  configVersion: z.number().int().nonnegative().default(0),
  lastActiveAt: z.number().default(0),
  startedAt: z.number().optional(),
  error: z.string().max(1024).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  updatedAt: z.number(),
});

export type AgentStateEntry = z.infer<typeof AgentStateEntrySchema>;

export class AgentStateStore {
  private states = new Map<string, AgentStateEntry>();
  private history = new Map<string, AgentStateEntry[]>();
  private maxHistory = 100;

  setMaxHistory(n: number): void {
    this.maxHistory = Math.max(1, n);
  }

  get(agentId: string): AgentStateEntry | null {
    return this.states.get(agentId) || null;
  }

  list(): AgentStateEntry[] {
    return [...this.states.values()];
  }

  listByStatus(status: AgentStatus): AgentStateEntry[] {
    return this.list().filter((s) => s.status === status);
  }

  async transition(
    agentId: string,
    newStatus: AgentStatus,
    options?: { error?: string; configVersion?: number; metadata?: Record<string, unknown> },
  ): Promise<{ old: AgentStateEntry | null; entry: AgentStateEntry }> {
    const old = this.states.get(agentId) || null;

    if (old) {
      const allowed = VALID_TRANSITIONS[old.status];
      if (!allowed.includes(newStatus)) {
        throw new StateTransitionError(old.status, newStatus, agentId);
      }
    }

    const now = Date.now();
    const entry: AgentStateEntry = {
      agentId,
      status: newStatus,
      previousStatus: old?.status,
      configVersion: options?.configVersion ?? old?.configVersion ?? 0,
      lastActiveAt: newStatus === 'running' ? now : old?.lastActiveAt ?? 0,
      startedAt: newStatus === 'running' ? (old?.startedAt ?? now) : old?.startedAt,
      error: newStatus === 'errored' ? (options?.error ?? 'Unknown error') : undefined,
      metadata: { ...(old?.metadata || {}), ...(options?.metadata || {}) },
      updatedAt: now,
    };
    if (entry.metadata && Object.keys(entry.metadata).length === 0) entry.metadata = undefined;

    if (newStatus === 'idle' && old?.startedAt) {
      this.recordSessionDuration(agentId, now - old.startedAt);
    }

    this.states.set(agentId, entry);
    this.pushHistory(agentId, entry);

    return { old, entry };
  }

  async setStatus(
    agentId: string,
    status: AgentStatus,
    error?: string,
  ): Promise<{ old: AgentStateEntry | null; entry: AgentStateEntry }> {
    return this.transition(agentId, status, { error });
  }

  async bumpConfigVersion(agentId: string): Promise<void> {
    const current = this.states.get(agentId);
    if (!current) {
      await this.transition(agentId, 'idle', { configVersion: 1 });
      return;
    }
    this.states.set(agentId, {
      ...current,
      configVersion: current.configVersion + 1,
      updatedAt: Date.now(),
    });
  }

  private sessionDurations = new Map<string, number[]>();

  private recordSessionDuration(agentId: string, durationMs: number): void {
    const list = this.sessionDurations.get(agentId) || [];
    list.push(durationMs);
    if (list.length > this.maxHistory) list.splice(0, list.length - this.maxHistory);
    this.sessionDurations.set(agentId, list);
  }

  getSessionDurations(agentId: string): number[] {
    return [...(this.sessionDurations.get(agentId) || [])];
  }

  getHistory(agentId: string, limit = 20): AgentStateEntry[] {
    const list = this.history.get(agentId) || [];
    return list.slice(-limit);
  }

  private pushHistory(agentId: string, entry: AgentStateEntry): void {
    const list = this.history.get(agentId) || [];
    list.push(entry);
    if (list.length > this.maxHistory) list.splice(0, list.length - this.maxHistory);
    this.history.set(agentId, list);
  }

  remove(agentId: string): boolean {
    const existed = this.states.has(agentId);
    this.states.delete(agentId);
    this.history.delete(agentId);
    this.sessionDurations.delete(agentId);
    return existed;
  }

  clearAll(): void {
    this.states.clear();
    this.history.clear();
    this.sessionDurations.clear();
  }

  getCount(): number {
    return this.states.size;
  }

  getCountByStatus(): Record<AgentStatus, number> {
    const counts: Record<string, number> = { idle: 0, running: 0, paused: 0, errored: 0, offline: 0 };
    for (const s of this.states.values()) counts[s.status]++;
    return counts as Record<AgentStatus, number>;
  }

  getAllMetadata(agentId: string): Record<string, unknown> {
    const entry = this.states.get(agentId);
    return entry?.metadata || {};
  }
}

export class StateTransitionError extends Error {
  constructor(oldStatus: AgentStatus, newStatus: AgentStatus, agentId: string) {
    super(`Invalid state transition for agent "${agentId}": ${oldStatus} → ${newStatus}`);
    this.name = 'StateTransitionError';
  }
}
