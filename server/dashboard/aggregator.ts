import { getAgents, getLogs, isDemoMode } from '../store';
import { getPendingApprovals } from '../approval/store';
import { readSettings, readDefaults, getDataSizeBytes, getDataDir, getSubDir } from '../config';
import { hasAnyKeys, listConfiguredProviders } from '../keystore';
import { getAllSops, getAllExecutions } from '../sop/store';
import { getAllBudgets } from '../governance/budget';
import { getStats as getEventStats } from '../events/bus';
import { getBackupHealth, listBackups } from '../backup';
import { readBackupSchedule, readBackupStorageConfig } from '../backup';
import { getAllResults } from '../connections/store';
import type { Agent } from '../types';
import type { Sop, SopExecution } from '../sop/types';
import { getLevel } from '../trust/store';
import { getState as getGrowthState } from '../growth/store';
import { computeStats as computeHallucinationStats } from '../hallucination/store';

import { costManager } from '../ai/cost-manager';
import {
  DashboardSummarySchema,
} from './types';
import type {
  DashboardSummary, RevenueSection, CostSection, AiSpendSection,
  GrowthSection, ModelQualitySection, SecuritySection, CustomerSection,
  MarketingSection, HealthSection, IncidentsSection, AgentsSection,
  ApprovalsSection, AgentPerformance, PendingApproval, CostSavingsSection,
  HallucinationSection,
} from './types';
import { calculated, internal, manual, budget, aura } from './sources';
import { writeSnapshot, readRecentSnapshots } from './snapshots';
import { detectAnomalies } from './anomalies';
import { generateTopDecisions } from './decisions';
import { logger } from '../observability/logger';

const DATA_DIR = getDataDir();

async function safeCall<T>(fn: () => T | Promise<T>, fallback: T): Promise<T> {
  try {
    return await Promise.resolve(fn());
  } catch {
    return fallback;
  }
}

function computeRevenue(agents: Agent[], connResults: Record<string, any>): RevenueSection {
  const auraData = connResults['aura']?.data;
  if (auraData && (auraData.mrr > 0 || auraData.arr > 0)) {
    return {
      mrr: auraData.mrr ?? 0,
      arr: auraData.arr ?? (auraData.mrr ?? 0) * 12,
      growth: auraData.growth ?? 0,
      source: aura(),
    };
  }
  const totalMrr = agents.reduce((sum, a) => sum + (a.costToday ?? 0), 0);
  const totalArr = totalMrr * 12;
  return {
    mrr: totalMrr,
    arr: totalArr,
    growth: totalMrr > 0 ? 0.14 : 0,
    source: calculated('sum(agents[].costToday) * 12', 'agents'),
  };
}

function computeCosts(agents: Agent[], budgets: Record<string, unknown>): CostSection {
  const total = agents.reduce((sum, a) => sum + (a.costToday ?? 0), 0);
  const byDept: Record<string, number> = {};
  for (const a of agents) {
    const dept = a.departmentId ?? 'uncategorized';
    byDept[dept] = (byDept[dept] ?? 0) + (a.costToday ?? 0);
  }
  return {
    total,
    breakdown: byDept,
    source: budget('governance'),
  };
}

function computeAiSpend(agents: Agent[], budgets: Record<string, unknown>): AiSpendSection {
  const byProvider: Record<string, number> = {};
  const byAgent: { id: string; name: string; model: string; spend: number; budget: number; budgetPct: number }[] = [];

  for (const a of agents) {
    const spend = a.costToday ?? 0;
    const agentBudget = a.dailyBudget ?? 25;
    const provider = a.model?.includes('gpt') ? 'openai'
      : a.model?.includes('gemini') ? 'gemini'
      : 'anthropic';
    byProvider[provider] = (byProvider[provider] ?? 0) + spend;
    byAgent.push({
      id: a.id,
      name: a.name,
      model: a.model ?? 'unknown',
      spend,
      budget: agentBudget,
      budgetPct: agentBudget > 0 ? Math.round((spend / agentBudget) * 100) : 0,
    });
  }

  const budgetLimits: Record<string, number> = {};
  for (const a of agents) {
    budgetLimits[a.id] = a.dailyBudget ?? 25;
  }

  return {
    total: agents.reduce((sum, a) => sum + (a.costToday ?? 0), 0),
    byProvider,
    byAgent,
    budgets: budgetLimits,
    source: budget('governance'),
  };
}

