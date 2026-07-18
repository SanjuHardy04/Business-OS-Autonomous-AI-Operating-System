import { Hono } from 'hono';
import { serviceRegistry } from '../agents/infra/service-registry';

const app = new Hono();

app.post('/register', async (c) => {
  let body: Record<string, unknown>;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }
  if (typeof body.agentId !== 'string' || !body.agentId) return c.json({ error: 'agentId is required' }, 400);
  if (typeof body.name !== 'string' || !body.name) return c.json({ error: 'name is required' }, 400);
  if (typeof body.url !== 'string' || !body.url) return c.json({ error: 'url is required' }, 400);

  const record = serviceRegistry.register({
    agentId: body.agentId,
    name: body.name,
    url: body.url,
    capabilities: Array.isArray(body.capabilities) ? body.capabilities.map(String) : undefined,
    status: typeof body.status === 'string' ? body.status as any : undefined,
    healthEndpoint: typeof body.healthEndpoint === 'string' ? body.healthEndpoint : undefined,
    department: typeof body.department === 'string' ? body.department : undefined,
    metadata: typeof body.metadata === 'object' && body.metadata !== null ? body.metadata as Record<string, string> : undefined,
  });
  return c.json(record, 201);
});

app.delete('/deregister/:id', (c) => {
  const { id } = c.req.param();
  const removed = serviceRegistry.deregister(id);
  if (!removed) return c.json({ error: 'Service not found' }, 404);
  return c.json({ id, status: 'deregistered' });
});

app.get('/services/:id', (c) => {
  const { id } = c.req.param();
  const record = serviceRegistry.get(id);
  if (!record) return c.json({ error: 'Service not found' }, 404);
  return c.json(record);
});

app.get('/services', (c) => {
  const capability = c.req.query('capability');
  const status = c.req.query('status') as any;
  const department = c.req.query('department');
  const agentId = c.req.query('agentId');
  if (capability || status || department || agentId) {
    return c.json(serviceRegistry.search({ capability, status, department, agentId }));
  }
  return c.json(serviceRegistry.list());
});

app.patch('/services/:id', async (c) => {
  const { id } = c.req.param();
  let body: Record<string, unknown>;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }
  const record = serviceRegistry.update(id, {
    ...(body.name !== undefined && { name: body.name as string }),
    ...(body.capabilities !== undefined && { capabilities: (body.capabilities as string[]).map(String) }),
    ...(body.status !== undefined && { status: body.status as any }),
    ...(body.url !== undefined && { url: body.url as string }),
    ...(body.healthEndpoint !== undefined && { healthEndpoint: body.healthEndpoint as string }),
    ...(body.department !== undefined && { department: body.department as string }),
    ...(body.metadata !== undefined && { metadata: body.metadata as Record<string, string> }),
  });
  if (!record) return c.json({ error: 'Service not found' }, 404);
  return c.json(record);
});

app.post('/heartbeat/:id', (c) => {
  const { id } = c.req.param();
  const record = serviceRegistry.updateHeartbeat(id);
  if (!record) return c.json({ error: 'Service not found' }, 404);
  return c.json({ id, status: 'heartbeat updated', lastHeartbeat: record.lastHeartbeat });
});

app.get('/stats', (c) => {
  return c.json(serviceRegistry.getStats());
});

app.get('/health', (c) => {
  return c.json(serviceRegistry.health());
});

export default app;
