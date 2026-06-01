import { Hono } from 'hono';
import {
  getOrganizations, getOrganization, createOrganization, updateOrganization, deleteOrganization,
  getTeamMembers, getTeamMember, addTeamMember, updateTeamMember, removeTeamMember,
  getSubscription, updateSubscription,
} from '../store';
import type { Organization, TeamMember } from '../types';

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

// ─── Team Members ─────────────────────────────────────────────────

app.get('/:orgId/members', async (c) => {
  const members = await getTeamMembers(c.req.param('orgId'));
  return c.json(members);
});

app.get('/:orgId/members/:memberId', async (c) => {
  const member = await getTeamMember(c.req.param('orgId'), c.req.param('memberId'));
  if (!member) return c.json({ error: 'Member not found' }, 404);
  return c.json(member);
});

app.post('/:orgId/members', async (c) => {
  const orgId = c.req.param('orgId');
  const body = await c.req.json<Omit<TeamMember, 'id' | 'organizationId' | 'joinedAt'>>().catch(() => null);
  if (!body || !body.email) return c.json({ error: 'email is required' }, 400);
  const member = await addTeamMember(orgId, body);
  return c.json(member, 201);
});

app.put('/:orgId/members/:memberId', async (c) => {
  const body = await c.req.json<Partial<TeamMember>>().catch(() => null);
  if (!body) return c.json({ error: 'JSON body required' }, 400);
  const member = await updateTeamMember(c.req.param('orgId'), c.req.param('memberId'), body);
  if (!member) return c.json({ error: 'Member not found' }, 404);
  return c.json(member);
});

app.delete('/:orgId/members/:memberId', async (c) => {
  const deleted = await removeTeamMember(c.req.param('orgId'), c.req.param('memberId'));
  if (!deleted) return c.json({ error: 'Member not found' }, 404);
  return c.json({ success: true });
});

// ─── Subscription ──────────────────────────────────────────────────

app.get('/:orgId/subscription', async (c) => {
  const sub = await getSubscription(c.req.param('orgId'));
  if (!sub) return c.json({ plan: 'free', status: 'inactive' });
  return c.json(sub);
});

app.post('/:orgId/subscription/stripe-checkout', async (c) => {
  const orgId = c.req.param('orgId');
  const body = await c.req.json<{ plan: string }>().catch(() => null);
  if (!body || !body.plan) return c.json({ error: 'plan is required' }, 400);

  // Stripe checkout session — stub for now
  return c.json({
    url: `/api/organizations/${orgId}/subscription/stripe-checkout`,
    message: 'Stripe integration not configured. Pass STRIPE_SECRET_KEY to enable.',
    checkoutUrl: null,
  });
});

export default app;