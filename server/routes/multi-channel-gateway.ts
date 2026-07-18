import { Hono } from 'hono';
import { multiChannelGateway } from '../agents/gateway/channel-engine';

const app = new Hono();

app.get('/', (c) => {
  const stats = multiChannelGateway.getStats();
  return c.json(stats);
});

app.get('/health', (c) => {
  return c.json(multiChannelGateway.getHealth());
});

app.get('/config', (c) => {
  return c.json(multiChannelGateway.getConfig());
});

app.put('/config', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const config = multiChannelGateway.updateConfig(body);
  return c.json(config);
});

// ─── Adapters ──────────────────────────────────────────────────────

app.get('/adapters', (c) => {
  return c.json(multiChannelGateway.listAdapters());
});

app.post('/adapters/:id/connect', async (c) => {
  const body = await c.req.json().catch(() => null);
  const channelId = body?.channelId || c.req.query('channelId');
  if (!channelId) return c.json({ error: 'channelId is required' }, 400);
  const result = await multiChannelGateway.connectChannel(channelId, c.req.param('id'));
  if (!result.connected) return c.json(result, 400);
  return c.json(result);
});

// ─── Channels ──────────────────────────────────────────────────────

app.post('/channels', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const channel = multiChannelGateway.createChannel(body);
    return c.json(channel, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.get('/channels', (c) => {
  const platform = c.req.query('platform') as any;
  const enabled = c.req.query('enabled');
  const filter: any = {};
  if (platform) filter.platform = platform;
  if (enabled !== undefined) filter.enabled = enabled === 'true';
  const channels = multiChannelGateway.listChannels(
    Object.keys(filter).length > 0 ? filter : undefined,
  );
  return c.json(channels);
});

app.get('/channels/:id', (c) => {
  const channel = multiChannelGateway.getChannel(c.req.param('id'));
  if (!channel) return c.json({ error: 'Channel not found' }, 404);
  return c.json(channel);
});

app.put('/channels/:id', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const channel = multiChannelGateway.updateChannel(c.req.param('id'), body);
    return c.json(channel);
  } catch (e: any) {
    return c.json({ error: e.message }, 404);
  }
});

app.delete('/channels/:id', (c) => {
  const ok = multiChannelGateway.deleteChannel(c.req.param('id'));
  if (!ok) return c.json({ error: 'Channel not found' }, 404);
  return c.json({ success: true });
});

// ─── Connections ───────────────────────────────────────────────────

app.post('/channels/:id/connect', async (c) => {
  const body = await c.req.json().catch(() => null);
  const adapterId = body?.adapterId || c.req.query('adapterId') || undefined;
  const result = await multiChannelGateway.connectChannel(c.req.param('id'), adapterId);
  if (!result.connected) return c.json(result, 400);
  return c.json(result);
});

app.post('/channels/:id/disconnect', async (c) => {
  const ok = await multiChannelGateway.disconnectChannel(c.req.param('id'));
  if (!ok) return c.json({ error: 'Channel not connected or not found' }, 404);
  return c.json({ success: true });
});

app.get('/channels/:id/status', (c) => {
  const status = multiChannelGateway.getChannelStatus(c.req.param('id'));
  if (!status) return c.json({ error: 'Channel not connected' }, 404);
  return c.json(status);
});

// ─── Messages ──────────────────────────────────────────────────────

app.post('/messages', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const msg = await multiChannelGateway.sendMessage(body);
    return c.json(msg, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.post('/messages/ingest', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body?.channelId || !body?.content) {
    return c.json({ error: 'channelId and content are required' }, 400);
  }
  try {
    const msg = multiChannelGateway.ingestMessage(body.channelId, body.content, body.metadata);
    return c.json(msg, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 404);
  }
});

app.get('/channels/:channelId/messages', (c) => {
  const since = c.req.query('since');
  const limit = c.req.query('limit') ? parseInt(c.req.query('limit')!) : undefined;
  const direction = c.req.query('direction') as any;
  try {
    const msgs = multiChannelGateway.getMessages(c.req.param('channelId'), {
      since: since ?? undefined,
      limit,
      direction: direction ?? undefined,
    });
    return c.json(msgs);
  } catch (e: any) {
    return c.json({ error: e.message }, 404);
  }
});

app.get('/messages/:id', (c) => {
  const msg = multiChannelGateway.getMessage(c.req.param('id'));
  if (!msg) return c.json({ error: 'Message not found' }, 404);
  return c.json(msg);
});

// ─── Management ────────────────────────────────────────────────────

app.post('/clear', (c) => {
  multiChannelGateway.clear();
  return c.json({ success: true });
});

app.post('/evict-expired', (c) => {
  const count = multiChannelGateway.evictExpired();
  return c.json({ evicted: count });
});

app.post('/start', (c) => {
  multiChannelGateway.start();
  return c.json({ success: true });
});

app.post('/stop', (c) => {
  multiChannelGateway.stop();
  return c.json({ success: true });
});

// ─── Export / Import ──────────────────────────────────────────────

app.get('/export', (c) => {
  return c.json(multiChannelGateway.exportData());
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body?.channels && !body?.messages) {
    return c.json({ error: 'Import data with channels or messages required' }, 400);
  }
  const count = multiChannelGateway.importData(body);
  return c.json({ imported: count });
});

export default app;
