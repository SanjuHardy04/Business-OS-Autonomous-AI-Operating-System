import { Hono } from 'hono';
import { generativeUiEngine } from '../agents/advanced/generative-ui';
import { UiComponentSchema, type UiComponent } from '../agents/advanced/generative-ui-types';

const app = new Hono();

// ─── SSE Stream ──────────────────────────────────────────────
app.get('/sessions/:id/stream', (c) => {
  const sessionId = c.req.param('id');

  let stream: ReadableStream<Uint8Array>;
  try {
    stream = generativeUiEngine.stream(sessionId);
  } catch {
    return c.json({ error: 'Session not found' }, 404);
  }

  const headers = new Headers({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });

  return c.newResponse(stream, { headers });
});

// ─── Create Session ─────────────────────────────────────────
app.post('/sessions', async (c) => {
  let body: { agentId?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }

  if (!body.agentId || typeof body.agentId !== 'string' || body.agentId.trim() === '') {
    return c.json({ error: 'agentId is required' }, 400);
  }

  try {
    const session = generativeUiEngine.createSession(body.agentId);
    return c.json(session, 201);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }
});

// ─── List Sessions ──────────────────────────────────────────
app.get('/sessions', (c) => {
  const agentId = c.req.query('agentId');
  const sessions = agentId
    ? generativeUiEngine.listSessionsByAgent(agentId)
    : generativeUiEngine.listSessions();
  return c.json(sessions);
});

// ─── Get Session ────────────────────────────────────────────
app.get('/sessions/:id', (c) => {
  const session = generativeUiEngine.getSession(c.req.param('id'));
  if (!session) return c.json({ error: 'Session not found' }, 404);
  return c.json(session);
});

// ─── Render (Push Schema) ────────────────────────────────────
app.put('/sessions/:id', async (c) => {
  const sessionId = c.req.param('id');

  let body: UiComponent;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }

  // Validate schema
  const parsed = UiComponentSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid UI schema', details: parsed.error.issues }, 400);
  }

  try {
    const session = generativeUiEngine.render(sessionId, parsed.data);
    return c.json(session);
  } catch (err: any) {
    return c.json({ error: err.message || 'Render failed' }, err.statusCode || 400);
  }
});

// ─── Destroy Session ────────────────────────────────────────
app.delete('/sessions/:id', (c) => {
  const result = generativeUiEngine.destroySession(c.req.param('id'));
  if (!result) return c.json({ error: 'Session not found' }, 404);
  return c.json({ ok: true });
});

export default app;
