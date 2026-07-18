import { randomUUID } from 'crypto';
import { z } from 'zod';
import { cronMatches } from '../../sop/engine';
import { eventTriggerEngine, type EventTriggerSpec } from './event-triggers';

// ─── Condition Schemas ──────────────────────────────────────────

export const PollConditionSchema = z.object({
  type: z.literal('poll'),
  cronExpression: z.string().min(1),
  input: z.record(z.string(), z.unknown()).default({}),
});
export type PollCondition = z.infer<typeof PollConditionSchema>;

export const EventConditionSchema = z.object({
  type: z.literal('event'),
  eventType: z.string().min(1),
  filter: z.record(z.string(), z.unknown()).optional(),
});
export type EventCondition = z.infer<typeof EventConditionSchema>;

export const OutputConditionSchema = z.object({
  type: z.literal('output'),
  field: z.string().min(1),
  operator: z.enum(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'contains', 'exists']),
  value: z.unknown(),
});
export type OutputCondition = z.infer<typeof OutputConditionSchema>;

export const WatcherConditionSchema = z.discriminatedUnion('type', [
  PollConditionSchema,
  EventConditionSchema,
  OutputConditionSchema,
]);
export type WatcherCondition = z.infer<typeof WatcherConditionSchema>;

// ─── Agent Schemas ──────────────────────────────────────────────

export const AlwaysOnAgentSpecSchema = z.object({
  agentId: z.string().optional(),
  name: z.string().min(1),
  sourceAgentId: z.string().min(1),
  watcher: WatcherConditionSchema,
  input: z.record(z.string(), z.unknown()).default({}),
  maxRestarts: z.number().int().nonnegative().default(5),
  enabled: z.boolean().default(true),
  metadata: z.record(z.string(), z.unknown()).default({}),
});
export type AlwaysOnAgentSpec = z.input<typeof AlwaysOnAgentSpecSchema>;

export const AlwaysOnAgentRecordSchema = z.object({
  agentId: z.string(),
  name: z.string().min(1),
  sourceAgentId: z.string().min(1),
  watcher: WatcherConditionSchema,
  input: z.record(z.string(), z.unknown()).default({}),
  maxRestarts: z.number().int().nonnegative().default(5),
  enabled: z.boolean().default(true),
  status: z.enum(['running', 'stopped', 'restarting', 'failed']).default('stopped'),
  runCount: z.number().int().nonnegative().default(0),
  restartCount: z.number().int().nonnegative().default(0),
  lastHeartbeatAt: z.string().nullable().default(null),
  lastRunAt: z.string().nullable().default(null),
  lastRunResult: z.string().nullable().default(null),
  lastError: z.string().nullable().default(null),
  createdAt: z.string(),
  updatedAt: z.string(),
  metadata: z.record(z.string(), z.unknown()).default({}),
});
export type AlwaysOnAgentRecord = z.infer<typeof AlwaysOnAgentRecordSchema>;

export const AlwaysOnConfigSchema = z.object({
  heartbeatIntervalMs: z.number().int().positive().default(30000),
  missedHeartbeatThreshold: z.number().int().positive().default(3),
  restartBackoffBaseMs: z.number().int().positive().default(5000),
  maxTaskRestarts: z.number().int().nonnegative().default(0),
});
export type AlwaysOnConfig = z.infer<typeof AlwaysOnConfigSchema>;

export const AlwaysOnStatsSchema = z.object({
  totalAgents: z.number().int().nonnegative(),
  enabledAgents: z.number().int().nonnegative(),
  runningAgents: z.number().int().nonnegative(),
  totalRuns: z.number().int().nonnegative(),
  totalRestarts: z.number().int().nonnegative(),
  latestRunAt: z.string().nullable(),
  bySourceAgent: z.record(z.string(), z.number().int().nonnegative()),
});
export type AlwaysOnStats = z.infer<typeof AlwaysOnStatsSchema>;

export const AlwaysOnHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'critical']),
  totalAgents: z.number().int().nonnegative(),
  enabledAgents: z.number().int().nonnegative(),
  runningAgents: z.number().int().nonnegative(),
  failedAgents: z.number().int().nonnegative(),
  totalRuns: z.number().int().nonnegative(),
  totalRestarts: z.number().int().nonnegative(),
});
export type AlwaysOnHealth = z.infer<typeof AlwaysOnHealthSchema>;

