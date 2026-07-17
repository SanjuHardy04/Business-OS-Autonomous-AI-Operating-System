import { Hono } from 'hono';
import { sessionManager } from '../agents';

const app = new Hono();

app.get('/', async (c) => {
  const agentId = c.req.query('agentId');
  const status = c.req.query('status');
  const sessions = sessionManager.listSessions(agentId ?? undefined, status ?? undefined);
  return c.json(sessions);
});

app.get('/:id', async (c) => {
  const session = sessionManager.getSession(c.req.param('id'));
  if (!session) return c.json({ error: 'Session not found' }, 404);
  return c.json(session);
});

app.post('/', async (c) => {
  const body = await c.req.json<{ agentId: string; metadata?: Record<string, unknown> }>().catch(() => null);
  if (!body || !body.agentId) return c.json({ error: 'agentId is required' }, 400);
  const session = sessionManager.createSession(body.agentId, body.metadata);
  return c.json(session, 201);
});

app.get('/:id/messages', async (c) => {
  const session = sessionManager.getSession(c.req.param('id'));
  if (!session) return c.json({ error: 'Session not found' }, 404);
  const limit = c.req.query('limit') ? parseInt(c.req.query('limit')!, 10) : undefined;
  const messages = sessionManager.getConversationHistory(session.id, limit);
  return c.json(messages);
});

app.post('/:id/messages', async (c) => {
  const session = sessionManager.getSession(c.req.param('id'));
  if (!session) return c.json({ error: 'Session not found' }, 404);
  const body = await c.req.json<{ role: string; content: string; tokenCount?: number }>().catch(() => null);
  if (!body || !body.role || body.content === undefined) return c.json({ error: 'role and content are required' }, 400);
  if (!['user', 'assistant', 'system', 'tool'].includes(body.role)) {
    return c.json({ error: 'role must be one of: user, assistant, system, tool' }, 400);
  }
  const msg = sessionManager.appendMessage(session.id, { role: body.role as any, content: body.content, tokenCount: body.tokenCount });
  return c.json(msg, 201);
});

app.post('/:id/close', async (c) => {
  const session = sessionManager.getSession(c.req.param('id'));
  if (!session) return c.json({ error: 'Session not found' }, 404);
  const body = await c.req.json<{ status?: string }>().catch(() => ({} as { status?: string }));
  const finalStatus = body.status === 'errored' ? 'errored' : 'completed';
  const closed = sessionManager.closeSession(session.id, finalStatus);
  return c.json(closed);
});

app.get('/:id/state', async (c) => {
  const session = sessionManager.getSession(c.req.param('id'));
  if (!session) return c.json({ error: 'Session not found' }, 404);
  const state = sessionManager.getState(session.id);
  return c.json(state ?? {});
});

app.put('/:id/state', async (c) => {
  const session = sessionManager.getSession(c.req.param('id'));
  if (!session) return c.json({ error: 'Session not found' }, 404);
  const state = await c.req.json<Record<string, unknown>>().catch(() => null);
  if (!state) return c.json({ error: 'state object is required' }, 400);
  sessionManager.saveState(session.id, state);
  return c.json({ saved: true });
});

app.get('/:id/metadata', async (c) => {
  const session = sessionManager.getSession(c.req.param('id'));
  if (!session) return c.json({ error: 'Session not found' }, 404);
  return c.json(session.metadata);
});

app.patch('/:id/metadata', async (c) => {
  const session = sessionManager.getSession(c.req.param('id'));
  if (!session) return c.json({ error: 'Session not found' }, 404);
  const updates = await c.req.json<Record<string, unknown>>().catch(() => null);
  if (!updates) return c.json({ error: 'metadata object is required' }, 400);
  sessionManager.updateMetadata(session.id, updates);
  return c.json({ updated: true });
});

app.get('/active/:agentId', async (c) => {
  const session = sessionManager.getActiveSession(c.req.param('agentId'));
  if (!session) return c.json({ error: 'No active session found' }, 404);
  return c.json(session);
});

app.get('/search', async (c) => {
  const q = c.req.query('q');
  if (!q) return c.json({ error: 'query parameter q is required' }, 400);
  const results = sessionManager.searchSessions(q);
  return c.json(results);
});

app.delete('/:id', async (c) => {
  const deleted = sessionManager.deleteSession(c.req.param('id'));
  if (!deleted) return c.json({ error: 'Session not found' }, 404);
  return c.json({ deleted: true });
});

export { app as agentSessionRoutes };
export default app;
