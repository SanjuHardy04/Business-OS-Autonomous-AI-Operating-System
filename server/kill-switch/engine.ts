import { getConfig } from './config';
import {
  readState,
  updateState,
  readAuditLog,
  readCascadeRules,
  appendAudit,
  getAgentState,
  ensureAgentExists,
} from './store';
import {
  AgentKillState,
  AgentStatus,
  AuditEntry,
  KillEvent,
  KillLevel,
  KillState,
  TriggerSource,
  generateKillEventId,
} from './types';

interface KillResult {
  success: boolean;
  agentId: string;
  level: KillLevel;
  previousStatus: AgentStatus;
  newStatus: AgentStatus;
  reason?: string;
  cascadeTargets?: string[];
  auditId?: string;
}

interface EngineState {
  killRateCounters: Map<string, number[]>;
}

const engine: EngineState = {
  killRateCounters: new Map(),
};

export function resetEngine(): void {
  engine.killRateCounters.clear();
}

function checkRateLimit(agentId: string): boolean {
  const cfg = getConfig();
  const now = Date.now();
  const windowMs = 60000;
  let counters = engine.killRateCounters.get(agentId);
  if (!counters) {
    counters = [];
    engine.killRateCounters.set(agentId, counters);
  }
  const recent = counters.filter(t => now - t < windowMs);
  if (recent.length >= cfg.maxKillRate) return false;
  recent.push(now);
  engine.killRateCounters.set(agentId, recent);
  return true;
}

export async function executeKill(
  agentId: string,
  level: KillLevel,
  triggeredBy: TriggerSource,
  actorId: string,
  reason: string,
): Promise<KillResult> {
  const result: KillResult = {
    success: false,
    agentId,
    level,
    previousStatus: 'active',
    newStatus: 'active',
    reason,
  };

  if (!checkRateLimit(agentId)) {
    result.reason = `Rate limit exceeded for agent ${agentId}`;
    await appendAudit({
      event: 'error',
      timestamp: Date.now(),
      actorId,
      agentId,
      level,
      reason: result.reason,
      outcome: 'rejected',
      details: `Rate limit (${getConfig().maxKillRate}/min) exceeded`,
    });
    return result;
  }

  ensureAgentExists(agentId);
  const agentState = getAgentState(agentId);
  result.previousStatus = agentState.status;

  if (agentState.status === 'killed' && level !== 'pause') {
    result.reason = `Agent ${agentId} is already killed`;
    await appendAudit({
      event: 'kill_executed',
      timestamp: Date.now(),
      actorId,
      agentId,
      level,
      reason: result.reason,
      outcome: 'rejected',
      details: 'Idempotent kill rejected — agent already killed',
    });
    return result;
  }

  if (level === 'lockdown') {
    return executeLockdown(agentId, triggeredBy, actorId, reason, result);
  }

  const updated = await updateState((state: KillState) => {
    const agent = state.agents[agentId];
    if (!agent) return;

    if (level === 'pause') {
      agent.status = 'paused';
      agent.currentLevel = 'pause';
      agent.pausedAt = Date.now();
    } else if (level === 'kill') {
      agent.status = 'killed';
      agent.currentLevel = 'kill';
      agent.killedAt = Date.now();
    }
    agent.triggeredBy = triggeredBy;
    agent.reason = reason;
    state.lastKillAt = Date.now();
    state.totalKills++;
    state.totalCostSaved += estimateCostSaved(agentId, level);
  });

  if (!updated) {
    result.reason = 'Failed to persist kill state';
    await appendAudit({
      event: 'error',
      timestamp: Date.now(),
      actorId,
      agentId,
      level,
      reason: result.reason,
      outcome: 'error',
    });
    return result;
  }

  result.success = true;
  result.newStatus = level === 'pause' ? 'paused' : 'killed';

  const auditId = await appendAudit({
    event: 'kill_executed',
    timestamp: Date.now(),
    actorId,
    agentId,
    level,
    reason,
    outcome: 'success',
    costSaved: estimateCostSaved(agentId, level),
  });
  result.auditId = auditId;

  const cascadeTargets = await executeCascade(agentId, level, triggeredBy);
  result.cascadeTargets = cascadeTargets;

  return result;
}

async function executeLockdown(
  agentId: string,
  triggeredBy: TriggerSource,
  actorId: string,
  reason: string,
  baseResult: KillResult,
): Promise<KillResult> {
  const updated = await updateState((state: KillState) => {
    state.lockdownActive = true;
    state.lockdownAt = Date.now();
    const agent = state.agents[agentId];
    if (agent) {
      agent.status = 'paused';
      agent.currentLevel = 'lockdown';
      agent.triggeredBy = triggeredBy;
      agent.reason = reason;
    }
    state.totalKills++;
  });

  if (!updated) {
    baseResult.reason = 'Failed to persist lockdown state';
    return baseResult;
  }

  baseResult.success = true;
  baseResult.newStatus = 'paused';

  await appendAudit({
    event: 'lockdown',
    timestamp: Date.now(),
    actorId,
    agentId,
    level: 'lockdown',
    reason,
    outcome: 'success',
  });

  return baseResult;
}

