export interface ServiceRecord {
  id: string;
  agentId: string;
  name: string;
  capabilities: string[];
  status: 'active' | 'inactive' | 'degraded' | 'maintenance';
  url: string;
  healthEndpoint?: string;
  department?: string;
  metadata?: Record<string, string>;
  lastHeartbeat?: string;
  registeredAt: string;
}

export interface RegisterServiceInput {
  agentId: string;
  name: string;
  capabilities?: string[];
  status?: ServiceRecord['status'];
  url: string;
  healthEndpoint?: string;
  department?: string;
  metadata?: Record<string, string>;
}

export interface UpdateServiceInput {
  name?: string;
  capabilities?: string[];
  status?: ServiceRecord['status'];
  url?: string;
  healthEndpoint?: string;
  department?: string;
  metadata?: Record<string, string>;
}

export interface ServiceRegistryStats {
  total: number;
  active: number;
  inactive: number;
  degraded: number;
  maintenance: number;
  byDepartment: Record<string, number>;
  totalCapabilities: number;
}

export interface ServiceRegistryHealth {
  status: 'healthy' | 'degraded';
  serviceCount: number;
  staleServices: number;
  staleThresholdMs: number;
}

const DEFAULT_STALE_THRESHOLD_MS = 60_000;

export class ServiceRegistry {
  private services = new Map<string, ServiceRecord>();

  register(input: RegisterServiceInput): ServiceRecord {
    const id = `svc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const record: ServiceRecord = {
      id,
      agentId: input.agentId,
      name: input.name,
      capabilities: input.capabilities ?? [],
      status: input.status ?? 'active',
      url: input.url,
      healthEndpoint: input.healthEndpoint,
      department: input.department,
      metadata: input.metadata,
      lastHeartbeat: new Date().toISOString(),
      registeredAt: new Date().toISOString(),
    };
    this.services.set(id, record);
    return record;
  }

  deregister(id: string): boolean {
    return this.services.delete(id);
  }

  get(id: string): ServiceRecord | undefined {
    return this.services.get(id);
  }

  list(): ServiceRecord[] {
    return [...this.services.values()];
  }

  search(query: {
    capability?: string;
    status?: ServiceRecord['status'];
    department?: string;
    agentId?: string;
  }): ServiceRecord[] {
    return [...this.services.values()].filter((s) => {
      if (query.capability && !s.capabilities.includes(query.capability)) return false;
      if (query.status && s.status !== query.status) return false;
      if (query.department && s.department !== query.department) return false;
      if (query.agentId && s.agentId !== query.agentId) return false;
      return true;
    });
  }

  update(id: string, input: UpdateServiceInput): ServiceRecord | undefined {
    const existing = this.services.get(id);
    if (!existing) return undefined;
    const updated: ServiceRecord = {
      ...existing,
      ...(input.name !== undefined && { name: input.name }),
      ...(input.capabilities !== undefined && { capabilities: input.capabilities }),
      ...(input.status !== undefined && { status: input.status }),
      ...(input.url !== undefined && { url: input.url }),
      ...(input.healthEndpoint !== undefined && { healthEndpoint: input.healthEndpoint }),
      ...(input.department !== undefined && { department: input.department }),
      ...(input.metadata !== undefined && { metadata: input.metadata }),
    };
    this.services.set(id, updated);
    return updated;
  }

  updateHeartbeat(id: string): ServiceRecord | undefined {
    const existing = this.services.get(id);
    if (!existing) return undefined;
    const updated: ServiceRecord = {
      ...existing,
      lastHeartbeat: new Date().toISOString(),
    };
    this.services.set(id, updated);
    return updated;
  }

  getStats(): ServiceRegistryStats {
    const values = [...this.services.values()];
    const byDepartment: Record<string, number> = {};
    let totalCapabilities = 0;
    for (const s of values) {
      if (s.department) {
        byDepartment[s.department] = (byDepartment[s.department] ?? 0) + 1;
      }
      totalCapabilities += s.capabilities.length;
    }
    return {
      total: values.length,
      active: values.filter((s) => s.status === 'active').length,
      inactive: values.filter((s) => s.status === 'inactive').length,
      degraded: values.filter((s) => s.status === 'degraded').length,
      maintenance: values.filter((s) => s.status === 'maintenance').length,
      byDepartment,
      totalCapabilities,
    };
  }

  health(): ServiceRegistryHealth {
    const now = Date.now();
    const staleServices = [...this.services.values()].filter((s) => {
      if (!s.lastHeartbeat) return true;
      return now - new Date(s.lastHeartbeat).getTime() > DEFAULT_STALE_THRESHOLD_MS;
    }).length;
    return {
      status: staleServices > this.services.size * 0.5 ? 'degraded' : 'healthy',
      serviceCount: this.services.size,
      staleServices,
      staleThresholdMs: DEFAULT_STALE_THRESHOLD_MS,
    };
  }

  exportData(): ServiceRecord[] {
    return this.list();
  }

  importData(records: ServiceRecord[]): number {
    let count = 0;
    for (const r of records) {
      if (!r.id) continue;
      this.services.set(r.id, r);
      count++;
    }
    return count;
  }
}

export const serviceRegistry = new ServiceRegistry();
