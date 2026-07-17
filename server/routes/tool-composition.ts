import { Hono } from 'hono';
import { toolComposition, ComposedToolSchema } from '../agents/advanced/tool-composition';

const app = new Hono();

// ─── Compositions ────────────────────────────────────────────────

app.get('/', (c) => {
  return c.json(toolComposition.getAllCompositions());
});

app.post('/', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const parsed = ComposedToolSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
  try {
    const composed = toolComposition.registerComposition(parsed.data);
    return c.json(composed, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.get('/:name', (c) => {
  const name = c.req.param('name');
  const composed = toolComposition.getComposition(name);
  if (!composed) return c.json({ error: `Composition "${name}" not found` }, 404);
  return c.json(composed);
});

app.delete('/:name', (c) => {
  const name = c.req.param('name');
  const ok = toolComposition.unregisterComposition(name);
  if (!ok) return c.json({ error: `Composition "${name}" not found` }, 404);
  return c.json({ success: true });
});

// ─── Execution ───────────────────────────────────────────────────

app.post('/:name/execute', async (c) => {
  const name = c.req.param('name');
  if (!toolComposition.hasComposition(name)) {
    return c.json({ error: `Composition "${name}" not found` }, 404);
  }
  const body = await c.req.json().catch(() => null);
  if (body === null) return c.json({ error: 'Request body required' }, 400);

  const executor = async (toolName: string, args: Record<string, unknown>) => {
    const url = `http://localhost/tools/${toolName}/execute`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    });
    if (!res.ok) throw new Error(`Tool "${toolName}" returned ${res.status}`);
    return res.json();
  };

  try {
    const result = await toolComposition.execute(name, body.input ?? body, executor);
    return c.json(result, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

// ─── Results ─────────────────────────────────────────────────────

app.get('/results', (c) => {
  const name = c.req.query('name');
  if (name) return c.json(toolComposition.getResultsByComposition(name));
  return c.json(toolComposition.getAllResults());
});

app.get('/results/:id', (c) => {
  const result = toolComposition.getResult(c.req.param('id'));
  if (!result) return c.json({ error: 'Result not found' }, 404);
  return c.json(result);
});

app.delete('/results', (c) => {
  toolComposition.clearResults();
  return c.json({ success: true });
});

// ─── Config ──────────────────────────────────────────────────────

app.get('/config', (c) => {
  return c.json(toolComposition.getConfig());
});

app.put('/config', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const config = toolComposition.updateConfig(body);
  return c.json(config);
});

// ─── Stats & Health ──────────────────────────────────────────────

app.get('/stats', (c) => {
  return c.json(toolComposition.getStats());
});

app.get('/health', (c) => {
  return c.json(toolComposition.getHealth());
});

// ─── Data ────────────────────────────────────────────────────────

app.get('/export', (c) => {
  return c.json(toolComposition.exportData());
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = toolComposition.importData(body);
    return c.json(result);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

export default app;
