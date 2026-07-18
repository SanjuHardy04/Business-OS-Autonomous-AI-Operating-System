import { Hono } from 'hono';
import { quotaEngine } from '../agents/infra/quotas';

const app = new Hono();

app.get('/', (c) => {
  return c.json(quotaEngine.getTiers());
});

app.post('/check', async (c) => {
  let body: { agentId?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }
  if (!body.agentId) return c.json({ error: 'agentId is required' }, 400);
  const result = quotaEngine.checkQuota(body.agentId);
  return c.json(result);
});

app.post('/consume', async (c) => {
  let body: { agentId?: string; tokens?: number; requests?: number };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }
  if (!body.agentId) return c.json({ error: 'agentId is required' }, 400);
  const result = quotaEngine.consumeQuota(body.agentId, body.tokens ?? 0, body.requests ?? 1);
  return c.json(result);
});

app.get('/usage/:agentId', (c) => {
  const usage = quotaEngine.getUsage(c.req.param('agentId'));
  return c.json(usage);
});

app.post('/reset/:agentId', (c) => {
  quotaEngine.resetQuota(c.req.param('agentId'));
  return c.json({ status: 'reset' });
});

app.get('/tiers', (c) => {
  return c.json(quotaEngine.getTiers());
});

app.post('/tiers', async (c) => {
  let body: { name?: string; limits?: Record<string, number> };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }
  if (!body.name) return c.json({ error: 'name is required' }, 400);
  const tier = quotaEngine.updateTier(body.name, body.limits ?? {});
  return c.json(tier, 201);
});

app.delete('/tiers/:name', (c) => {
  const removed = quotaEngine.removeTier(c.req.param('name'));
  if (!removed) return c.json({ error: 'Cannot remove built-in tier or tier not found' }, 400);
  return c.json({ status: 'removed' });
});

app.post('/sessions', async (c) => {
  let body: { agentId?: string; sessionId?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }
  if (!body.agentId || !body.sessionId) return c.json({ error: 'agentId and sessionId are required' }, 400);
  const ok = quotaEngine.registerSession(body.agentId, body.sessionId);
  if (!ok) return c.json({ error: 'Session limit reached or invalid' }, 409);
  return c.json({ status: 'registered' }, 201);
});

app.delete('/sessions', async (c) => {
  let body: { agentId?: string; sessionId?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }
  if (!body.agentId || !body.sessionId) return c.json({ error: 'agentId and sessionId are required' }, 400);
  quotaEngine.unregisterSession(body.agentId, body.sessionId);
  return c.json({ status: 'unregistered' });
});

app.get('/stats', (c) => {
  return c.json(quotaEngine.getStats());
});

app.get('/health', (c) => {
  return c.json(quotaEngine.health());
});

app.post('/export', (c) => {
  return c.json(quotaEngine.exportData());
});

app.post('/import', async (c) => {
  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }
  if (body?.tiers !== undefined && body.tiers.length === 0) {
    return c.json({ error: 'Cannot import empty tiers — system would be degraded' }, 400);
  }
  const count = quotaEngine.importData(body ?? {});
  return c.json({ imported: count });
});

app.get('/sessions/:agentId', (c) => {
  return c.json({ count: quotaEngine.getActiveSessionCount(c.req.param('agentId')) });
});

export default app;
