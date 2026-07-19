import { Hono } from 'hono';
import { councilEngine, CouncilQuerySchema } from '../agents/advanced/llm-council';

const app = new Hono();

// ── Sessions ────────────────────────────────────────────────────

app.get('/', (c) => {
  return c.json(councilEngine.listSessions());
});

app.post('/', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const result = CouncilQuerySchema.safeParse({ members: body.members ?? [], prompt: body.prompt, ...body });
  if (!result.success) return c.json({ error: 'Invalid query', details: result.error.flatten() }, 400);
  const session = councilEngine.createSession(result.data);
  return c.json(session, 201);
});

// ── Non-parameter routes must come before /:id ──────────────────

app.get('/leaderboard', (c) => {
  return c.json(councilEngine.leaderboard());
});

app.post('/analyze', async (c) => {
  const body = await c.req.json().catch(() => null);
  const ids: string[] = Array.isArray(body?.sessionIds) ? body.sessionIds : [];
  return c.json(councilEngine.analyze(ids.length > 0 ? ids : undefined));
});

app.get('/stats', (c) => {
  return c.json(councilEngine.getStats());
});

app.get('/health', (c) => {
  return c.json(councilEngine.getHealth());
});

app.post('/export', (c) => {
  return c.json(councilEngine.exportState());
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!Array.isArray(body?.sessions)) return c.json({ error: 'sessions array required' }, 400);
  const count = councilEngine.importState(body.sessions);
  return c.json({ imported: count }, 201);
});

// ── Parameterized routes ────────────────────────────────────────

app.get('/:id', (c) => {
  const id = c.req.param('id');
  const session = councilEngine.getSession(id);
  if (!session) return c.json({ error: 'Session not found' }, 404);
  return c.json(session);
});

app.delete('/:id', (c) => {
  const id = c.req.param('id');
  if (!councilEngine.deleteSession(id)) return c.json({ error: 'Session not found' }, 404);
  return c.json({ ok: true });
});

app.post('/:id/run', async (c) => {
  const id = c.req.param('id');
  const session = councilEngine.getSession(id);
  if (!session) return c.json({ error: 'Session not found' }, 404);
  if (session.status !== 'created') return c.json({ error: `Session already ${session.status}` }, 409);
  const result = await councilEngine.runSession(id);
  return c.json(result);
});

app.get('/:id/result', (c) => {
  const id = c.req.param('id');
  const session = councilEngine.getSession(id);
  if (!session) return c.json({ error: 'Session not found' }, 404);
  if (!session.verdict) return c.json({ error: 'Session not completed', status: session.status }, 409);
  return c.json(session.verdict);
});

export default app;
