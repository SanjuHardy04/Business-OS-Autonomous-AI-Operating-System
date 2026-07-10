import { describe, test, expect, beforeAll, vi } from 'bun:test';
import type { DashboardSummary, Anomaly, AgentPerformance, PendingApproval } from '../types';

// ─── Sources Tests ─────────────────────────────────────────
describe('Dashboard — Sources', () => {
  let S: typeof import('../sources');

  beforeAll(async () => { S = await import('../sources'); });

  test('manual creates DataSource with type manual', () => {
    const ds = S.manual() as any;
    expect(ds.type).toBe('manual');
    expect(ds.enteredBy).toBe('founder');
  });

  test('manual accepts custom enteredBy', () => {
    expect((S.manual('boss') as any).enteredBy).toBe('boss');
  });

  test('webhook creates with source', () => {
    const ds = S.webhook('stripe') as any;
    expect(ds.type).toBe('webhook');
    expect(ds.source).toBe('stripe');
    expect(typeof ds.receivedAt).toBe('string');
  });

  test('aura creates with known source', () => {
    expect((S.aura() as any).source).toBe('aura-dashboard');
  });

  test('calculated stores formula and inputs', () => {
    const ds = S.calculated('a+b', 'a', 'b') as any;
    expect(ds.formula).toBe('a+b');
    expect(ds.inputs).toEqual(['a', 'b']);
  });

  test('budget stores source', () => {
    expect((S.budget('stripe') as any).from).toBe('stripe');
  });

  test('estimated stores method', () => {
    expect((S.estimated('regression') as any).method).toBe('regression');
  });

  test('billed stores provider and period YYYY-MM', () => {
    const ds = S.billed('openai') as any;
    expect(ds.provider).toBe('openai');
    expect(ds.period).toMatch(/^\d{4}-\d{2}$/);
  });

  test('internal stores component', () => {
    expect((S.internal('backup') as any).component).toBe('backup');
  });

  test('unknown has no extra fields', () => {
    expect(S.unknown()).toEqual({ type: 'unknown' });
  });

  test('sourceLabel returns emoji-prefixed string', () => {
    expect(S.sourceLabel(S.manual())).toBe('📝 Manual');
    expect(S.sourceLabel(S.unknown())).toBe('⚠️ Unknown');
    expect(S.sourceLabel(S.webhook('stripe'))).toBe('💳 stripe');
  });

  test('isFresh returns true for static types', () => {
    expect(S.isFresh(S.manual())).toBe(true);
    expect(S.isFresh(S.calculated('x', 'y'))).toBe(true);
    expect(S.isFresh(S.budget('x'))).toBe(true);
    expect(S.isFresh(S.internal('x'))).toBe(true);
  });

  test('isFresh returns false for unknown', () => {
    expect(S.isFresh(S.unknown())).toBe(false);
  });

  test('isFresh checks timestamp age for webhook', () => {
    const fresh = S.webhook('test');
    expect(S.isFresh(fresh, 60)).toBe(true);
  });

  test('isFresh returns false for stale webhook', () => {
    const stale = { type: 'webhook' as const, source: 'test', receivedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString() };
    expect(S.isFresh(stale, 60)).toBe(false);
  });
});

// ─── Helper: build minimal DashboardSummary ────────────────
function makeSummary(overrides: Partial<DashboardSummary> = {}): DashboardSummary {
  const unknown = () => ({ type: 'unknown' as const });
  return {
    timestamp: new Date().toISOString(),
    stale: false,
    errors: [],
    revenue: { mrr: 0, arr: 0, growth: 0, source: unknown() },
    costs: { total: 0, breakdown: {}, source: unknown() },
    aiSpend: { total: 0, byProvider: {}, byAgent: [], budgets: {}, source: unknown() },
    growth: { signups: 0, activation: 0, retention: 0, ltv: 0, cac: 0, source: unknown() },
    modelQuality: { accuracy: 0, hallucinationRate: 0, latency: 0, costPer1k: 0, source: unknown() },
    security: { alerts: 0, keyStatus: {}, failedLogins: 0, promptInjections: 0, source: unknown() },
    customers: { csat: 0, nps: 0, tickets: 0, responseTime: 0, source: unknown() },
    marketing: { spend: 0, roas: 0, cac: 0, byChannel: {}, source: unknown() },
    health: { uptime: 0, errorRate: 0, p95Latency: 0, queueDepth: 0, source: unknown() },
    incidents: { open: [], resolving: [], resolved: [], critical: 0, source: unknown() },
    agents: {
      total: 0, active: 0, paused: 0, killed: 0, error: 0, offline: 0, list: [], source: unknown(),
    },
    approvals: {
      pending: [], pendingCount: 0, oldestHours: 0, highRiskCount: 0, totalImpact: 0, source: unknown(),
    },
    anomalies: [],
    topDecisions: [],
    valuation: {
      currentValuation: 0, targetValuation: 0, progressPercent: 0, currentMultiple: 0,
      currentMilestone: '', source: unknown(),
    },
    hallucination: {
      totalChecks: 0, totalPassed: 0, totalPassedWithWarning: 0, totalFlagged: 0,
      totalBlocked: 0, avgConfidence: 0, blockRate: 0, warningRate: 0, avgDurationMs: 0,
      byRiskLevel: {}, byAgent: {}, lastChecked: '', autoTuneEnabled: false, enabled: false,
      source: unknown(),
    },
    ...overrides,
  };
}