// ─── Class ──────────────────────────────────────────────────────

export class AlwaysOnAgentManager {
  private config: AlwaysOnConfig;
  private agents: Map<string, AlwaysOnAgentRecord> = new Map();
  private agentRunCount: number = 0;
  private agentRestartCount: number = 0;
  private heartbeatTimers: Map<string, ReturnType<typeof setInterval>> = new Map();
  private restartTimers: Map<string, ReturnType<typeof setTimeout>> = new Map();

  constructor(config?: Partial<AlwaysOnConfig>) {
    this.config = AlwaysOnConfigSchema.parse(config ?? {});
  }

  getConfig(): AlwaysOnConfig {
    return { ...this.config };
  }

  updateConfig(partial: Partial<AlwaysOnConfig>): AlwaysOnConfig {
    this.config = AlwaysOnConfigSchema.parse({ ...this.config, ...partial });
    return this.getConfig();
  }

  registerAgent(spec: AlwaysOnAgentSpec): AlwaysOnAgentRecord {
    const parsed = AlwaysOnAgentSpecSchema.parse(spec);
    const now = new Date().toISOString();
    const record: AlwaysOnAgentRecord = {
      agentId: parsed.agentId ?? randomUUID(),
      name: parsed.name,
      sourceAgentId: parsed.sourceAgentId,
      watcher: parsed.watcher,
      input: parsed.input,
      maxRestarts: parsed.maxRestarts,
      enabled: parsed.enabled,
      status: 'stopped',
      runCount: 0,
      restartCount: 0,
      lastHeartbeatAt: null,
      lastRunAt: null,
      lastRunResult: null,
      lastError: null,
      createdAt: now,
      updatedAt: now,
      metadata: parsed.metadata,
    };
    this.agents.set(record.agentId, record);
    return { ...record };
  }

  removeAgent(agentId: string): boolean {
    this.stopAgent(agentId);
    return this.agents.delete(agentId);
  }

  getAgent(agentId: string): AlwaysOnAgentRecord | undefined {
    return this.agents.get(agentId);
  }

  getAllAgents(): AlwaysOnAgentRecord[] {
    return Array.from(this.agents.values());
  }

  getEnabledAgents(): AlwaysOnAgentRecord[] {
    return Array.from(this.agents.values()).filter(a => a.enabled);
  }

  startAgent(agentId: string): AlwaysOnAgentRecord | undefined {
    const agent = this.agents.get(agentId);
    if (!agent) return undefined;
    if (agent.status === 'running') return { ...agent };
    agent.status = 'running';
    agent.updatedAt = new Date().toISOString();
    this.startHeartbeat(agentId);
    return { ...agent };
  }

  stopAgent(agentId: string): AlwaysOnAgentRecord | undefined {
    const agent = this.agents.get(agentId);
    if (!agent) return undefined;
    this.stopHeartbeat(agentId);
    this.clearRestartTimer(agentId);
    agent.status = 'stopped';
    agent.updatedAt = new Date().toISOString();
    return { ...agent };
  }

  private startHeartbeat(agentId: string): void {
    this.stopHeartbeat(agentId);
    const timer = setInterval(() => {
      const agent = this.agents.get(agentId);
      if (!agent || agent.status !== 'running') {
        this.stopHeartbeat(agentId);
        return;
      }
      agent.lastHeartbeatAt = new Date().toISOString();
    }, this.config.heartbeatIntervalMs);
    this.heartbeatTimers.set(agentId, timer);
  }

  private stopHeartbeat(agentId: string): void {
    const timer = this.heartbeatTimers.get(agentId);
    if (timer) {
      clearInterval(timer);
      this.heartbeatTimers.delete(agentId);
    }
  }

  private clearRestartTimer(agentId: string): void {
    const timer = this.restartTimers.get(agentId);
    if (timer) {
      clearTimeout(timer);
      this.restartTimers.delete(agentId);
    }
  }

  markHeartbeat(agentId: string): AlwaysOnAgentRecord | undefined {
    const agent = this.agents.get(agentId);
    if (!agent) return undefined;
    agent.lastHeartbeatAt = new Date().toISOString();
    if (agent.status === 'restarting') {
      agent.status = 'running';
      agent.restartCount = 0;
    }
    return { ...agent };
  }