export async function executeRevive(
  agentId: string,
  actorId: string,
): Promise<KillResult> {
  const result: KillResult = {
    success: false,
    agentId,
    level: 'pause',
    previousStatus: 'paused',
    newStatus: 'active',
    reason: 'Agent revived',
  };

  ensureAgentExists(agentId);
  const agentState = getAgentState(agentId);
  result.previousStatus = agentState.status;

  if (agentState.status === 'active') {
    result.reason = `Agent ${agentId} is already active`;
    return result;
  }

  const updated = await updateState((state: KillState) => {
    const agent = state.agents[agentId];
    if (!agent) return;
    agent.status = 'active';
    agent.currentLevel = null;
    agent.resumedAt = Date.now();
    agent.triggeredBy = null;
    agent.reason = null;
  });

  if (!updated) {
    result.reason = 'Failed to persist revive state';
    return result;
  }

  result.success = true;
  result.newStatus = 'active';

  await appendAudit({
    event: 'resume',
    timestamp: Date.now(),
    actorId,
    agentId,
    level: null,
    reason: 'Agent revived',
    outcome: 'success',
  });

  return result;
}

export async function executeLockdownLift(actorId: string): Promise<boolean> {
  const updated = await updateState((state: KillState) => {
    state.lockdownActive = false;
    state.lockdownAt = null;
    for (const agentId of Object.keys(state.agents)) {
      const agent = state.agents[agentId];
      if (agent.status !== 'killed') {
        agent.status = 'active';
        agent.currentLevel = null;
        agent.resumedAt = Date.now();
      }
    }
  });

  if (updated) {
    await appendAudit({
      event: 'lockdown_lifted',
      timestamp: Date.now(),
      actorId,
      agentId: 'system',
      level: null,
      reason: 'Lockdown lifted by founder',
      outcome: 'success',
    });
    return true;
  }
  return false;
}

export async function executeCascade(
  triggerAgentId: string,
  level: KillLevel,
  triggeredBy: TriggerSource,
): Promise<string[]> {
  const rules = readCascadeRules();
  const relevant = rules.filter(r => r.triggerAgentId === triggerAgentId);
  if (relevant.length === 0) return [];

  const targets: string[] = [];
  for (const rule of relevant) {
    for (const targetId of rule.targetAgentIds) {
      const targetAgent = getAgentState(targetId);
      if (targetAgent.status === 'active') {
        await executeKill(targetId, rule.level, 'cascade', 'system', `Cascade from ${triggerAgentId} ${level}`);
        targets.push(targetId);
      }
    }
  }
  return targets;
}

export async function executeGlobalPause(actorId: string): Promise<number> {
  const state = readState();
  let count = 0;
  for (const agentId of Object.keys(state.agents)) {
    const agent = state.agents[agentId];
    if (agent.status === 'active') {
      await executeKill(agentId, 'pause', 'manual', actorId, 'Global pause');
      count++;
    }
  }
  return count;
}

export async function executeGlobalKill(actorId: string): Promise<number> {
  const state = readState();
  let count = 0;
  for (const agentId of Object.keys(state.agents)) {
    const agent = state.agents[agentId];
    if (agent.status !== 'killed') {
      await executeKill(agentId, 'kill', 'manual', actorId, 'Global kill');
      count++;
    }
  }
  return count;
}

export async function executeGlobalRevive(actorId: string): Promise<number> {
  const state = readState();
  let count = 0;
  for (const agentId of Object.keys(state.agents)) {
    const agent = state.agents[agentId];
    if (agent.status === 'paused' || agent.status === 'killed') {
      await executeRevive(agentId, actorId);
      count++;
    }
  }
  return count;
}

function estimateCostSaved(agentId: string, level: KillLevel): number {
  if (level === 'pause') return 0;
  if (level === 'kill') return 4950;
  if (level === 'lockdown') return 5000;
  return 0;
}

export function getHealth(): Record<string, unknown> {
  const state = readState();
  const cfg = getConfig();
  const audit = readAuditLog(1);
  return {
    ok: true,
    agentsTracked: Object.keys(state.agents).length,
    activeCount: Object.values(state.agents).filter(a => a.status === 'active').length,
    pausedCount: Object.values(state.agents).filter(a => a.status === 'paused').length,
    killedCount: Object.values(state.agents).filter(a => a.status === 'killed').length,
    lockdownActive: state.lockdownActive,
    totalKills: state.totalKills,
    totalCostSaved: state.totalCostSaved,
    lastKillAt: state.lastKillAt,
    autoTriggerConfig: {
      costAnomalyThreshold: cfg.costAnomalyThreshold,
      trustDropThreshold: cfg.trustDropThreshold,
      behaviorAnomalyThreshold: cfg.behaviorAnomalyThreshold,
      sustainedDurationMs: cfg.sustainedDurationMs,
    },
  };
}

export { ensureAgentExists, getAgentState, getConfig };
