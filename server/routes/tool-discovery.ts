import { Hono } from 'hono';
import { automaticToolDiscoverer } from '../agents/advanced/tool-discovery';

const app = new Hono();

app.get('/', (c) => {
  const tools = automaticToolDiscoverer.getDiscoveredTools();
  return c.json(tools.map(t => ({
    name: t.name,
    description: t.description,
    path: t.path,
    method: t.method,
    baseUrl: t.baseUrl,
    tags: t.tags,
    source: t.source,
    discoveredAt: t.discoveredAt,
  })));
});

app.get('/definitions', (c) => {
  return c.json(automaticToolDiscoverer.getToolDefinitions());
});

app.get('/records', (c) => {
  return c.json(automaticToolDiscoverer.getDiscoveryRecords().map(r => ({
    id: r.id,
    source: r.source,
    result: r.result,
    createdAt: r.createdAt,
  })));
});

app.get('/stats', (c) => {
  return c.json(automaticToolDiscoverer.getStats());
});

app.get('/:name', (c) => {
  const tool = automaticToolDiscoverer.getDiscoveredTool(c.req.param('name'));
  if (!tool) return c.json({ error: 'Tool not found' }, 404);
  return c.json(tool);
});

app.post('/discover', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || (!body.url && !body.spec)) return c.json({ error: 'url or spec is required' }, 400);

  try {
    const result = body.url
      ? await automaticToolDiscoverer.discoverFromUrl(body.url, body.config)
      : automaticToolDiscoverer.discoverFromSpec(body.spec, body.source || 'inline', body.config);
    return c.json(result, result.errors.length > 0 ? 207 : 200);
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : 'Discovery failed' }, 500);
  }
});

app.delete('/:name', (c) => {
  const ok = automaticToolDiscoverer.removeDiscoveredTool(c.req.param('name'));
  if (!ok) return c.json({ error: 'Tool not found' }, 404);
  return c.json({ success: true });
});

app.post('/clear', (c) => {
  automaticToolDiscoverer.clear();
  return c.json({ success: true });
});

export default app;