  checkHeartbeat(agentId: string): { missed: boolean; agent: AlwaysOnAgentRecord | undefined } {
    const agent = this.agents.get(agentId);
    if (!agent) return { missed: false, agent: undefined };
    if (!agent.lastHeartbeatAt) return { missed: false, agent: { ...agent } };
    const elapsed = Date.now() - new Date(agent.lastHeartbeatAt).getTime();
    const threshold = this.config.heartbeatIntervalMs * this.config.missedHeartbeatThreshold;
    const missed = elapsed > threshold && agent.status === 'running';
    if (missed && agent.restartCount < agent.maxRestarts) {
      this.scheduleRestart(agentId);
    }
    return { missed, agent: { ...agent } };
  }

  private scheduleRestart(agentId: string): void {
    const agent = this.agents.get(agentId);
    if (!agent) return;
    this.stopHeartbeat(agentId);
    agent.status = 'restarting';
    agent.restartCount += 1;
    this.agentRestartCount += 1;
    agent.updatedAt = new Date().toISOString();
    const backoffMs = this.config.restartBackoffBaseMs * Math.pow(2, agent.restartCount - 1);
    this.clearRestartTimer(agentId);
    const timer = setTimeout(() => {
      const a = this.agents.get(agentId);
      if (!a) return;
      if (a.status === 'restarting') {
        a.status = 'running';
        a.lastHeartbeatAt = new Date().toISOString();
        a.updatedAt = new Date().toISOString();
        this.startHeartbeat(agentId);
      }
      this.restartTimers.delete(agentId);
    }, backoffMs);
    this.restartTimers.set(agentId, timer);
  }

  checkAllHeartbeats(): { missed: string[]; ok: string[] } {
    const missed: string[] = [];
    const ok: string[] = [];
    for (const agentId of this.heartbeatTimers.keys()) {
      const result = this.checkHeartbeat(agentId);
      if (result.missed) missed.push(agentId);
      else ok.push(agentId);
    }
    return { missed, ok };
  }

  markRun(agentId: string, result?: string): AlwaysOnAgentRecord | undefined {
    const agent = this.agents.get(agentId);
    if (!agent) return undefined;
    agent.runCount += 1;
    agent.lastRunAt = new Date().toISOString();
    agent.lastRunResult = result ?? null;
    agent.updatedAt = new Date().toISOString();
    this.agentRunCount += 1;
    return { ...agent };
  }

  markFailed(agentId: string, error: string): AlwaysOnAgentRecord | undefined {
    const agent = this.agents.get(agentId);
    if (!agent) return undefined;
    agent.status = 'failed';
    agent.lastError = error;
    agent.updatedAt = new Date().toISOString();
    this.stopHeartbeat(agentId);
    this.clearRestartTimer(agentId);
    if (agent.restartCount < agent.maxRestarts) {
      this.scheduleRestart(agentId);
    }
    return { ...agent };
  }

  getDueAgents(now: Date = new Date()): AlwaysOnAgentRecord[] {
    return this.getEnabledAgents().filter(agent => {
      if (agent.status !== 'running') return false;
      if (agent.watcher.type === 'poll') {
        return cronMatches(agent.watcher.cronExpression, now);
      }
      if (agent.watcher.type === 'event') return false;
      return false;
    });
  }

  evaluateOutputCondition(agentId: string, output: Record<string, unknown>): boolean {
    const agent = this.agents.get(agentId);
    if (!agent || agent.watcher.type !== 'output') return false;
    const cond = agent.watcher;
    const value = this.resolveNestedField(output, cond.field);
    if (value === undefined) return cond.operator === 'exists' ? false : false;
    switch (cond.operator) {
      case 'eq': return value === cond.value;
      case 'neq': return value !== cond.value;
      case 'gt': return typeof value === 'number' && typeof cond.value === 'number' && value > cond.value;
      case 'gte': return typeof value === 'number' && typeof cond.value === 'number' && value >= cond.value;
      case 'lt': return typeof value === 'number' && typeof cond.value === 'number' && value < cond.value;
      case 'lte': return typeof value === 'number' && typeof cond.value === 'number' && value <= cond.value;
      case 'contains': return typeof value === 'string' && typeof cond.value === 'string' && value.includes(cond.value);
      case 'exists': return value !== undefined;
      default: return false;
    }
  }