function makeAgent(overrides: Partial<AgentPerformance> = {}): AgentPerformance {
  return {
    id: 'a1', name: 'Agent-1', model: 'gpt-4', status: 'active',
    tasksCompleted: 10, successRate: 94, spend: 100, budget: 200,
    autonomyLevel: 3, trustLevel: 'trusted', estimatedValuePerHour: 50,
    ...overrides,
  };
}

function makeApproval(overrides: Partial<PendingApproval> = {}): PendingApproval {
  return {
    id: 'apr1', department: 'eng', action: 'deploy to prod',
    risk: 'HIGH', costImpact: 5000, ageHours: 6, confidence: 85,
    ...overrides,
  };
}

// ─── Anomalies Tests ───────────────────────────────────────
describe('Dashboard — Anomalies', () => {
  let A: typeof import('../anomalies');

  beforeAll(async () => { A = await import('../anomalies'); });

  test('no anomalies for clean summary', () => {
    const result = A.detectAnomalies(makeSummary(), []);
    expect(result).toEqual([]);
  });

  test('detects ai_spend_spike when current > 3x 7d avg', () => {
    const history = [
      makeSummary({ aiSpend: { ...makeSummary().aiSpend, total: 100 } }),
      makeSummary({ aiSpend: { ...makeSummary().aiSpend, total: 100 } }),
    ];
    const current = makeSummary({ aiSpend: { ...makeSummary().aiSpend, total: 400 } });
    const result = A.detectAnomalies(current, history);
    expect(result.some(a => a.type === 'ai_spend_spike')).toBe(true);
  });

  test('no ai_spend_spike when current within 3x', () => {
    const history = [
      makeSummary({ aiSpend: { ...makeSummary().aiSpend, total: 100 } }),
      makeSummary({ aiSpend: { ...makeSummary().aiSpend, total: 100 } }),
    ];
    const current = makeSummary({ aiSpend: { ...makeSummary().aiSpend, total: 250 } });
    expect(A.detectAnomalies(current, history).some(a => a.type === 'ai_spend_spike')).toBe(false);
  });

  test('detects revenue_drop when MRR < 70% of yesterday', () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const history = [makeSummary({
      revenue: { mrr: 100000, arr: 0, growth: 0, source: { type: 'unknown' as const } },
      timestamp: yesterday.toISOString(),
    })];
    const current = makeSummary({
      revenue: { mrr: 50000, arr: 0, growth: 0, source: { type: 'unknown' as const } },
    });
    const result = A.detectAnomalies(current, history);
    expect(result.some(a => a.type === 'revenue_drop')).toBe(true);
  });

  test('detects hallucination_spike when rate > 5', () => {
    const current = makeSummary({
      modelQuality: { accuracy: 90, hallucinationRate: 7, latency: 200, costPer1k: 0.01, source: { type: 'unknown' as const } },
    });
    expect(A.detectAnomalies(current, []).some(a => a.type === 'hallucination_spike')).toBe(true);
  });

  test('detects budget_overrun when agent > 90% budget', () => {
    const current = makeSummary({
      agents: {
        total: 1, active: 1, paused: 0, killed: 0, error: 0, offline: 0,
        list: [makeAgent({ spend: 190, budget: 200 })],
        source: { type: 'unknown' as const },
      },
    });
    expect(A.detectAnomalies(current, []).some(a => a.type === 'budget_overrun')).toBe(true);
  });

  test('detects budget_exceeded when spend > budget', () => {
    const current = makeSummary({
      agents: {
        total: 1, active: 1, paused: 0, killed: 0, error: 0, offline: 0,
        list: [makeAgent({ spend: 300, budget: 200 })],
        source: { type: 'unknown' as const },
      },
    });
    expect(A.detectAnomalies(current, []).some(a => a.type === 'budget_exceeded')).toBe(true);
  });

  test('detects brute_force when failedLogins > 100', () => {
    const current = makeSummary({
      security: { alerts: 0, keyStatus: {}, failedLogins: 150, promptInjections: 0, source: { type: 'unknown' as const } },
    });
    expect(A.detectAnomalies(current, []).some(a => a.type === 'brute_force')).toBe(true);
  });

  test('detects model_accuracy_drop when accuracy < 80 and > 0', () => {
    const current = makeSummary({
      modelQuality: { accuracy: 65, hallucinationRate: 0, latency: 0, costPer1k: 0, source: { type: 'unknown' as const } },
    });
    expect(A.detectAnomalies(current, []).some(a => a.type === 'model_accuracy_drop')).toBe(true);
  });

  test('detects approval_stale when any > 4h', () => {
    const current = makeSummary({
      approvals: {
        pending: [makeApproval({ ageHours: 6 })], pendingCount: 1, oldestHours: 6,
        highRiskCount: 1, totalImpact: 5000, source: { type: 'unknown' as const },
      },
    });
    expect(A.detectAnomalies(current, []).some(a => a.type === 'approval_stale')).toBe(true);
  });

  test('detects agents_degraded when agent status is error', () => {
    const current = makeSummary({
      agents: {
        total: 1, active: 0, paused: 0, killed: 0, error: 1, offline: 0,
        list: [makeAgent({ status: 'error' })],
        source: { type: 'unknown' as const },
      },
    });
    expect(A.detectAnomalies(current, []).some(a => a.type === 'agents_degraded')).toBe(true);
  });

  test('detects latency_spike when p95Latency > 1000', () => {
    const current = makeSummary({
      health: { uptime: 99, errorRate: 0, p95Latency: 1500, queueDepth: 0, source: { type: 'unknown' as const } },
    });
    expect(A.detectAnomalies(current, []).some(a => a.type === 'latency_spike')).toBe(true);
  });
});

