import { Hono } from 'hono';
import { agenticCache } from '../agents/advanced/agentic-cache';

const app = new Hono();

app.get('/', (c) => {
  const stats = agenticCache.getStats();
  return c.json(stats);
});

app.get('/health', (c) => {
  return c.json(agenticCache.getHealth());
});

app.get('/config', (c) => {
  return c.json(agenticCache.getConfig());
});

app.put('/config', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const config = agenticCache.updateConfig(body);
  return c.json(config);
});

app.get('/:key', (c) => {
  const result = agenticCache.get(c.req.param('key'));
  if (!result.hit) return c.json({ error: 'Cache miss' }, 404);
  return c.json(result.entry);
});

app.put('/:key', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const entry = agenticCache.set({ key: c.req.param('key'), value: body.value, ...body });
  return c.json(entry, 201);
});

app.delete('/:key', (c) => {
  const ok = agenticCache.delete(c.req.param('key'));
  if (!ok) return c.json({ error: 'Key not found' }, 404);
  return c.json({ success: true });
});

app.get('/category/:category', (c) => {
  const category = c.req.param('category') as any;
  return c.json(agenticCache.getByCategory(category));
});

app.get('/agent/:agentId', (c) => {
  return c.json(agenticCache.getByAgent(c.req.param('agentId')));
});

app.get('/search/:partialKey', (c) => {
  return c.json(agenticCache.findSimilar(c.req.param('partialKey')));
});

app.post('/clear', (c) => {
  agenticCache.clear();
  return c.json({ success: true });
});

app.post('/clear-category', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body?.category) return c.json({ error: 'category is required' }, 400);
  const count = agenticCache.clearByCategory(body.category);
  return c.json({ cleared: count });
});

app.post('/clear-agent', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body?.agentId) return c.json({ error: 'agentId is required' }, 400);
  const count = agenticCache.clearByAgent(body.agentId);
  return c.json({ cleared: count });
});

app.post('/evict-expired', (c) => {
  const count = agenticCache.evictExpired();
  return c.json({ evicted: count });
});

app.get('/export', (c) => {
  return c.json(agenticCache.exportData());
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body?.entries) return c.json({ error: 'Import data with entries required' }, 400);
  const count = agenticCache.importData(body);
  return c.json({ imported: count });
});

app.post('/start-cleanup', (c) => {
  agenticCache.startCleanup();
  return c.json({ success: true });
});

app.post('/stop-cleanup', (c) => {
  agenticCache.stopCleanup();
  return c.json({ success: true });
});

export default app;
