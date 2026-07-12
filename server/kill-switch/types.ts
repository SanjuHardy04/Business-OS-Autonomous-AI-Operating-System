import { z } from 'zod';

export const KILL_LEVELS = ['pause', 'lockdown', 'kill'] as const;
export type KillLevel = typeof KILL_LEVELS[number];

export const AGENT_STATUSES = ['active', 'paused', 'killed', 'error'] as const;
export type AgentStatus = typeof AGENT_STATUSES[number];

export const TRIGGER_SOURCES = ['manual', 'cost_anomaly', 'trust_drop', 'behavior_anomaly', 'cascade', 'scheduled'] as const;
export type TriggerSource = typeof TRIGGER_SOURCES[number];

export const KillEventSchema = z.object({
  id: z.string(),
  agentId: z.string(),
  level: z.enum(KILL_LEVELS),
  triggeredBy: z.enum(TRIGGER_SOURCES),
  triggeredAt: z.number(),
  reason: z.string(),
  actorId: z.string(),
  cascadeFrom: z.string().optional(),
  duration: z.number().optional(),
  costSaved: z.number().optional(),
});
export type KillEvent = z.infer<typeof KillEventSchema>;

export const AgentKillStateSchema = z.object({
  agentId: z.string(),
  status: z.enum(AGENT_STATUSES),
  currentLevel: z.enum(KILL_LEVELS).nullable(),
  pausedAt: z.number().nullable(),
  killedAt: z.number().nullable(),
  resumedAt: z.number().nullable(),
  triggeredBy: z.enum(TRIGGER_SOURCES).nullable(),
  reason: z.string().nullable(),
});
export type AgentKillState = z.infer<typeof AgentKillStateSchema>;

export const KillStateSchema = z.object({
  agents: z.record(z.string(), AgentKillStateSchema),
  lockdownActive: z.boolean(),
  lockdownAt: z.number().nullable(),
  totalKills: z.number(),
  totalCostSaved: z.number(),
  lastKillAt: z.number().nullable(),
});
export type KillState = z.infer<typeof KillStateSchema>;

export const AuditEntrySchema = z.object({
  id: z.string(),
  event: z.enum(['kill_executed', 'auto_trigger', 'resume', 'restore', 'lockdown', 'lockdown_lifted', 'config_change', 'health_check', 'error']),
  timestamp: z.number(),
  actorId: z.string(),
  agentId: z.string(),
  level: z.enum(KILL_LEVELS).nullable(),
  reason: z.string(),
  outcome: z.enum(['success', 'rejected', 'error']),
  details: z.string().optional(),
  costSaved: z.number().optional(),
  oldValue: z.string().optional(),
  newValue: z.string().optional(),
});
export type AuditEntry = z.infer<typeof AuditEntrySchema>;

export const CascadeRuleSchema = z.object({
  id: z.string(),
  triggerAgentId: z.string(),
  targetAgentIds: z.array(z.string()),
  level: z.enum(KILL_LEVELS),
  maxHops: z.number().min(1).max(10).default(3),
});
export type CascadeRule = z.infer<typeof CascadeRuleSchema>;

export const KillSwitchConfigSchema = z.object({
  costAnomalyThreshold: z.number().min(0).max(10000).default(500),
  trustDropThreshold: z.number().min(0).max(10).default(4.0),
  sustainedDurationMs: z.number().min(60000).max(86400000).default(900000),
  behaviorAnomalyThreshold: z.number().min(0).max(100).default(80),
  autoKillSustainedMs: z.number().min(300000).max(86400000).default(3600000),
  maxKillRate: z.number().min(1).max(100).default(10),
  cascadeMaxHops: z.number().min(1).max(10).default(3),
  auditMaxEntries: z.number().min(1000).max(100000).default(10000),
});
export type KillSwitchConfig = z.infer<typeof KillSwitchConfigSchema>;

export function generateKillEventId(): string {
  return `kill-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function generateAuditId(): string {
  return `audit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function generateCascadeRuleId(): string {
  return `cascade-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function createDefaultAgentState(agentId: string): AgentKillState {
  return {
    agentId,
    status: 'active',
    currentLevel: null,
    pausedAt: null,
    killedAt: null,
    resumedAt: null,
    triggeredBy: null,
    reason: null,
  };
}

export function createDefaultKillState(): KillState {
  return {
    agents: {},
    lockdownActive: false,
    lockdownAt: null,
    totalKills: 0,
    totalCostSaved: 0,
    lastKillAt: null,
  };
}
