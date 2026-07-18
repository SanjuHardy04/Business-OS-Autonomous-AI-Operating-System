import { Hono } from 'hono';
import { alwaysOnManager, AlwaysOnAgentSpecSchema } from '../agents/advanced/always-on';

const app = new Hono();

// ─── Config ───────────────────────────────────────────────────────

app.get('/config', (c) => {
  return c.json(alwaysOnManager.getConfig());
});

app.put('/config', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const config = alwaysOnManager.updateConfig(body);
  return c.json(config);
});

// ─── Agents ────────────────────────────────────────────────────────

app.get('/agents', (c) => {
  return c.json(alwaysOnManager.getAllAgents());
});

app.get('/agents/:agentId', (c) => {
  const agent = alwaysOnManager.getAgent(c.req.param('agentId'));
  if (!agent) return c.json({ error: 'Agent not found' }, 404);
  return c.json(agent);
});

app.post('/agents', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const parsed = AlwaysOnAgentSpecSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
  const agent = alwaysOnManager.registerAgent(parsed.data);
  return c.json(agent, 201);
});

app.delete('/agents/:agentId', (c) => {
  const removed = alwaysOnManager.removeAgent(c.req.param('agentId'));
  if (!removed) return c.json({ error: 'Agent not found' }, 404);
  return c.json({ success: true });
});

// ─── Lifecycle ─────────────────────────────────────────────────────

app.post('/agents/:agentId/start', (c) => {
  const agent = alwaysOnManager.startAgent(c.req.param('agentId'));
  if (!agent) return c.json({ error: 'Agent not found' }, 404);
  return c.json(agent);
});

app.post('/agents/:agentId/stop', (c) => {
  const agent = alwaysOnManager.stopAgent(c.req.param('agentId'));
  if (!agent) return c.json({ error: 'Agent not found' }, 404);
  return c.json(agent);
});

app.post('/agents/:agentId/heartbeat', (c) => {
  const agent = alwaysOnManager.markHeartbeat(c.req.param('agentId'));
  if (!agent) return c.json({ error: 'Agent not found' }, 404);
  return c.json(agent);
});

// ─── Due Agents ────────────────────────────────────────────────────

app.get('/due', (c) => {
  const agents = alwaysOnManager.getDueAgents();
  return c.json(agents);
});

// ─── Stats & Health ────────────────────────────────────────────────

app.get('/stats', (c) => {
  return c.json(alwaysOnManager.getStats());
});

app.get('/health', (c) => {
  return c.json(alwaysOnManager.getHealth());
});

// ─── Data ──────────────────────────────────────────────────────────

app.get('/export', (c) => {
  return c.json(alwaysOnManager.exportData());
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = alwaysOnManager.importData(body);
    return c.json(result);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

export default app;
