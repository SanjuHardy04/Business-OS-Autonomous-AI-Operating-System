import type { SubagentSpawner, SpawnInput, SubagentRecord } from './spawn'

export interface SubagentRegistration {
  id: string
  name: string
  description: string
  capabilities: string[]
  spawnConfig: {
    agentId: string
    defaultDepth?: number
    maxDepth?: number
  }
  createdAt: number
}

export interface RegistryStats {
  totalRegistrations: number
  totalCapabilities: number
  topCapabilities: Array<{ capability: string; count: number }>
}

export interface RegistryHealth {
  status: 'healthy' | 'degraded'
  registrationCount: number
  capabilitiesCount: number
}

export class SubagentRegistry {
  private registrations: Map<string, SubagentRegistration> = new Map()

  register(spec: Omit<SubagentRegistration, 'id' | 'createdAt'> & { id?: string }): SubagentRegistration {
    const id = spec.id ?? `reg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    const registration: SubagentRegistration = {
      ...spec,
      id,
      createdAt: Date.now(),
    }
    this.registrations.set(id, registration)
    return registration
  }

  get(id: string): SubagentRegistration | undefined {
    return this.registrations.get(id)
  }

  getAll(): SubagentRegistration[] {
    return Array.from(this.registrations.values())
  }

  unregister(id: string): boolean {
    return this.registrations.delete(id)
  }

  findByCapability(query: string): SubagentRegistration[] {
    const lower = query.toLowerCase()
    return Array.from(this.registrations.values()).filter(r => {
      if (r.name.toLowerCase().includes(lower)) return true
      if (r.description.toLowerCase().includes(lower)) return true
      if (r.capabilities.some(c => c.toLowerCase().includes(lower))) return true
      return false
    })
  }

  async spawnFromRegistry(
    registrationId: string,
    spawner: SubagentSpawner,
    overrides?: Partial<SpawnInput>,
  ): Promise<SubagentRecord | null> {
    const reg = this.registrations.get(registrationId)
    if (!reg) return null

    const input: SpawnInput = {
      agentId: reg.spawnConfig.agentId,
      task: overrides?.task ?? `Execute ${reg.name}: ${reg.description}`,
      depth: overrides?.depth ?? reg.spawnConfig.defaultDepth ?? 1,
      parentId: overrides?.parentId,
      config: overrides?.config,
    }

    if (reg.spawnConfig.maxDepth !== undefined && input.depth >= reg.spawnConfig.maxDepth) {
      return null
    }

    return spawner.spawn(input)
  }

  getStats(): RegistryStats {
    const regs = this.getAll()
    const capabilityCounts = new Map<string, number>()
    for (const r of regs) {
      for (const c of r.capabilities) {
        capabilityCounts.set(c, (capabilityCounts.get(c) ?? 0) + 1)
      }
    }
    const topCapabilities = Array.from(capabilityCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([capability, count]) => ({ capability, count }))

    return {
      totalRegistrations: regs.length,
      totalCapabilities: capabilityCounts.size,
      topCapabilities,
    }
  }

  health(): RegistryHealth {
    const stats = this.getStats()
    return {
      status: stats.totalRegistrations >= 0 ? 'healthy' : 'degraded',
      registrationCount: stats.totalRegistrations,
      capabilitiesCount: stats.totalCapabilities,
    }
  }

  export(): SubagentRegistration[] {
    return this.getAll()
  }

  import(data: SubagentRegistration[]): number {
    let count = 0
    for (const item of data) {
      if (item.id) {
        this.registrations.set(item.id, item)
        count++
      }
    }
    return count
  }

  clear(): void {
    this.registrations.clear()
  }
}

export function seedDefaultRegistrations(registry: SubagentRegistry): void {
  registry.register({
    id: 'financial_analyst',
    name: 'Financial Analyst',
    description: 'Analyzes financial data, revenue reports, and budget allocations. Produces structured financial summaries.',
    capabilities: ['financial analysis', 'revenue reporting', 'budget analysis', 'data analysis'],
    spawnConfig: { agentId: 'financial-analyst', defaultDepth: 1, maxDepth: 3 },
  })
  registry.register({
    id: 'security_auditor',
    name: 'Security Auditor',
    description: 'Reviews code, configuration, and infrastructure for security vulnerabilities. Checks OWASP top 10, secret leakage, and access control.',
    capabilities: ['security audit', 'vulnerability scanning', 'code review', 'compliance check'],
    spawnConfig: { agentId: 'security-auditor', defaultDepth: 1, maxDepth: 3 },
  })
  registry.register({
    id: 'qa_tester',
    name: 'QA Tester',
    description: 'Writes and executes test cases, validates behavior, generates coverage reports. Supports unit, integration, and E2E testing.',
    capabilities: ['qa testing', 'test case generation', 'test execution', 'coverage reporting'],
    spawnConfig: { agentId: 'qa-tester', defaultDepth: 1, maxDepth: 3 },
  })
}