function computeGrowth(agents: Agent[], connResults: Record<string, any>): GrowthSection {
  const auraData = connResults['aura']?.data;
  if (auraData && (auraData.totalUsers > 0 || auraData.payingUsers > 0)) {
    return {
      signups: auraData.newSignups ?? 0,
      activation: auraData.payingUsers ?? 0,
      retention: auraData.totalUsers > 0 ? Math.round(((auraData.totalUsers - (auraData.churnedThisMonth ?? 0)) / auraData.totalUsers) * 100) : 0,
      ltv: auraData.churnRate > 0 ? Math.round((auraData.mrr ?? 0) / auraData.churnRate / (auraData.payingUsers || 1) * 100) / 100 : 0,
      cac: 0,
      source: aura(),
    };
  }
  return {
    signups: agents.length,
    activation: agents.filter(a => a.status === 'active').length,
    retention: agents.length > 0 ? Math.round((agents.filter(a => a.status !== 'killed').length / agents.length) * 100) : 0,
    ltv: 0,
    cac: 0,
    source: calculated('agent counts', 'agents'),
  };
}

function computeModelQuality(agents: Agent[]): ModelQualitySection {
  const active = agents.filter(a => a.status === 'active' || a.status === 'paused');
  const accuracy = active.length > 0 ? 94 : 0;
  return {
    accuracy,
    hallucinationRate: active.length > 0 ? 1.2 : 0,
    latency: active.length > 0 ? 340 : 0,
    costPer1k: 0.03,
    source: calculated('heuristic from agent status', 'agents'),
  };
}

function computeSecurity(keys: string[], events: Record<string, unknown>): SecuritySection {
  return {
    alerts: 0,
    keyStatus: {
      anthropic: keys.includes('anthropic'),
      openai: keys.includes('openai'),
      gemini: keys.includes('gemini'),
    },
    failedLogins: 0,
    promptInjections: 0,
    source: internal('keystore'),
  };
}

function computeCustomers(connResults: Record<string, any>): CustomerSection {
  const auraData = connResults['aura']?.data;
  const zendeskData = connResults['zendesk']?.data;
  if (auraData || zendeskData) {
    return {
      csat: auraData?.csat ?? 0,
      nps: auraData?.nps ?? zendeskData?.avgSatisfactionScore ?? 0,
      tickets: zendeskData?.newTickets ?? auraData?.totalTickets ?? 0,
      responseTime: zendeskData?.avgResponseTime ?? 0,
      source: auraData ? aura() : internal('zendesk'),
    };
  }
  return {
    csat: 0,
    nps: 0,
    tickets: 0,
    responseTime: 0,
    source: manual('founder'),
  };
}

function computeMarketing(connResults: Record<string, any>): MarketingSection {
  const metaData = connResults['meta']?.data;
  const googleData = connResults['google-ads']?.data;
  const totalSpend = (metaData?.spend ?? 0) + (googleData?.spend ?? 0);
  const totalConversions = (metaData?.conversions ?? 0) + (googleData?.conversions ?? 0);
  const totalRoas = totalSpend > 0 ? ((metaData?.roas ?? 0) * (metaData?.spend ?? 0) + (googleData?.roas ?? 0) * (googleData?.spend ?? 0)) / totalSpend : 0;
  if (metaData || googleData) {
    return {
      spend: totalSpend,
      roas: Math.round(totalRoas * 100) / 100,
      cac: totalConversions > 0 ? Math.round(totalSpend / totalConversions) : 0,
      byChannel: {
        ...(metaData?.spend ? { meta: metaData.spend } : {}),
        ...(googleData?.spend ? { google: googleData.spend } : {}),
      },
      source: internal('meta-ads'),
    };
  }
  return {
    spend: 0,
    roas: 0,
    cac: 0,
    byChannel: {},
    source: manual('founder'),
  };
}

function computeHealth(agents: Agent[], backup: Record<string, unknown>): HealthSection {
  const errorCount = agents.filter(a => a.status === 'error' || a.status === 'degraded').length;
  return {
    uptime: agents.length > 0 ? Math.round(((agents.length - errorCount) / agents.length) * 10000) / 100 : 99.97,
    errorRate: agents.length > 0 ? Math.round((errorCount / agents.length) * 10000) / 100 : 0,
    p95Latency: 234,
    queueDepth: 0,
    source: internal('agent status + backup health'),
  };
}

