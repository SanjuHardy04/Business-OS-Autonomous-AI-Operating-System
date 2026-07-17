import { Hono } from 'hono';
import { abTestingFramework } from '../agents/advanced/ab-testing';

const app = new Hono();

// ─── List & Get ────────────────────────────────────────────────────

app.get('/', (c) => {
  return c.json(abTestingFramework.listExperiments());
});

app.get('/:id', (c) => {
  const id = c.req.param('id');
  const exp = abTestingFramework.getExperiment(id);
  if (!exp) return c.json({ error: 'Experiment not found' }, 404);
  return c.json(exp);
});

// ─── Create ────────────────────────────────────────────────────────

app.post('/', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const exp = abTestingFramework.createExperiment(body);
    return c.json(exp, 201);
  } catch (e: any) {
    if (e.message?.includes('already exists')) return c.json({ error: e.message }, 409);
    return c.json({ error: e.message }, 400);
  }
});

// ─── Update ────────────────────────────────────────────────────────

app.put('/:id', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const exp = abTestingFramework.updateExperiment(id, body);
    return c.json(exp);
  } catch (e: any) {
    if (e.message?.includes('not found')) return c.json({ error: e.message }, 404);
    return c.json({ error: e.message }, 400);
  }
});

// ─── Delete ────────────────────────────────────────────────────────

app.delete('/:id', (c) => {
  const id = c.req.param('id');
  try {
    abTestingFramework.removeExperiment(id);
    return c.json({ success: true });
  } catch (e: any) {
    if (e.message?.includes('not found')) return c.json({ error: e.message }, 404);
    return c.json({ error: e.message }, 400);
  }
});

// ─── Cases ─────────────────────────────────────────────────────────

app.get('/:id/cases', (c) => {
  const id = c.req.param('id');
  try {
    return c.json(abTestingFramework.getCases(id));
  } catch (e: any) {
    return c.json({ error: e.message }, 404);
  }
});

app.post('/:id/cases', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const tc = abTestingFramework.addCase(id, body);
    return c.json(tc, 201);
  } catch (e: any) {
    if (e.message?.includes('already exists')) return c.json({ error: e.message }, 409);
    return c.json({ error: e.message }, 404);
  }
});

app.delete('/:id/cases/:caseId', (c) => {
  const id = c.req.param('id');
  const caseId = c.req.param('caseId');
  try {
    abTestingFramework.removeCase(id, caseId);
    return c.json({ success: true });
  } catch (e: any) {
    if (e.message?.includes('not found')) return c.json({ error: e.message }, 404);
    return c.json({ error: e.message }, 400);
  }
});

// ─── Runs ──────────────────────────────────────────────────────────

app.get('/:id/runs', (c) => {
  const id = c.req.param('id');
  const variant = c.req.query('variant');
  try {
    const runs = variant ? abTestingFramework.getRunsByVariant(id, variant) : abTestingFramework.getRuns(id);
    return c.json(runs);
  } catch (e: any) {
    return c.json({ error: e.message }, 404);
  }
});

app.post('/:id/runs', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const run = abTestingFramework.recordRun(id, { ...body, experimentId: id });
    return c.json(run, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 404);
  }
});

// ─── Comparison ────────────────────────────────────────────────────

app.get('/:id/compare', (c) => {
  const id = c.req.param('id');
  const caseId = c.req.query('caseId');
  try {
    return c.json(abTestingFramework.compare(id, caseId || undefined));
  } catch (e: any) {
    return c.json({ error: e.message }, 404);
  }
});

app.post('/:id/declare-winner', (c) => {
  const id = c.req.param('id');
  try {
    return c.json(abTestingFramework.declareWinner(id));
  } catch (e: any) {
    return c.json({ error: e.message }, 404);
  }
});

// ─── Health & Stats ────────────────────────────────────────────────

app.get('/health', (c) => {
  return c.json(abTestingFramework.getHealth());
});

app.get('/stats', (c) => {
  return c.json(abTestingFramework.getStats());
});

// ─── Data ──────────────────────────────────────────────────────────

app.get('/export', (c) => {
  return c.json(abTestingFramework.exportData());
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = abTestingFramework.importData(body);
    return c.json(result);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

export default app;
