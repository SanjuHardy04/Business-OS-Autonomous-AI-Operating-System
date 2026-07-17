import { Hono } from 'hono';
import { agentBus } from '../agents/advanced/agent-bus';

const app = new Hono();

app.get('/', (c) => {
  const stats = agentBus.getStats();
  return c.json(stats);
});

app.get('/health', (c) => {
  return c.json(agentBus.getHealth());
});

app.get('/config', (c) => {
  return c.json(agentBus.getConfig());
});

app.put('/config', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const config = agentBus.updateConfig(body);
  return c.json(config);
});

// ─── Subscriptions ────────────────────────────────────────────────

app.post('/subscribe', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const sub = agentBus.subscribe(body);
    return c.json(sub, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.post('/unsubscribe', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body?.subscriptionId) return c.json({ error: 'subscriptionId required' }, 400);
  const ok = agentBus.unsubscribe(body.subscriptionId);
  if (!ok) return c.json({ error: 'Subscription not found' }, 404);
  return c.json({ success: true });
});

app.get('/subscriptions', (c) => {
  const topic = c.req.query('topic');
  const agentId = c.req.query('agentId');
  const subs = agentBus.getSubscriptions(
    topic || agentId ? { topic: topic ?? undefined, agentId: agentId ?? undefined } : undefined,
  );
  return c.json(subs);
});

app.get('/subscriptions/:id', (c) => {
  const exists = agentBus.hasSubscription(c.req.param('id'));
  return c.json({ exists });
});

// ─── Posts ────────────────────────────────────────────────────────

app.post('/publish', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const post = agentBus.publish(body);
    return c.json(post, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.get('/posts', (c) => {
  const topic = c.req.query('topic');
  const agentId = c.req.query('agentId');
  const status = c.req.query('status') as any;
  const posts = agentBus.getPosts(
    topic || agentId || status
      ? { topic: topic ?? undefined, agentId: agentId ?? undefined, status: status ?? undefined }
      : undefined,
  );
  return c.json(posts);
});

app.get('/posts/:id', (c) => {
  const exists = agentBus.hasPost(c.req.param('id'));
  return c.json({ exists });
});

app.delete('/posts/:id', (c) => {
  const ok = agentBus.deletePost(c.req.param('id'));
  if (!ok) return c.json({ error: 'Post not found' }, 404);
  return c.json({ success: true });
});

// ─── Matching ─────────────────────────────────────────────────────

app.get('/match/:topic/:agentId', (c) => {
  const matches = agentBus.matchPosts(c.req.param('topic'), c.req.param('agentId'));
  return c.json(matches);
});

// ─── Responses ────────────────────────────────────────────────────

app.post('/respond', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const resp = agentBus.respond(body);
    return c.json(resp, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.get('/responses', (c) => {
  const postId = c.req.query('postId');
  const agentId = c.req.query('agentId');
  const responses = agentBus.getResponses(
    postId || agentId ? { postId: postId ?? undefined, agentId: agentId ?? undefined } : undefined,
  );
  return c.json(responses);
});

app.delete('/responses/:id', (c) => {
  const ok = agentBus.deleteResponse(c.req.param('id'));
  if (!ok) return c.json({ error: 'Response not found' }, 404);
  return c.json({ success: true });
});

// ─── Management ───────────────────────────────────────────────────

app.post('/clear', (c) => {
  agentBus.clear();
  return c.json({ success: true });
});

app.post('/clear-topic', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body?.topic) return c.json({ error: 'topic is required' }, 400);
  const count = agentBus.clearTopic(body.topic);
  return c.json({ cleared: count });
});

app.post('/clear-agent', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body?.agentId) return c.json({ error: 'agentId is required' }, 400);
  const result = agentBus.clearByAgent(body.agentId);
  return c.json(result);
});

app.post('/evict-expired', (c) => {
  const count = agentBus.evictExpired();
  return c.json({ evicted: count });
});

// ─── Export / Import ──────────────────────────────────────────────

app.get('/export', (c) => {
  return c.json(agentBus.exportData());
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body?.posts && !body?.subscriptions && !body?.responses) {
    return c.json({ error: 'Import data with posts, subscriptions, or responses required' }, 400);
  }
  const count = agentBus.importData(body);
  return c.json({ imported: count });
});

// ─── Cleanup timer ────────────────────────────────────────────────

app.post('/start-cleanup', (c) => {
  agentBus.startCleanup();
  return c.json({ success: true });
});

app.post('/stop-cleanup', (c) => {
  agentBus.stopCleanup();
  return c.json({ success: true });
});

export default app;
