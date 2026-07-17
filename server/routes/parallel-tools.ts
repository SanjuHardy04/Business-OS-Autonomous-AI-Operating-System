import { Hono } from 'hono';
import { parallelToolExecutor, ParallelToolCallSchema } from '../agents/advanced/parallel-tools';

const app = new Hono();

// ─── Config ───────────────────────────────────────────────────────

app.get('/config', (c) => {
  return c.json(parallelToolExecutor.getConfig());
});

app.put('/config', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const config = parallelToolExecutor.updateConfig(body);
  return c.json(config);
});

// ─── Execution ────────────────────────────────────────────────────

app.post('/execute', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const { calls } = body;
  if (!Array.isArray(calls) || calls.length === 0) {
    return c.json({ error: 'calls array required with at least one item' }, 400);
  }

  const parsed = calls.map((call: any) => ParallelToolCallSchema.safeParse(call));
  const invalid = parsed.find((p: any) => !p.success);
  if (invalid) return c.json({ error: invalid.error.issues }, 400);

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
    const result = await parallelToolExecutor.executeBatch(
      parsed.map((p: any) => p.data),
      executor,
    );
    return c.json(result, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

// ─── Results ──────────────────────────────────────────────────────

app.get('/results', (c) => {
  return c.json(parallelToolExecutor.getAllResults());
});

app.get('/results/:id', (c) => {
  const result = parallelToolExecutor.getResult(c.req.param('id'));
  if (!result) return c.json({ error: 'Result not found' }, 404);
  return c.json(result);
});

app.delete('/results', (c) => {
  parallelToolExecutor.clearResults();
  return c.json({ success: true });
});

// ─── Stats & Health ───────────────────────────────────────────────

app.get('/stats', (c) => {
  return c.json(parallelToolExecutor.getStats());
});

app.get('/health', (c) => {
  return c.json(parallelToolExecutor.getHealth());
});

// ─── Data ─────────────────────────────────────────────────────────

app.get('/export', (c) => {
  return c.json(parallelToolExecutor.exportData());
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = parallelToolExecutor.importData(body);
    return c.json(result);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

export default app;
