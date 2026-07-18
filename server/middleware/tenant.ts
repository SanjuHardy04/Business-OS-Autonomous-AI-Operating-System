import { Context, Next } from 'hono';
import { tenantManager } from '../agents/infra/multi-tenant';

export interface TenantContext {
  tenantId?: string;
  tenantSlug?: string;
  tenantPlan?: string;
}

declare module 'hono' {
  interface ContextVariableMap {
    tenant: TenantContext;
  }
}

export async function tenantMiddleware(c: Context, next: Next) {
  const tenantId = c.req.header('X-Tenant-Id');
  const tenantSlug = c.req.header('X-Tenant-Slug');

  if (!tenantId && !tenantSlug) {
    c.set('tenant', {});
    return next();
  }

  if (tenantId) {
    const tenant = tenantManager.getTenant(tenantId);
    if (!tenant) {
      return c.json({ error: `Tenant '${tenantId}' not found` }, 404);
    }
    c.set('tenant', { tenantId: tenant.id, tenantSlug: tenant.slug, tenantPlan: tenant.plan });
    return next();
  }

  if (tenantSlug) {
    const tenant = tenantManager.getTenantBySlug(tenantSlug);
    if (!tenant) {
      return c.json({ error: `Tenant '${tenantSlug}' not found` }, 404);
    }
    c.set('tenant', { tenantId: tenant.id, tenantSlug: tenant.slug, tenantPlan: tenant.plan });
    return next();
  }

  c.set('tenant', {});
  return next();
}
