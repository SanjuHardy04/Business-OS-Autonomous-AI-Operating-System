import { Hono } from 'hono';
import {
  agentMesh,
  RegisterNodeInputSchema,
  DelegateTaskInputSchema,
} from '../agents/advanced/distributed-mesh';

const app = new Hono();

// ─── Config ───────────────────────────────────────────────────────

app.get('/config', (c) => {
  return c.json(agentMesh.getConfig());
});

app.put('/config', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const config = agentMesh.updateConfig(body);
  return c.json(config);
});

// ─── Nodes ────────────────────────────────────────────────────────

app.get('/nodes', (c) => {
  const status = c.req.query('status') as any;
  return c.json(agentMesh.listNodes(status));
});

app.get('/nodes/:id', (c) => {
  const node = agentMesh.getNode(c.req.param('id'));
  if (!node) return c.json({ error: 'Node not found' }, 404);
  return c.json(node);
});

app.post('/nodes', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const parsed = RegisterNodeInputSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
  try {
    const node = agentMesh.registerNode(parsed.data);
    return c.json(node, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 409);
  }
});

app.delete('/nodes/:id', (c) => {
  const removed = agentMesh.unregisterNode(c.req.param('id'));
  if (!removed) return c.json({ error: 'Node not found' }, 404);
  return c.json({ success: true });
});

app.post('/nodes/:id/heartbeat', (c) => {
  const ok = agentMesh.updateHeartbeat(c.req.param('id'));
  if (!ok) return c.json({ error: 'Node not found' }, 404);
  return c.json({ success: true });
});

// ─── Tasks ────────────────────────────────────────────────────────

app.get('/tasks', (c) => {
  const status = c.req.query('status') as any;
  return c.json(agentMesh.listTasks(status));
});

app.get('/tasks/:id', (c) => {
  const task = agentMesh.getTask(c.req.param('id'));
  if (!task) return c.json({ error: 'Task not found' }, 404);
  return c.json(task);
});

app.post('/tasks', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const parsed = DelegateTaskInputSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
  try {
    const task = agentMesh.delegateTask(parsed.data);
    return c.json(task, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.put('/tasks/:id/complete', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const task = agentMesh.completeTask(c.req.param('id'), body.result);
  if (!task) return c.json({ error: 'Task not found' }, 404);
  return c.json(task);
});

app.put('/tasks/:id/fail', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const task = agentMesh.failTask(c.req.param('id'), body.error || 'Unknown error');
  if (!task) return c.json({ error: 'Task not found' }, 404);
  return c.json(task);
});

// ─── Health & Stats ───────────────────────────────────────────────

app.get('/health', (c) => {
  return c.json(agentMesh.getHealth());
});

app.get('/stats', (c) => {
  return c.json(agentMesh.getStats());
});

// ─── Data ─────────────────────────────────────────────────────────

app.get('/export', (c) => {
  return c.json(agentMesh.exportData());
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = agentMesh.importData(body);
    return c.json(result);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

export default app;