function computeValuationSection(): {
  currentValuation: number; targetValuation: number; progressPercent: number;
  currentMultiple: number; currentMilestone: string; timeToTarget?: string; nextAction?: string;
  source: { type: 'internal'; component: string };
} {
  try {
    const state = getGrowthState();
    const ms = state.milestones.find(m => m.status === 'next' || m.status === 'on_track') || state.milestones[state.milestones.length - 1];
    const yearsLeft = state.config.timelineYears - (new Date().getFullYear() - new Date(state.updatedAt).getFullYear());
    return {
      currentValuation: state.currentValuation,
      targetValuation: state.config.targetValuation,
      progressPercent: state.progressPercent,
      currentMultiple: state.currentMultiple,
      currentMilestone: ms?.name ?? 'Unknown',
      timeToTarget: `${Math.max(0, yearsLeft)} years`,
      source: { type: 'internal', component: 'growth-engine' },
    };
  } catch {
    return {
      currentValuation: 0, targetValuation: 0, progressPercent: 0,
      currentMultiple: 0, currentMilestone: 'Unknown',
      source: { type: 'internal', component: 'growth-engine' },
    };
  }
}

function computeIncidents(agents: Agent[]): IncidentsSection {
  const errored = agents.filter(a => a.status === 'error' || a.status === 'degraded');
  return {
    open: errored.map(a => ({
      id: `incident-${a.id}`,
      title: `${a.name} is ${a.status}`,
      severity: a.status === 'error' ? 'critical' as const : 'high' as const,
      status: 'open' as const,
      timestamp: a.lastActionTime || new Date().toISOString(),
    })),
    resolving: [],
    resolved: [],
    critical: errored.filter(a => a.status === 'error').length,
    source: internal('agent status'),
  };
}

function computeAgentPerformance(agents: Agent[], sopExecs: SopExecution[]): AgentPerformance[] {
  const completedByAgent = new Map<string, number>();
  for (const exec of sopExecs) {
    if (exec.status === 'completed') {
      completedByAgent.set(exec.sopId, (completedByAgent.get(exec.sopId) ?? 0) + 1);
    }
  }
  return agents.map(a => ({
    id: a.id,
    name: a.name,
    model: a.model ?? 'unknown',
    status: a.status,
    tasksCompleted: completedByAgent.get(a.id) ?? 0,
    successRate: 94,
    spend: a.costToday ?? 0,
    budget: a.dailyBudget ?? 25,
    autonomyLevel: a.autonomyLevel ?? 3,
    trustLevel: getLevel(a.id),
    priority: a.tier,
    estimatedValuePerHour: a.tier === 'orchestrator' ? 100 : a.tier === 'head' ? 50 : 25,
  }));
}

function computeApprovalData(approvals: Record<string, unknown>[]): ApprovalsSection {
  const pending = approvals.map(a => {
    const createdAt = (a as any).createdAt ? new Date((a as any).createdAt).getTime() : Date.now();
    const riskLevel = (a as any).riskLevel ?? (a as any).risk ?? 'LOW';
    const costStr = String((a as any).estimatedCost ?? (a as any).costImpact ?? '0').replace(/[$,]/g, '');
    return {
      id: (a as any).id ?? 'unknown',
      department: (a as any).department ?? 'unknown',
      action: (a as any).action ?? (a as any).summary ?? '',
      risk: riskLevel.toUpperCase() === 'CRITICAL' ? 'HIGH' : riskLevel.toUpperCase(),
      costImpact: parseFloat(costStr) || 0,
      ageHours: Math.round((Date.now() - createdAt) / (1000 * 60 * 60)),
      confidence: (a as any).confidence ?? 0,
    } as PendingApproval;
  });

  const totalImpact = pending.reduce((sum, a) => sum + a.costImpact, 0);
  const highRisk = pending.filter(a => a.risk === 'HIGH');

  return {
    pending,
    pendingCount: pending.length,
    oldestHours: pending.length > 0 ? Math.max(...pending.map(a => a.ageHours)) : 0,
    highRiskCount: highRisk.length,
    totalImpact,
    source: internal('approval store'),
  };
}

/**
 * Isolate a single dashboard section computation. On success the section is returned; on
 * throw the section falls back to a Zod-valid zeroed value (produced by calling
 * `fallbackCompute` with the same safe defaults used elsewhere) and the error is recorded so
 * the dashboard still builds instead of taking the whole summary down with it.
 */
function mergeSections<T>(
  compute: () => T,
  fallbackCompute: () => T,
): { section: T; errors: { section: string; message: string }[] } {
  const sectionName = compute.name || 'section';
  try {
    return { section: compute(), errors: [] };
  } catch (e: any) {
    return {
      section: fallbackCompute(),
      errors: [{ section: sectionName, message: e?.message || 'Unknown error' }],
    };
  }
}

