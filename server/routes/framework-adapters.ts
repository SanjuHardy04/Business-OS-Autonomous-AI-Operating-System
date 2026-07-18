import { Hono } from 'hono';
import { adapterRegistry } from '../agents/advanced/framework-adapters';
import { AdapterFrameworkSchema } from '../agents/advanced/framework-adapters';
import { registerBuiltinAdapters } from '../agents/advanced/framework-adapters/register-builtins';

const app = new Hono();

registerBuiltinAdapters();

app.get('/', (c) => {
  return c.json(adapterRegistry.getStats());
});

app.get('/adapters', (c) => {
  return c.json({
    frameworks: adapterRegistry.getRegisteredFrameworks(),
    infos: adapterRegistry.getAllAdapterInfo(),
  });
});

app.get('/adapters/:framework', (c) => {
  const fw = c.req.param('framework') as any;
  const parsed = AdapterFrameworkSchema.safeParse(fw);
  if (!parsed.success) return c.json({ error: `Invalid framework "${fw}"` }, 400);
  const info = adapterRegistry.getAdapterInfo(parsed.data);
  if (!info) return c.json({ error: `Adapter "${fw}" not registered` }, 404);
  return c.json(info);
});

app.get('/adapters/:framework/health', (c) => {
  const fw = c.req.param('framework') as any;
  const parsed = AdapterFrameworkSchema.safeParse(fw);
  if (!parsed.success) return c.json({ error: `Invalid framework "${fw}"` }, 400);
  const health = adapterRegistry.getAdapterHealth(parsed.data);
  if (!health) return c.json({ error: `Adapter "${fw}" not registered` }, 404);
  return c.json(health);
});

app.get('/health', (c) => {
  return c.json(adapterRegistry.getAllAdapterHealth());
});

app.post('/run/:framework', async (c) => {
  const fw = c.req.param('framework') as any;
  const parsed = AdapterFrameworkSchema.safeParse(fw);
  if (!parsed.success) return c.json({ error: `Invalid framework "${fw}"` }, 400);
  const body = await c.req.json().catch(() => null);
  if (!body?.input) return c.json({ error: '"input" required in request body' }, 400);
  const adapter = adapterRegistry.getAdapter(parsed.data);
  if (!adapter) return c.json({ error: `Adapter "${fw}" not registered` }, 404);
  try {
    const result = await adapter.run({ id: crypto.randomUUID(), input: body.input, config: body.config });
    return c.json(result, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.get('/agents', (c) => {
  return c.json(adapterRegistry.listAgents().map(a => ({ id: a.id, framework: a.framework, name: a.name })));
});

app.post('/agents', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body?.framework) return c.json({ error: '"framework" required in request body' }, 400);
  const parsed = AdapterFrameworkSchema.safeParse(body.framework);
  if (!parsed.success) return c.json({ error: `Invalid framework "${body.framework}"` }, 400);
  try {
    const agent = adapterRegistry.createAgent(parsed.data, body.name);
    return c.json({ id: agent.id, framework: agent.framework, name: agent.name }, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.post('/agents/:id/run', async (c) => {
  const agent = adapterRegistry.getAgent(c.req.param('id'));
  if (!agent) return c.json({ error: 'Agent not found' }, 404);
  const body = await c.req.json().catch(() => null);
  if (!body?.input) return c.json({ error: '"input" required in request body' }, 400);
  try {
    const result = await agent.run(body.input, body.config);
    return c.json(result, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.delete('/agents/:id', (c) => {
  const ok = adapterRegistry.removeAgent(c.req.param('id'));
  if (!ok) return c.json({ error: 'Agent not found' }, 404);
  return c.json({ success: true });
});

export default app;
