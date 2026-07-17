import { Hono } from 'hono';
import { teamTemplateEngine } from '../agents/advanced/team-templates';

const app = new Hono();

// ─── List & Get ────────────────────────────────────────────────────

app.get('/', (c) => {
  return c.json(teamTemplateEngine.getAll());
});

app.get('/:id', (c) => {
  const id = c.req.param('id');
  const template = teamTemplateEngine.get(id);
  if (!template) return c.json({ error: 'Template not found' }, 404);
  return c.json(template);
});

// ─── Register ──────────────────────────────────────────────────────

app.post('/', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const template = teamTemplateEngine.register(body);
    return c.json(template, 201);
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
    const template = teamTemplateEngine.update(id, body);
    return c.json(template);
  } catch (e: any) {
    if (e.message?.includes('not found')) return c.json({ error: e.message }, 404);
    if (e.message?.includes('Cannot update seed')) return c.json({ error: e.message }, 403);
    return c.json({ error: e.message }, 400);
  }
});

// ─── Remove ────────────────────────────────────────────────────────

app.delete('/:id', (c) => {
  const id = c.req.param('id');
  try {
    teamTemplateEngine.remove(id);
    return c.json({ success: true });
  } catch (e: any) {
    if (e.message?.includes('not found')) return c.json({ error: e.message }, 404);
    if (e.message?.includes('Cannot remove seed')) return c.json({ error: e.message }, 403);
    return c.json({ error: e.message }, 400);
  }
});

// ─── Spawn ─────────────────────────────────────────────────────────

app.post('/:id/spawn', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => ({}));
  try {
    const result = teamTemplateEngine.spawn({ templateId: id, ...body });
    return c.json(result, 201);
  } catch (e: any) {
    if (e.message?.includes('not found')) return c.json({ error: e.message }, 404);
    return c.json({ error: e.message }, 400);
  }
});

// ─── Health & Stats ────────────────────────────────────────────────

app.get('/health', (c) => {
  return c.json(teamTemplateEngine.getHealth());
});

app.get('/stats', (c) => {
  return c.json(teamTemplateEngine.getStats());
});

// ─── Data ──────────────────────────────────────────────────────────

app.get('/export', (c) => {
  return c.json(teamTemplateEngine.exportData());
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = teamTemplateEngine.importData(body);
    return c.json(result);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

export default app;