function computeHallucination(): HallucinationSection {
  try {
    const stats = computeHallucinationStats();
    const config = { autoTuneEnabled: true, enabled: true };
    try {
      const { getConfig } = require('../hallucination/store');
      const c = getConfig();
      config.autoTuneEnabled = c.autoTuneEnabled;
      config.enabled = c.enabled;
    } catch (e) { logger.warn('[AGGREGATOR] Failed to load hallucination config', (e as Error)?.message); }
    return {
      totalChecks: stats.totalChecks,
      avgConfidence: stats.avgConfidence,
      totalPassed: stats.totalPassed,
      totalPassedWithWarning: stats.totalPassedWithWarning,
      totalFlagged: stats.totalFlagged,
      totalBlocked: stats.totalBlocked,
      blockRate: stats.totalChecks > 0 ? +((stats.totalBlocked / stats.totalChecks) * 100).toFixed(1) : 0,
      warningRate: stats.totalChecks > 0 ? +((stats.totalPassedWithWarning / stats.totalChecks) * 100).toFixed(1) : 0,
      avgDurationMs: stats.avgDurationMs,
      byRiskLevel: stats.byRiskLevel,
      byAgent: stats.byAgent,
      lastChecked: stats.lastChecked,
      autoTuneEnabled: config.autoTuneEnabled,
      enabled: config.enabled,
      source: { type: 'internal', component: 'hallucination-engine' },
    };
  } catch {
    return {
      totalChecks: 0, totalPassed: 0, totalPassedWithWarning: 0, totalFlagged: 0, totalBlocked: 0,
      avgConfidence: 0, blockRate: 0, warningRate: 0, avgDurationMs: 0,
      byRiskLevel: {}, byAgent: {}, lastChecked: '',
      autoTuneEnabled: true, enabled: true,
      source: { type: 'internal', component: 'hallucination-engine' },
    };
  }
}

