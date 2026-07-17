import { Hono } from 'hono';
import { crossFrameworkBridge, FrameworkTypeSchema } from '../agents/advanced/cross-framework-bridge';

const app = new Hono();

app.get('/', (c) => {
  return c.json(crossFrameworkBridge.getStats());
});

app.get('/health', (c) => {
  return c.json(crossFrameworkBridge.getHealth());
});

app.get('/config', (c) => {
  return c.json(crossFrameworkBridge.getConfig());
});

app.put('/config', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const config = crossFrameworkBridge.updateConfig(body);
  return c.json(config);
});

// ─── Delegates ───────────────────────────────────────────────────

app.get('/delegates', (c) => {
  return c.json({
    frameworks: crossFrameworkBridge.getRegisteredFrameworks(),
    infos: crossFrameworkBridge.getAllDelegateInfo(),
  });
});

app.get('/delegates/:framework', (c) => {
  const fw = c.req.param('framework') as any;
  const parsed = FrameworkTypeSchema.safeParse(fw);
  if (!parsed.success) return c.json({ error: `Invalid framework "${fw}"` }, 400);
  const info = crossFrameworkBridge.getDelegateInfo(parsed.data);
  if (!info) return c.json({ error: `Framework "${fw}" not registered` }, 404);
  return c.json(info);
});

// ─── Task Execution ──────────────────────────────────────────────

app.post('/run/:framework', async (c) => {
  const fw = c.req.param('framework') as any;
  const parsed = FrameworkTypeSchema.safeParse(fw);
  if (!parsed.success) return c.json({ error: `Invalid framework "${fw}"` }, 400);
  const body = await c.req.json().catch(() => null);
  if (!body?.input) return c.json({ error: '"input" required in request body' }, 400);
  try {
    const result = await crossFrameworkBridge.runTask(parsed.data, body.input, body.config);
    return c.json(result, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.post('/run-all', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body?.input) return c.json({ error: '"input" required in request body' }, 400);
  try {
    const results = await crossFrameworkBridge.runAll(body.input, body.config);
    return c.json(results, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.post('/run-pipeline', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body?.input || !body?.steps) return c.json({ error: '"input" and "steps" required' }, 400);
  try {
    const result = await crossFrameworkBridge.runPipeline(body.input, body.steps);
    return c.json(result, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

// ─── Results ─────────────────────────────────────────────────────

app.get('/results', (c) => {
  const framework = c.req.query('framework') as any;
  if (framework) {
    const parsed = FrameworkTypeSchema.safeParse(framework);
    if (!parsed.success) return c.json({ error: `Invalid framework "${framework}"` }, 400);
    return c.json(crossFrameworkBridge.getResultsByFramework(parsed.data));
  }
  return c.json(crossFrameworkBridge.getAllResults());
});

app.get('/results/:id', (c) => {
  const result = crossFrameworkBridge.getResult(c.req.param('id'));
  if (!result) return c.json({ error: 'Result not found' }, 404);
  return c.json(result);
});

app.delete('/results', (c) => {
  crossFrameworkBridge.clearResults();
  return c.json({ success: true });
});

// ─── Cancel ──────────────────────────────────────────────────────

app.post('/cancel/:id', (c) => {
  const ok = crossFrameworkBridge.cancelTask(c.req.param('id'));
  if (!ok) return c.json({ error: 'Task not found or not running' }, 404);
  return c.json({ success: true });
});

app.post('/cancel-all', (c) => {
  const count = crossFrameworkBridge.cancelAll();
  return c.json({ cancelled: count });
});

// ─── Running Tasks ───────────────────────────────────────────────

app.get('/running', (c) => {
  return c.json({ tasks: crossFrameworkBridge.getRunningTasks() });
});

// ─── Data ────────────────────────────────────────────────────────

app.get('/export', (c) => {
  return c.json(crossFrameworkBridge.exportData());
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const count = crossFrameworkBridge.importData(body);
    return c.json({ imported: count });
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

export default app;