  private resolveNestedField(obj: Record<string, unknown>, field: string): unknown {
    const parts = field.split('.');
    let current: unknown = obj;
    for (const part of parts) {
      if (current === null || current === undefined || typeof current !== 'object') return undefined;
      current = (current as Record<string, unknown>)[part];
    }
    return current;
  }

  fireEvent(agentId: string, payload?: Record<string, unknown>): AlwaysOnAgentRecord | undefined {
    const agent = this.agents.get(agentId);
    if (!agent || agent.watcher.type !== 'event') return undefined;
    if (!agent.enabled || agent.status !== 'running') return undefined;
    agent.runCount += 1;
    agent.lastRunAt = new Date().toISOString();
    agent.lastRunResult = 'event-fired';
    agent.updatedAt = new Date().toISOString();
    this.agentRunCount += 1;
    return { ...agent };
  }

  registerEventTrigger(spec: Omit<EventTriggerSpec, 'triggerId'> & { triggerId?: string }): string {
    const trigger = eventTriggerEngine.registerTrigger({
      ...spec,
      triggerId: spec.triggerId ?? `always-on-${randomUUID()}`,
    });
    return trigger.triggerId;
  }

  getStats(): AlwaysOnStats {
    const all = this.getAllAgents();
    const bySourceAgent: Record<string, number> = {};
    for (const a of all) {
      bySourceAgent[a.sourceAgentId] = (bySourceAgent[a.sourceAgentId] || 0) + 1;
    }
    const dates = all.map(a => a.lastRunAt).filter(Boolean) as string[];
    dates.sort();
    return {
      totalAgents: all.length,
      enabledAgents: all.filter(a => a.enabled).length,
      runningAgents: all.filter(a => a.status === 'running').length,
      totalRuns: this.agentRunCount,
      totalRestarts: this.agentRestartCount,
      latestRunAt: dates.length > 0 ? dates[dates.length - 1] : null,
      bySourceAgent,
    };
  }

  getHealth(): AlwaysOnHealth {
    const all = this.getAllAgents();
    const enabled = all.filter(a => a.enabled);
    const running = all.filter(a => a.status === 'running');
    const failed = all.filter(a => a.status === 'failed');
    const status: AlwaysOnHealth['status'] =
      failed.length > 0 ? 'critical' :
      all.length === 0 ? 'degraded' :
      enabled.length === 0 ? 'degraded' :
      running.length < enabled.length ? 'degraded' :
      'healthy';
    return {
      status,
      totalAgents: all.length,
      enabledAgents: enabled.length,
      runningAgents: running.length,
      failedAgents: failed.length,
      totalRuns: this.agentRunCount,
      totalRestarts: this.agentRestartCount,
    };
  }

  exportData(): { config: AlwaysOnConfig; agents: AlwaysOnAgentRecord[]; agentRunCount: number; agentRestartCount: number } {
    return {
      config: { ...this.config },
      agents: this.getAllAgents().map(a => ({ ...a })),
      agentRunCount: this.agentRunCount,
      agentRestartCount: this.agentRestartCount,
    };
  }

  importData(data: { config?: AlwaysOnConfig; agents?: AlwaysOnAgentRecord[]; agentRunCount?: number; agentRestartCount?: number }): { agents: number } {
    let imported = 0;
    if (data.agents) {
      for (const a of data.agents) {
        const parsed = AlwaysOnAgentRecordSchema.parse(a);
        this.agents.set(parsed.agentId, parsed);
        if (parsed.status === 'running') this.startHeartbeat(parsed.agentId);
        imported++;
      }
    }
    if (data.config) {
      this.config = AlwaysOnConfigSchema.parse(data.config);
    }
    if (typeof data.agentRunCount === 'number') {
      this.agentRunCount = data.agentRunCount;
    }
    if (typeof data.agentRestartCount === 'number') {
      this.agentRestartCount = data.agentRestartCount;
    }
    return { agents: imported };
  }

  shutdown(): void {
    for (const agentId of [...this.agents.keys()]) {
      this.stopAgent(agentId);
    }
  }

  clear(): void {
    this.shutdown();
    this.agents.clear();
    this.agentRunCount = 0;
    this.agentRestartCount = 0;
  }
}

export const alwaysOnManager = new AlwaysOnAgentManager();