// ─── Decisions Tests ───────────────────────────────────────
describe('Dashboard — Decisions', () => {
  let D: typeof import('../decisions');

  beforeAll(async () => { D = await import('../decisions'); });

  test('no decisions for clean summary', () => {
    expect(D.generateTopDecisions(makeSummary())).toEqual([]);
  });

  test('generates budget exceeded decision', () => {
    const s = makeSummary({
      agents: {
        total: 1, active: 1, paused: 0, killed: 0, error: 0, offline: 0,
        list: [makeAgent({ spend: 300, budget: 200 })],
        source: { type: 'unknown' as const },
      },
    });
    const d = D.generateTopDecisions(s);
    expect(d.some(dd => dd.id.startsWith('budget-'))).toBe(true);
  });

  test('generates stale high-risk approval decision', () => {
    const s = makeSummary({
      approvals: {
        pending: [makeApproval({ ageHours: 10, risk: 'HIGH' })],
        pendingCount: 1, oldestHours: 10, highRiskCount: 1, totalImpact: 5000,
        source: { type: 'unknown' as const },
      },
    });
    const d = D.generateTopDecisions(s);
    expect(d.some(dd => dd.id.startsWith('approval-'))).toBe(true);
  });

  test('generates degraded agent decision', () => {
    const s = makeSummary({
      agents: {
        total: 1, active: 0, paused: 0, killed: 0, error: 1, offline: 0,
        list: [makeAgent({ status: 'error' })],
        source: { type: 'unknown' as const },
      },
    });
    const d = D.generateTopDecisions(s);
    expect(d.some(dd => dd.id.startsWith('agent-'))).toBe(true);
  });

  test('generates unacknowledged critical anomaly decision', () => {
    const s = makeSummary({
      anomalies: [{
        id: 'anom-1', type: 'brute_force', severity: 'critical' as const,
        message: 'Brute force detected', data: { count: 150 },
        timestamp: new Date().toISOString(), acknowledged: false,
      }],
    });
    const d = D.generateTopDecisions(s);
    expect(d.some(dd => dd.id.startsWith('anomaly-'))).toBe(true);
    expect(d.some(dd => dd.risk === 'critical')).toBe(true);
  });

  test('generates killed agent decision', () => {
    const s = makeSummary({
      agents: {
        total: 1, active: 0, paused: 0, killed: 1, error: 0, offline: 0,
        list: [makeAgent({ status: 'killed' })],
        source: { type: 'unknown' as const },
      },
    });
    const d = D.generateTopDecisions(s);
    expect(d.some(dd => dd.id.startsWith('agent-killed-'))).toBe(true);
  });

  test('limits to top 3 decisions sorted by risk', () => {
    const s = makeSummary({
      agents: {
        total: 3, active: 0, paused: 0, killed: 0, error: 3, offline: 0,
        list: [
          makeAgent({ id: 'e1', status: 'error', spend: 400, budget: 200 }),
          makeAgent({ id: 'e2', status: 'error', spend: 500, budget: 200 }),
          makeAgent({ id: 'e3', status: 'error', spend: 600, budget: 200 }),
        ],
        source: { type: 'unknown' as const },
      },
    });
    const d = D.generateTopDecisions(s);
    expect(d.length).toBeLessThanOrEqual(3);
    if (d.length >= 2) {
      const riskRank: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1 };
      expect(riskRank[d[0].risk]).toBeGreaterThanOrEqual(riskRank[d[1].risk]);
    }
  });

  test('acknowledged anomalies do not generate decisions', () => {
    const s = makeSummary({
      anomalies: [{
        id: 'anom-ack', type: 'brute_force', severity: 'critical' as const,
        message: 'Brute force', data: { count: 150 },
        timestamp: new Date().toISOString(), acknowledged: true,
      }],
    });
    expect(D.generateTopDecisions(s).some(dd => dd.id.startsWith('anomaly-'))).toBe(false);
  });
});
