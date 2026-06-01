import type { Context, Next } from 'hono';
import { getOrganization } from '../store';

export async function tenantContext(c: Context, next: Next) {
  const headerOrgId = c.req.header('X-Organization-Id');
  const userId = c.get('userId') as string | null;

  let orgId: string | undefined;

  if (headerOrgId) {
    orgId = headerOrgId;
  } else if (userId) {
    const { getTeamMembers } = await import('../store');
    const members = await getTeamMembers(undefined);
    const userMember = members.find(m => m.id === userId);
    if (userMember) orgId = userMember.organizationId;
  }

  if (!orgId) {
    const { getOrganizations } = await import('../store');
    const orgs = await getOrganizations();
    orgId = orgs[0]?.id || 'default-org';
  }

  const org = await getOrganization(orgId);
  if (!org && orgId !== 'default-org') {
    c.status(404);
    return c.json({ error: 'Organization not found' });
  }

  c.set('orgId', orgId);
  await next();
}