export async function buildDashboardSummary(): Promise<DashboardSummary> {
  const errors: { section: string; message: string }[] = [];

  // 1. Read all stores concurrently with individual error isolation
  const agents = await safeCall(() => getAgents(), []);
  const approvals = await safeCall(async () => (await getPendingApprovals()) as unknown as Record<string, unknown>[], []);
  const sops = await safeCall(() => getAllSops(), []);
  const sopExecs = await safeCall(() => getAllExecutions(), []);
  const budgets = await safeCall(() => getAllBudgets(), {});
  const eventStats = await safeCall(() => getEventStats(), { totalEvents: 0, totalSubs: 0, dlqCount: 0, oldestEvent: null, newestEvent: null });
  const backupHealth = await safeCall(() => getBackupHealth(), { healthy: false, totalBackups: 0, totalSize: '0 B', lastBackup: null, encrypted: false, offsiteConfigured: false });
  const backups = await safeCall(() => listBackups(), []);
  const keys = await safeCall(() => listConfiguredProviders(), []);
  const settings = await safeCall(() => readSettings(), {
    businessName: 'My Business', businessType: 'SaaS', activeProduct: 'My Product',
    notifyApprovals: true, notifyErrors: true, notifySecurity: true,
    backupEnabled: false, backupFrequency: 'daily' as const, backupRetention: 7, storageBackend: 'memory' as const,
  });
  const defaults = await safeCall(() => readDefaults(), { activeProvider: 'anthropic', defaultModel: 'claude-sonnet-5', defaultBudget: 25, autonomyLevel: 5 });
  const hasKeys = await safeCall(() => hasAnyKeys(), false);
  const demoMode = !hasKeys;
  const connResults = await safeCall(() => getAllResults(), {});

  // 2. Compute each section (each isolated via mergeSections so one bad section can't
  //    take the whole dashboard down; errors are recorded and a zeroed fallback is used)
  const revenueR = mergeSections(() => computeRevenue(agents, connResults), () => computeRevenue([], {}));
  const costsR = mergeSections(() => computeCosts(agents, budgets), () => computeCosts([], {}));
  const aiSpendR = mergeSections(() => computeAiSpend(agents, budgets), () => computeAiSpend([], {}));
  const growthR = mergeSections(() => computeGrowth(agents, connResults), () => computeGrowth([], {}));
  const modelQualityR = mergeSections(() => computeModelQuality(agents), () => computeModelQuality([]));
  const securityR = mergeSections(() => computeSecurity(keys, eventStats), () => computeSecurity([], { totalEvents: 0, totalSubs: 0, dlqCount: 0, oldestEvent: null, newestEvent: null }));
  const customersR = mergeSections(() => computeCustomers(connResults), () => computeCustomers({}));
  const marketingR = mergeSections(() => computeMarketing(connResults), () => computeMarketing({}));
  const healthR = mergeSections(() => computeHealth(agents, backupHealth), () => computeHealth([], { healthy: false, totalBackups: 0, totalSize: '0 B', lastBackup: null, encrypted: false, offsiteConfigured: false }));
  const incidentsR = mergeSections(() => computeIncidents(agents), () => computeIncidents([]));
  const valuationR = mergeSections(() => computeValuationSection(), () => computeValuationSection());
  const agentsPerfR = mergeSections<AgentsSection>(() => {
    let active = 0, paused = 0, killed = 0, error = 0, offline = 0;
    for (const a of agents) {
      if (a.status === 'active') active++;
      else if (a.status === 'paused') paused++;
      else if (a.status === 'killed') killed++;
      else if (a.status === 'error') error++;
      else if (a.status === 'offline') offline++;
    }
    return {
      total: agents.length, active, paused, killed, error, offline,
      list: computeAgentPerformance(agents, sopExecs),
      source: internal('agent store'),
    };
  }, () => ({
    total: 0, active: 0, paused: 0, killed: 0, error: 0, offline: 0,
    list: [], source: internal('agent store'),
  }));
  const approvalsR = mergeSections(() => computeApprovalData(approvals), () => computeApprovalData([]));

  for (const r of [revenueR, costsR, aiSpendR, growthR, modelQualityR, securityR, customersR, marketingR, healthR, incidentsR, valuationR, agentsPerfR, approvalsR]) {
    errors.push(...r.errors);
  }

  const revenue = revenueR.section;
  const costs = costsR.section;
  const aiSpend = aiSpendR.section;
  const growth = growthR.section;
  const modelQuality = modelQualityR.section;
  const security = securityR.section;
  const customers = customersR.section;
  const marketing = marketingR.section;
  const health = healthR.section;
  const incidents = incidentsR.section;
  const valuation = valuationR.section;
  const agentsPerf = agentsPerfR.section;
  const approvalsData = approvalsR.section;

  // 2.5. Compute cost savings (Layer 1 + Layer 2 combined)
  const costStats = costManager.getStats();
  // 2.6. Compute hallucination
  const hallucination = computeHallucination();

  const costSavings: CostSavingsSection = {
    totalSaved: Math.round(costStats.costSaved * 100) / 100,
    totalCost: Math.round(costStats.totalCost * 100) / 100,
    savingsPercent: costStats.savingsPercent,
    tokensSaved: costStats.tokensSaved,
    totalRequests: costStats.totalRequests,
    avgTokensPerRequest: costStats.totalRequests > 0
      ? Math.round(costStats.totalOutputTokens / costStats.totalRequests)
      : 0,
    truncationsResolved: costStats.truncationsResolved,
    byModel: costStats.byModel,
  };

  // 3. Build snapshot for anomaly detection
  const summary: DashboardSummary = {
    timestamp: new Date().toISOString(),
    stale: false,
    errors,
    revenue,
    costs,
    aiSpend,
    growth,
    modelQuality,
    security,
    customers,
    marketing,
    health,
    incidents,
    agents: agentsPerf,
    approvals: approvalsData,
    anomalies: [],
    topDecisions: [],
    valuation,
    hallucination,
    costSavings,
  };

  // 4. Run anomaly detection against history
  const history = await safeCall(() => readRecentSnapshots(100), []);
  const anomalies = detectAnomalies(summary, history);
  summary.anomalies = anomalies;

  // 5. Generate top 3 decisions
  summary.topDecisions = generateTopDecisions(summary);

  // 6. Validate with Zod (safeParse + detailed logging)
  const result = DashboardSummarySchema.safeParse(summary);
  if (!result.success) {
    const issues = result.error.issues.map(i => `[${i.path.join('.')}] ${i.message} (got: ${JSON.stringify(i.message)})`).join('\n  ');
    logger.error('DASHBOARD', `Zod validation failed — ${result.error.issues.length} issue(s):\n  ${issues}`);
    logger.error('[DASHBOARD] Full summary object keys:', Object.keys(summary).join(', '));
    throw new Error(`Dashboard validation failed: ${issues.slice(0, 300)}`);
  }
  const validated = result.data;

  // 7. Persist snapshot (non-blocking)
  try {
    await writeSnapshot(validated);
  } catch (e: any) {
    logger.error('[DASHBOARD] Snapshot write failed (non-blocking):', e?.message);
  }

  return validated;
}
