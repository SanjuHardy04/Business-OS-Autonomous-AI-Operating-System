import { Hono } from 'hono';
import { tenantManager } from '../agents/infra/multi-tenant';

const app = new Hono();

app.post('/', async (c) => {
  let body: Record<string, unknown>;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }
  if (typeof body.name !== 'string' || !body.name) return c.json({ error: 'name is required' }, 400);
  if (typeof body.slug !== 'string' || !body.slug) return c.json({ error: 'slug is required' }, 400);
  try {
    const tenant = tenantManager.createTenant({
      name: body.name,
      slug: body.slug,
      plan: ['free', 'pro', 'enterprise'].includes(body.plan as string) ? (body.plan as any) : undefined,
      config: typeof body.config === 'object' && body.config !== null ? body.config as any : undefined,
    });
    return c.json(tenant, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 409);
  }
});

app.get('/', (c) => {
  if (c.req.query('stats') === 'true') {
    return c.json({ tenants: tenantManager.listTenants(), stats: tenantManager.getStats() });
  }
  return c.json(tenantManager.listTenants());
});

app.get('/:id', (c) => {
  const { id } = c.req.param();
  const tenant = c.req.query('by') === 'slug'
    ? tenantManager.getTenantBySlug(id)
    : tenantManager.getTenant(id);
  if (!tenant) return c.json({ error: 'Tenant not found' }, 404);
  return c.json(tenant);
});

app.put('/:id', async (c) => {
  const { id } = c.req.param();
  let body: Record<string, unknown>;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }
  const updated = tenantManager.updateTenant(id, {
    ...(body.name !== undefined && { name: body.name as string }),
    ...(body.plan !== undefined && { plan: body.plan as any }),
    ...(body.status !== undefined && { status: body.status as any }),
    ...(body.config !== undefined && { config: body.config as any }),
  });
  if (!updated) return c.json({ error: 'Tenant not found' }, 404);
  return c.json(updated);
});

app.delete('/:id', (c) => {
  const { id } = c.req.param();
  const removed = tenantManager.deleteTenant(id);
  if (!removed) return c.json({ error: 'Tenant not found' }, 404);
  return c.json({ id, status: 'deleted' });
});

app.get('/:id/members', (c) => {
  const { id } = c.req.param();
  const tenant = tenantManager.getTenant(id);
  if (!tenant) return c.json({ error: 'Tenant not found' }, 404);
  if (c.req.query('agentIds') === 'true') {
    return c.json({ tenantId: id, agentIds: tenantManager.getAgentIds(id) });
  }
  return c.json({ tenantId: id, members: tenantManager.getMembers(id) });
});

app.post('/:id/members', async (c) => {
  const { id } = c.req.param();
  let body: Record<string, unknown>;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }
  if (typeof body.agentId !== 'string' || !body.agentId) return c.json({ error: 'agentId is required' }, 400);
  try {
    const member = tenantManager.addMember(id, body.agentId, ['admin', 'member'].includes(body.role as string) ? (body.role as any) : undefined);
    if (!member) return c.json({ error: 'Tenant not found' }, 404);
    return c.json(member, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 409);
  }
});

app.delete('/:id/members/:agentId', (c) => {
  const { id, agentId } = c.req.param();
  const tenant = tenantManager.getTenant(id);
  if (!tenant) return c.json({ error: 'Tenant not found' }, 404);
  const removed = tenantManager.removeMember(id, agentId);
  if (!removed) return c.json({ error: 'Member not found' }, 404);
  return c.json({ tenantId: id, agentId, status: 'removed' });
});

export default app;
