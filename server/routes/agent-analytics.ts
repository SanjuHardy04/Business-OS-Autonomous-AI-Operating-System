import { Hono } from 'hono';
import { agentPerformanceAnalytics } from '../agents/advanced/analytics';

const app = new Hono();

// ─── Record ──────────────────────────────────────────────────────────

app.post('/record', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const r = agentPerformanceAnalytics.record(body);
    return c.json(r, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.post('/record-batch', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !Array.isArray(body)) return c.json({ error: 'Array of records required' }, 400);
  try {
    const records = agentPerformanceAnalytics.recordBatch(body);
    return c.json(records, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

// ─── Get Records ─────────────────────────────────────────────────────

app.get('/records', (c) => {
  const agentId = c.req.query('agentId');
  return c.json(agentPerformanceAnalytics.getRecords(agentId));
});

// ─── Metrics ─────────────────────────────────────────────────────────

app.get('/metrics/:agentId', (c) => {
  const agentId = c.req.param('agentId');
  return c.json(agentPerformanceAnalytics.getAgentMetrics(agentId));
});

app.get('/metrics', (_c) => {
  return _c.json(agentPerformanceAnalytics.getAllMetrics());
});

// ─── Time Series ─────────────────────────────────────────────────────

app.get('/timeseries/:agentId/:metric', (c) => {
  const agentId = c.req.param('agentId');
  const metric = c.req.param('metric') as any;
  const bucketMs = Number(c.req.query('bucketMs')) || 300000;
  return c.json(agentPerformanceAnalytics.getTimeSeries(agentId, metric, bucketMs));
});

// ─── Stats & Health ──────────────────────────────────────────────────

app.get('/stats', (_c) => {
  return _c.json(agentPerformanceAnalytics.getStats());
});

app.get('/health', (_c) => {
  return _c.json(agentPerformanceAnalytics.getHealth());
});

// ─── Export / Import ─────────────────────────────────────────────────

app.get('/export', (_c) => {
  return _c.json(agentPerformanceAnalytics.exportData());
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = agentPerformanceAnalytics.importData(body);
    return c.json(result, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

export default app;
