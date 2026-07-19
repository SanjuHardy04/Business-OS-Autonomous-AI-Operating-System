import { Hono } from 'hono';
import { ragDiagnostics, RagDiagnosticsConfigSchema, MonitorInputSchema, RemediateInputSchema } from '../agents/advanced/rag-diagnostics';

const app = new Hono();

// ── Events ────────────────────────────────────────────────────

app.get('/', (c) => {
  const patternName = c.req.query('patternName');
  const failureType = c.req.query('failureType');
  const severity = c.req.query('severity');
  const limit = c.req.query('limit') ? parseInt(c.req.query('limit')!, 10) : undefined;
  const since = c.req.query('since');
  return c.json(ragDiagnostics.getEvents({ patternName, failureType, severity, limit, since }));
});

// ── Non-parameter routes must come before /:id ─────────────────

app.get('/stats', (c) => {
  return c.json(ragDiagnostics.getStats());
});

app.get('/health', (c) => {
  return c.json(ragDiagnostics.health());
});

app.post('/export', (c) => {
  return c.json(ragDiagnostics.exportData());
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || (!Array.isArray(body?.events) && !body?.patternStats)) {
    return c.json({ error: 'events array or patternStats object required' }, 400);
  }
  const count = ragDiagnostics.importData(body);
  return c.json({ imported: count }, 201);
});

app.post('/clear', (c) => {
  const count = ragDiagnostics.clearResolved();
  return c.json({ cleared: count });
});

app.post('/monitor', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const parsed = MonitorInputSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid input', details: parsed.error.flatten() }, 400);
  }
  const { patternName, context } = parsed.data;
  try {
    const result = await ragDiagnostics.monitor(patternName, context as any);
    return c.json(result);
  } catch (err: any) {
    return c.json({ error: err?.message || 'Monitor failed' }, 500);
  }
});

app.post('/remediate', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const parsed = RemediateInputSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid input', details: parsed.error.flatten() }, 400);
  }
  const { query, failedPatternName, context } = parsed.data;
  const result = ragDiagnostics.autoRemediate(query, failedPatternName, context as any);
  return c.json(result);
});

app.get('/pattern-stats', (c) => {
  const patternName = c.req.query('patternName');
  return c.json(ragDiagnostics.getPatternStats(patternName));
});

app.get('/config', (c) => {
  return c.json(ragDiagnostics.getConfig());
});

app.post('/config', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const parsed = RagDiagnosticsConfigSchema.partial().safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid config', details: parsed.error.flatten() }, 400);
  }
  const config = ragDiagnostics.updateConfig(parsed.data);
  return c.json(config);
});

// ── Parameterized routes ──────────────────────────────────────

app.get('/:id', (c) => {
  const id = c.req.param('id');
  const events = ragDiagnostics.getEvents();
  const event = events.find(e => e.id === id);
  if (!event) return c.json({ error: 'Event not found' }, 404);
  return c.json(event);
});

app.post('/:id/acknowledge', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => null);
  const acknowledgedBy = body?.acknowledgedBy;
  if (!ragDiagnostics.acknowledge(id, acknowledgedBy)) {
    return c.json({ error: 'Event not found' }, 404);
  }
  return c.json({ ok: true });
});

export default app;
