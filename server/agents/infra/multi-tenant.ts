export interface Tenant {
  id: string;
  name: string;
  slug: string;
  plan: 'free' | 'pro' | 'enterprise';
  status: 'active' | 'suspended' | 'archived';
  config: TenantConfig;
  createdAt: string;
  updatedAt: string;
}

export interface TenantMember {
  tenantId: string;
  agentId: string;
  role: 'admin' | 'member';
  addedAt: string;
}

export interface TenantConfig {
  maxAgents: number;
  maxQueuedTasks: number;
  rateLimitPerSecond: number;
  maxConcurrentRuns: number;
}

export interface CreateTenantInput {
  name: string;
  slug: string;
  plan?: Tenant['plan'];
  config?: Partial<TenantConfig>;
}

export interface UpdateTenantInput {
  name?: string;
  plan?: Tenant['plan'];
  status?: Tenant['status'];
  config?: Partial<TenantConfig>;
}

export interface TenantStats {
  totalTenants: number;
  activeTenants: number;
  suspendedTenants: number;
  archivedTenants: number;
  totalMembers: number;
  byPlan: Record<string, number>;
}

export interface TenantHealth {
  status: 'healthy' | 'degraded';
  tenantCount: number;
  totalAgentSlots: number;
  usedAgentSlots: number;
}

const DEFAULT_TENANT_CONFIG: TenantConfig = {
  maxAgents: 10,
  maxQueuedTasks: 100,
  rateLimitPerSecond: 10,
  maxConcurrentRuns: 5,
};

export class TenantManager {
  private tenants = new Map<string, Tenant>();
  private members = new Map<string, TenantMember[]>();
  private slugIndex = new Map<string, string>();

  private generateId(): string {
    return `tenant_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  }

  createTenant(input: CreateTenantInput): Tenant {
    if (this.slugIndex.has(input.slug)) {
      throw new Error(`Tenant with slug '${input.slug}' already exists`);
    }
    const id = this.generateId();
    const now = new Date().toISOString();
    const tenant: Tenant = {
      id,
      name: input.name,
      slug: input.slug,
      plan: input.plan ?? 'free',
      status: 'active',
      config: { ...DEFAULT_TENANT_CONFIG, ...input.config },
      createdAt: now,
      updatedAt: now,
    };
    this.tenants.set(id, tenant);
    this.slugIndex.set(input.slug, id);
    this.members.set(id, []);
    return tenant;
  }

  getTenant(id: string): Tenant | undefined {
    return this.tenants.get(id);
  }

  getTenantBySlug(slug: string): Tenant | undefined {
    const id = this.slugIndex.get(slug);
    if (!id) return undefined;
    return this.tenants.get(id);
  }

  updateTenant(id: string, input: UpdateTenantInput): Tenant | undefined {
    const existing = this.tenants.get(id);
    if (!existing) return undefined;
    const updated: Tenant = {
      ...existing,
      ...(input.name !== undefined && { name: input.name }),
      ...(input.plan !== undefined && { plan: input.plan }),
      ...(input.status !== undefined && { status: input.status }),
      ...(input.config !== undefined && { config: { ...existing.config, ...input.config } }),
      updatedAt: new Date().toISOString(),
    };
    this.tenants.set(id, updated);
    return updated;
  }

  deleteTenant(id: string): boolean {
    const tenant = this.tenants.get(id);
    if (!tenant) return false;
    this.tenants.delete(id);
    this.slugIndex.delete(tenant.slug);
    this.members.delete(id);
    return true;
  }

  listTenants(): Tenant[] {
    return [...this.tenants.values()];
  }

  addMember(tenantId: string, agentId: string, role: TenantMember['role'] = 'member'): TenantMember | undefined {
    const tenant = this.tenants.get(tenantId);
    if (!tenant) return undefined;
    const existing = this.members.get(tenantId) ?? [];
    if (existing.some((m) => m.agentId === agentId)) {
      throw new Error(`Agent '${agentId}' is already a member of tenant '${tenantId}'`);
    }
    if (existing.length >= tenant.config.maxAgents) {
      throw new Error(`Tenant '${tenantId}' has reached max agent limit (${tenant.config.maxAgents})`);
    }
    const member: TenantMember = {
      tenantId,
      agentId,
      role,
      addedAt: new Date().toISOString(),
    };
    existing.push(member);
    this.members.set(tenantId, existing);
    return member;
  }

  removeMember(tenantId: string, agentId: string): boolean {
    const existing = this.members.get(tenantId);
    if (!existing) return false;
    const idx = existing.findIndex((m) => m.agentId === agentId);
    if (idx === -1) return false;
    existing.splice(idx, 1);
    if (existing.length === 0) {
      this.members.delete(tenantId);
    } else {
      this.members.set(tenantId, existing);
    }
    return true;
  }

  getMembers(tenantId: string): TenantMember[] {
    return this.members.get(tenantId) ?? [];
  }

  getAgentIds(tenantId: string): string[] {
    return this.getMembers(tenantId).map((m) => m.agentId);
  }

  getTenantForAgent(agentId: string): { tenant: Tenant; member: TenantMember } | undefined {
    for (const [tenantId, members] of this.members) {
      const member = members.find((m) => m.agentId === agentId);
      if (member) {
        const tenant = this.tenants.get(tenantId);
        if (tenant) return { tenant, member };
      }
    }
    return undefined;
  }

  getStats(): TenantStats {
    const values = [...this.tenants.values()];
    const byPlan: Record<string, number> = {};
    let totalMembers = 0;
    for (const t of values) {
      byPlan[t.plan] = (byPlan[t.plan] ?? 0) + 1;
      totalMembers += (this.members.get(t.id) ?? []).length;
    }
    return {
      totalTenants: values.length,
      activeTenants: values.filter((t) => t.status === 'active').length,
      suspendedTenants: values.filter((t) => t.status === 'suspended').length,
      archivedTenants: values.filter((t) => t.status === 'archived').length,
      totalMembers,
      byPlan,
    };
  }

  health(): TenantHealth {
    const activeTenants = [...this.tenants.values()].filter((t) => t.status === 'active');
    let totalAgentSlots = 0;
    let usedAgentSlots = 0;
    for (const t of activeTenants) {
      totalAgentSlots += t.config.maxAgents;
      usedAgentSlots += (this.members.get(t.id) ?? []).length;
    }
    const utilization = totalAgentSlots > 0 ? usedAgentSlots / totalAgentSlots : 0;
    return {
      status: utilization > 0.95 ? 'degraded' : 'healthy',
      tenantCount: this.tenants.size,
      totalAgentSlots,
      usedAgentSlots,
    };
  }

  exportData(): { tenants: Tenant[]; members: [string, TenantMember[]][] } {
    return {
      tenants: [...this.tenants.values()],
      members: [...this.members.entries()],
    };
  }

  importData(data: { tenants: Tenant[]; members: [string, TenantMember[]][] }): { tenantsImported: number; membersImported: number } {
    let tenantsImported = 0;
    for (const t of data.tenants) {
      if (!t.id) continue;
      this.tenants.set(t.id, t);
      this.slugIndex.set(t.slug, t.id);
      tenantsImported++;
    }
    let membersImported = 0;
    for (const [tenantId, memberList] of data.members) {
      if (!this.tenants.has(tenantId)) continue;
      this.members.set(tenantId, memberList);
      membersImported += memberList.length;
    }
    return { tenantsImported, membersImported };
  }
}

export const tenantManager = new TenantManager();
