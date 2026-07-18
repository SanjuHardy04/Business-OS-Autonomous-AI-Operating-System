import { Hono } from 'hono';
import { akariDm } from '../agents/advanced/akari-dm';

const app = new Hono();

app.get('/', (c) => {
  const stats = akariDm.getStats();
  return c.json(stats);
});

app.get('/health', (c) => {
  return c.json(akariDm.getHealth());
});

app.get('/config', (c) => {
  return c.json(akariDm.getConfig());
});

app.put('/config', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const config = akariDm.updateConfig(body);
  return c.json(config);
});

// ─── Channels ──────────────────────────────────────────────────────

app.post('/channels', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = akariDm.createChannel(body);
    return c.json(result, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.get('/channels', (c) => {
  const agentId = c.req.query('agentId');
  const status = c.req.query('status') as any;
  const channels = akariDm.listChannels(
    agentId || status
      ? { agentId: agentId ?? undefined, status: status ?? undefined }
      : undefined,
  );
  return c.json(channels);
});

app.get('/channels/:id', (c) => {
  const channel = akariDm.getChannel(c.req.param('id'));
  if (!channel) return c.json({ error: 'Channel not found' }, 404);
  return c.json(channel);
});

app.post('/channels/:id/establish', (c) => {
  try {
    const channel = akariDm.establishChannel(c.req.param('id'));
    return c.json(channel);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.post('/channels/:id/close', async (c) => {
  const body = await c.req.json().catch(() => null);
  const agentId = body?.agentId;
  const ok = akariDm.closeChannel(c.req.param('id'), agentId);
  if (!ok) return c.json({ error: 'Channel not found or already closed' }, 404);
  return c.json({ success: true });
});

app.delete('/channels/:id', (c) => {
  const ok = akariDm.deleteChannel(c.req.param('id'));
  if (!ok) return c.json({ error: 'Channel not found' }, 404);
  return c.json({ success: true });
});

// ─── Agent Channels ────────────────────────────────────────────────

app.get('/agent-channels/:agentId', (c) => {
  const channels = akariDm.getAgentChannels(c.req.param('agentId'));
  return c.json(channels);
});

// ─── Keys ──────────────────────────────────────────────────────────

app.get('/keys/:channelId/active', (c) => {
  const key = akariDm.getActiveKey(c.req.param('channelId'));
  if (!key) return c.json({ error: 'No active key found' }, 404);
  return c.json(key);
});

app.post('/keys/:channelId/rotate', (c) => {
  const key = akariDm.rotateKey(c.req.param('channelId'));
  if (!key) return c.json({ error: 'Channel not found or not active' }, 404);
  return c.json(key);
});

app.post('/keys/rotate-all', (c) => {
  const count = akariDm.rotateAllKeys();
  return c.json({ rotated: count });
});

// ─── Messages ──────────────────────────────────────────────────────

app.post('/messages', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const msg = akariDm.sendMessage(body);
    return c.json(msg, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.get('/channels/:channelId/messages', (c) => {
  const since = c.req.query('since');
  const limit = c.req.query('limit') ? parseInt(c.req.query('limit')!) : undefined;
  try {
    const msgs = akariDm.getMessages(c.req.param('channelId'), { since: since ?? undefined, limit });
    return c.json(msgs);
  } catch (e: any) {
    return c.json({ error: e.message }, 404);
  }
});

app.get('/messages/:id', (c) => {
  const msg = akariDm.getMessage(c.req.param('id'));
  if (!msg) return c.json({ error: 'Message not found' }, 404);
  return c.json(msg);
});

app.post('/messages/:id/deliver', (c) => {
  const ok = akariDm.markDelivered(c.req.param('id'));
  if (!ok) return c.json({ error: 'Message not found or already delivered' }, 404);
  return c.json({ success: true });
});

app.post('/messages/:id/read', (c) => {
  const ok = akariDm.markRead(c.req.param('id'));
  if (!ok) return c.json({ error: 'Message not found or failed' }, 404);
  return c.json({ success: true });
});

app.post('/messages/:id/fail', async (c) => {
  const body = await c.req.json().catch(() => null);
  const reason = body?.reason || 'unknown';
  const ok = akariDm.markFailed(c.req.param('id'), reason);
  if (!ok) return c.json({ error: 'Message not found' }, 404);
  return c.json({ success: true });
});

// ─── Management ────────────────────────────────────────────────────

app.post('/clear', (c) => {
  akariDm.clear();
  return c.json({ success: true });
});

app.post('/clear-agent', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body?.agentId) return c.json({ error: 'agentId is required' }, 400);
  const result = akariDm.clearAgent(body.agentId);
  return c.json(result);
});

app.post('/evict-expired', (c) => {
  const count = akariDm.evictExpired();
  return c.json({ evicted: count });
});

app.post('/start', (c) => {
  akariDm.start();
  return c.json({ success: true });
});

app.post('/stop', (c) => {
  akariDm.stop();
  return c.json({ success: true });
});

// ─── Export / Import ──────────────────────────────────────────────

app.get('/export', (c) => {
  return c.json(akariDm.exportData());
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body?.channels && !body?.messages) {
    return c.json({ error: 'Import data with channels or messages required' }, 400);
  }
  const count = akariDm.importData(body);
  return c.json({ imported: count });
});

export default app;
