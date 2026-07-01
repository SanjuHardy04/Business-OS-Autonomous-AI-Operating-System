import { Hono } from 'hono';
import {
  getOrganizations, getOrganization, createOrganization, updateOrganization, deleteOrganization,
} from '../store';
import type { Organization } from '../types';

const app = new Hono();

// ─── Organization CRUD ─────────────────────────────────────────────

app.get('/', async (c) => {
  const orgs = await getOrganizations();
  return c.json(orgs);
});

app.post('/', async (c) => {
  const body = await c.req.json<Omit<Organization, 'createdAt' | 'updatedAt'>>().catch(() => null);
  if (!body || !body.name || !body.slug) return c.json({ error: 'name and slug are required' }, 400);
  const org = await createOrganization(body);
  return c.json(org, 201);
});

app.get('/:id', async (c) => {
  const org = await getOrganization(c.req.param('id'));
  if (!org) return c.json({ error: 'Organization not found' }, 404);
  return c.json(org);
});

app.put('/:id', async (c) => {
  const body = await c.req.json<Partial<Organization>>().catch(() => null);
  if (!body) return c.json({ error: 'JSON body required' }, 400);
  const org = await updateOrganization(c.req.param('id'), body);
  if (!org) return c.json({ error: 'Organization not found' }, 404);
  return c.json(org);
});

app.delete('/:id', async (c) => {
  const deleted = await deleteOrganization(c.req.param('id'));
  if (!deleted) return c.json({ error: 'Organization not found' }, 404);
  return c.json({ success: true });
});

export default app;