import { describe, test, expect, beforeEach } from 'bun:test';
import { TenantManager, tenantManager } from '../multi-tenant';

describe('TenantManager', () => {
  let manager: TenantManager;

  beforeEach(() => {
    manager = new TenantManager();
  });

  const sampleTenant = () => ({
    name: 'Acme Corp',
    slug: 'acme-corp',
    plan: 'pro' as const,
  });

  test('createTenant creates a tenant with generated id', () => {
    const tenant = manager.createTenant(sampleTenant());
    expect(tenant.id).toBeDefined();
    expect(tenant.id.startsWith('tenant_')).toBe(true);
    expect(tenant.name).toBe('Acme Corp');
    expect(tenant.slug).toBe('acme-corp');
    expect(tenant.plan).toBe('pro');
    expect(tenant.status).toBe('active');
    expect(tenant.config.maxAgents).toBe(10);
    expect(tenant.createdAt).toBeDefined();
    expect(tenant.updatedAt).toBeDefined();
  });

  test('createTenant applies defaults for plan and config', () => {
    const tenant = manager.createTenant({ name: 'Free Corp', slug: 'free-corp' });
    expect(tenant.plan).toBe('free');
    expect(tenant.config.rateLimitPerSecond).toBe(10);
  });

  test('createTenant accepts custom config overrides', () => {
    const tenant = manager.createTenant({
      name: 'Enterprise',
      slug: 'enterprise',
      plan: 'enterprise',
      config: { maxAgents: 100, rateLimitPerSecond: 50 },
    });
    expect(tenant.plan).toBe('enterprise');
    expect(tenant.config.maxAgents).toBe(100);
    expect(tenant.config.rateLimitPerSecond).toBe(50);
    expect(tenant.config.maxQueuedTasks).toBe(100);
  });

  test('createTenant rejects duplicate slug', () => {
    manager.createTenant(sampleTenant());
    expect(() => manager.createTenant(sampleTenant())).toThrow(
      "Tenant with slug 'acme-corp' already exists",
    );
  });

  test('getTenant returns undefined for unknown id', () => {
    expect(manager.getTenant('nonexistent')).toBeUndefined();
  });

  test('getTenant returns the tenant after creation', () => {
    const t = manager.createTenant(sampleTenant());
    const found = manager.getTenant(t.id);
    expect(found).toBeDefined();
    expect(found!.id).toBe(t.id);
  });

  test('getTenantBySlug returns tenant by slug', () => {
    const t = manager.createTenant(sampleTenant());
    const found = manager.getTenantBySlug('acme-corp');
    expect(found).toBeDefined();
    expect(found!.id).toBe(t.id);
  });

  test('getTenantBySlug returns undefined for unknown slug', () => {
    expect(manager.getTenantBySlug('unknown')).toBeUndefined();
  });

  test('updateTenant modifies specified fields', async () => {
    const t = manager.createTenant(sampleTenant());
    await new Promise((r) => setTimeout(r, 5));
    const updated = manager.updateTenant(t.id, { name: 'Acme Updated', plan: 'enterprise' });
    expect(updated).toBeDefined();
    expect(updated!.name).toBe('Acme Updated');
    expect(updated!.plan).toBe('enterprise');
    expect(updated!.slug).toBe('acme-corp');
    expect(updated!.updatedAt).not.toBe(t.updatedAt);
  });

  test('updateTenant merges config partials', () => {
    const t = manager.createTenant(sampleTenant());
    const updated = manager.updateTenant(t.id, { config: { maxAgents: 50 } });
    expect(updated!.config.maxAgents).toBe(50);
    expect(updated!.config.rateLimitPerSecond).toBe(10);
  });

  test('updateTenant returns undefined for unknown id', () => {
    expect(manager.updateTenant('nonexistent', { name: 'x' })).toBeUndefined();
  });

  test('deleteTenant removes tenant and its members', () => {
    const t = manager.createTenant(sampleTenant());
    manager.addMember(t.id, 'agent-1');
    expect(manager.deleteTenant(t.id)).toBe(true);
    expect(manager.getTenant(t.id)).toBeUndefined();
    expect(manager.getMembers(t.id)).toHaveLength(0);
  });

  test('deleteTenant returns false for unknown id', () => {
    expect(manager.deleteTenant('nonexistent')).toBe(false);
  });

  test('listTenants returns all tenants', () => {
    expect(manager.listTenants()).toHaveLength(0);
    manager.createTenant(sampleTenant());
    manager.createTenant({ name: 'Beta', slug: 'beta' });
    expect(manager.listTenants()).toHaveLength(2);
  });

  test('addMember adds agent to tenant', () => {
    const t = manager.createTenant(sampleTenant());
    const member = manager.addMember(t.id, 'agent-alpha', 'admin');
    expect(member).toBeDefined();
    expect(member!.tenantId).toBe(t.id);
    expect(member!.agentId).toBe('agent-alpha');
    expect(member!.role).toBe('admin');
    expect(member!.addedAt).toBeDefined();
  });

  test('addMember defaults role to member', () => {
    const t = manager.createTenant(sampleTenant());
    const member = manager.addMember(t.id, 'agent-beta');
    expect(member!.role).toBe('member');
  });

  test('addMember returns undefined for unknown tenant', () => {
    expect(manager.addMember('nonexistent', 'agent-1')).toBeUndefined();
  });

  test('addMember rejects duplicate agent in same tenant', () => {
    const t = manager.createTenant(sampleTenant());
    manager.addMember(t.id, 'agent-1');
    expect(() => manager.addMember(t.id, 'agent-1')).toThrow(
      "Agent 'agent-1' is already a member",
    );
  });

  test('addMember enforces maxAgents limit', () => {
    const t = manager.createTenant({ name: 'Limited', slug: 'limited', config: { maxAgents: 1 } });
    manager.addMember(t.id, 'agent-1');
    expect(() => manager.addMember(t.id, 'agent-2')).toThrow(/has reached max agent limit/);
  });

  test('removeMember removes agent from tenant', () => {
    const t = manager.createTenant(sampleTenant());
    manager.addMember(t.id, 'agent-1');
    expect(manager.removeMember(t.id, 'agent-1')).toBe(true);
    expect(manager.getMembers(t.id)).toHaveLength(0);
  });

  test('removeMember returns false for unknown tenant', () => {
    expect(manager.removeMember('nonexistent', 'agent-1')).toBe(false);
  });

  test('removeMember returns false for unknown agent', () => {
    const t = manager.createTenant(sampleTenant());
    expect(manager.removeMember(t.id, 'nonexistent')).toBe(false);
  });

  test('getMembers returns empty array for unknown tenant', () => {
    expect(manager.getMembers('nonexistent')).toEqual([]);
  });

  test('getAgentIds returns agent ids for tenant', () => {
    const t = manager.createTenant(sampleTenant());
    manager.addMember(t.id, 'agent-1');
    manager.addMember(t.id, 'agent-2');
    const ids = manager.getAgentIds(t.id);
    expect(ids).toEqual(['agent-1', 'agent-2']);
  });

  test('getTenantForAgent finds tenant by agent', () => {
    const t = manager.createTenant(sampleTenant());
    manager.addMember(t.id, 'agent-1');
    const result = manager.getTenantForAgent('agent-1');
    expect(result).toBeDefined();
    expect(result!.tenant.id).toBe(t.id);
    expect(result!.member.agentId).toBe('agent-1');
  });

  test('getTenantForAgent returns undefined for unassigned agent', () => {
    expect(manager.getTenantForAgent('unassigned')).toBeUndefined();
  });

  test('getStats returns correct counts', () => {
    expect(manager.getStats().totalTenants).toBe(0);
    manager.createTenant(sampleTenant());
    manager.createTenant({ name: 'Free Co', slug: 'free-co' });
    const t = manager.createTenant({ name: 'Enterprise', slug: 'ent', plan: 'enterprise' });
    manager.addMember(t.id, 'agent-1');
    const stats = manager.getStats();
    expect(stats.totalTenants).toBe(3);
    expect(stats.activeTenants).toBe(3);
    expect(stats.totalMembers).toBe(1);
    expect(stats.byPlan['pro']).toBe(1);
    expect(stats.byPlan['free']).toBe(1);
    expect(stats.byPlan['enterprise']).toBe(1);
  });

  test('health returns healthy when utilization is low', () => {
    manager.createTenant(sampleTenant());
    const h = manager.health();
    expect(h.status).toBe('healthy');
    expect(h.tenantCount).toBe(1);
  });

  test('health returns degraded when utilization exceeds 95%', () => {
    const t = manager.createTenant({ name: 'Full', slug: 'full', config: { maxAgents: 1 } });
    manager.addMember(t.id, 'agent-1');
    const h = manager.health();
    expect(h.status).toBe('degraded');
  });

  test('exportData returns all tenants and members', () => {
    const t = manager.createTenant(sampleTenant());
    manager.addMember(t.id, 'agent-1');
    const data = manager.exportData();
    expect(data.tenants).toHaveLength(1);
    expect(data.members.length).toBeGreaterThanOrEqual(1);
  });

  test('importData loads tenants and members', () => {
    const t1 = manager.createTenant(sampleTenant());
    manager.addMember(t1.id, 'agent-1');
    const exported = manager.exportData();
    const m2 = new TenantManager();
    const result = m2.importData(exported);
    expect(result.tenantsImported).toBe(1);
    expect(result.membersImported).toBe(1);
    expect(m2.getTenant(t1.id)).toBeDefined();
    expect(m2.getAgentIds(t1.id)).toEqual(['agent-1']);
  });

  test('importData skips tenants without id', () => {
    const m2 = new TenantManager();
    const result = m2.importData({
      tenants: [{ id: '', name: 'Bad', slug: 'bad', plan: 'free', status: 'active', config: { maxAgents: 10, maxQueuedTasks: 100, rateLimitPerSecond: 10, maxConcurrentRuns: 5 }, createdAt: '', updatedAt: '' }],
      members: [],
    });
    expect(result.tenantsImported).toBe(0);
  });

  test('importData skips members for unknown tenant', () => {
    const m2 = new TenantManager();
    const result = m2.importData({
      tenants: [],
      members: [['nonexistent', [{ tenantId: 'nonexistent', agentId: 'a1', role: 'member', addedAt: '' }]]],
    });
    expect(result.membersImported).toBe(0);
  });

  test('singleton is defined', () => {
    expect(tenantManager).toBeDefined();
    expect(tenantManager).toBeInstanceOf(TenantManager);
  });
});
