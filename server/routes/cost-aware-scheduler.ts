import { Hono } from 'hono';
import { costAwareScheduler, TaskSpecSchema, ModelOptionSchema } from '../agents/advanced/cost-aware-scheduler';

const app = new Hono();

// ─── Config ───────────────────────────────────────────────────────

app.get('/config', (c) => {
  return c.json(costAwareScheduler.getConfig());
});

app.put('/config', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const config = costAwareScheduler.updateConfig(body);
  return c.json(config);
});

// ─── Schedule ─────────────────────────────────────────────────────

app.post('/schedule', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = costAwareScheduler.schedule(body);
    return c.json(result, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.post('/estimate', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const estimates = costAwareScheduler.estimateOptions(body);
  return c.json(estimates);
});

// ─── Models ────────────────────────────────────────────────────────

app.get('/models', (c) => {
  return c.json(costAwareScheduler.getAllModels());
});

app.post('/models', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const parsed = ModelOptionSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
  costAwareScheduler.registerModel(parsed.data);
  return c.json({ success: true }, 201);
});

app.delete('/models/:modelId', (c) => {
  const removed = costAwareScheduler.removeModel(c.req.param('modelId'));
  if (!removed) return c.json({ error: 'Model not found' }, 404);
  return c.json({ success: true });
});

// ─── Stats & Health ───────────────────────────────────────────────

app.get('/stats', (c) => {
  return c.json(costAwareScheduler.getStats());
});

app.get('/health', (c) => {
  return c.json(costAwareScheduler.getHealth());
});

// ─── Data ─────────────────────────────────────────────────────────

app.get('/export', (c) => {
  return c.json(costAwareScheduler.exportData());
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = costAwareScheduler.importData(body);
    return c.json(result);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

export default app;
