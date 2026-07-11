import { Hono } from 'hono';
import { createHandler, safeInt } from '../lib/BaseRouter';
import { buildDashboardSummary } from '../dashboard/aggregator';
import { logger } from '../observability/logger';
import { readRecentSnapshots } from '../dashboard/snapshots';

const app = new Hono();

const FALLBACK = {
  timestamp: () => new Date().toISOString(),
  stale: true,
  errors: [] as { section: string; message: string }[],
  revenue: { mrr: 0, arr: 0, growth: 0, source: { type: 'unknown' as const } },
  costs: { total: 0, breakdown: {}, source: { type: 'unknown' as const } },
  aiSpend: { total: 0, byProvider: {}, byAgent: [], budgets: {}, source: { type: 'unknown' as const } },
  growth: { signups: 0, activation: 0, retention: 0, ltv: 0, cac: 0, source: { type: 'unknown' as const } },
  modelQuality: { accuracy: 0, hallucinationRate: 0, latency: 0, costPer1k: 0, source: { type: 'unknown' as const } },
  security: { alerts: 0, keyStatus: { anthropic: false, openai: false, gemini: false }, failedLogins: 0, promptInjections: 0, source: { type: 'unknown' as const } },
  customers: { csat: 0, nps: 0, tickets: 0, responseTime: 0, source: { type: 'unknown' as const } },
  marketing: { spend: 0, roas: 0, cac: 0, byChannel: {}, source: { type: 'unknown' as const } },
  health: { uptime: 0, errorRate: 0, p95Latency: 0, queueDepth: 0, source: { type: 'unknown' as const } },
  incidents: { open: [], resolving: [], resolved: [], critical: 0, source: { type: 'unknown' as const } },
  agents: { total: 0, active: 0, paused: 0, killed: 0, error: 0, offline: 0, list: [], source: { type: 'unknown' as const } },
  approvals: { pending: [], pendingCount: 0, oldestHours: 0, highRiskCount: 0, totalImpact: 0, source: { type: 'unknown' as const } },
  anomalies: [],
  topDecisions: [],
};

app.get('/summary', createHandler(async (c) => {
  try {
    const summary = await buildDashboardSummary();
    return c.json(summary);
  } catch (e: any) {
    const msg = e?.message || e?.issues || 'Failed to build dashboard summary';
    logger.error('[DASHBOARD] buildDashboardSummary() failed:', e instanceof Error ? e.stack : e);
    if (e?.issues) {
      logger.error('[DASHBOARD] Zod issues:', JSON.stringify(e.issues, null, 2));
    }
    return c.json({
      ...FALLBACK,
      timestamp: FALLBACK.timestamp(),
      errors: [{ section: 'aggregator', message: typeof msg === 'string' ? msg : JSON.stringify(msg) }],
      error: typeof msg === 'string' ? msg : 'Dashboard build failed',
    }, 500);
  }
}));

app.get('/history', createHandler(async (c) => {
  try {
    const limit = safeInt(c.req.query('limit'), 100, 1, 1000);
    const history = readRecentSnapshots(limit);
    return c.json({ history, count: history.length });
  } catch {
    return c.json({ history: [], count: 0 });
  }
}));

export default app;
