import { describe, test, expect, beforeEach } from 'bun:test'
import { SubagentRegistry, seedDefaultRegistrations } from '../registry'
import { SubagentSpawner } from '../spawn'
import type { SubagentRegistration } from '../registry'

function makeMockRuntime() {
  return {
    run: async (config: any) => ({
      agentId: config.agentId,
      runId: `run_${Date.now()}`,
      task: config.task,
      finalContent: `Result: ${config.task.slice(0, 40)}`,
      iterations: 1,
      toolCalls: 0,
      toolErrors: 0,
      duration: 10,
      stoppedReason: 'completed' as const,
      events: [],
    }),
  }
}

describe('SubagentRegistry', () => {
  let registry: SubagentRegistry

  beforeEach(() => {
    registry = new SubagentRegistry()
  })

  test('register adds a subagent registration', () => {
    const reg = registry.register({
      name: 'Test Agent',
      description: 'A test agent',
      capabilities: ['testing', 'automation'],
      spawnConfig: { agentId: 'test-agent', defaultDepth: 1 },
    })
    expect(reg.id).toBeTruthy()
    expect(reg.name).toBe('Test Agent')
    expect(reg.createdAt).toBeGreaterThan(0)
  })

  test('register with custom id uses that id', () => {
    const reg = registry.register({
      id: 'my-custom-id',
      name: 'Custom',
      description: 'Custom agent',
      capabilities: ['custom'],
      spawnConfig: { agentId: 'custom' },
    })
    expect(reg.id).toBe('my-custom-id')
    expect(registry.get('my-custom-id')?.name).toBe('Custom')
  })

  test('get returns undefined for unknown id', () => {
    expect(registry.get('nonexistent')).toBeUndefined()
  })

  test('getAll returns all registrations', () => {
    registry.register({ name: 'A', description: '', capabilities: ['x'], spawnConfig: { agentId: 'a' } })
    registry.register({ name: 'B', description: '', capabilities: ['y'], spawnConfig: { agentId: 'b' } })
    expect(registry.getAll()).toHaveLength(2)
  })

  test('unregister removes a registration', () => {
    const reg = registry.register({ name: 'X', description: '', capabilities: ['z'], spawnConfig: { agentId: 'x' } })
    expect(registry.unregister(reg.id)).toBe(true)
    expect(registry.get(reg.id)).toBeUndefined()
  })

  test('unregister returns false for unknown id', () => {
    expect(registry.unregister('ghost')).toBe(false)
  })

  test('findByCapability matches name', () => {
    registry.register({ name: 'Financial Analyst', description: '', capabilities: ['data'], spawnConfig: { agentId: 'fa' } })
    const results = registry.findByCapability('financial')
    expect(results).toHaveLength(1)
    expect(results[0].name).toBe('Financial Analyst')
  })

  test('findByCapability matches description', () => {
    registry.register({ name: 'FA', description: 'Analyzes financial statements', capabilities: [], spawnConfig: { agentId: 'fa' } })
    const results = registry.findByCapability('financial')
    expect(results).toHaveLength(1)
  })

  test('findByCapability matches capabilities array', () => {
    registry.register({ name: 'FA', description: '', capabilities: ['financial analysis', 'reporting'], spawnConfig: { agentId: 'fa' } })
    const results = registry.findByCapability('analysis')
    expect(results).toHaveLength(1)
  })

  test('findByCapability returns empty array when no match', () => {
    registry.register({ name: 'Math Bot', description: '', capabilities: ['math'], spawnConfig: { agentId: 'mb' } })
    expect(registry.findByCapability('biology')).toHaveLength(0)
  })

  test('findByCapability is case insensitive', () => {
    registry.register({ name: 'FINANCIAL ANALYST', description: '', capabilities: ['DATA'], spawnConfig: { agentId: 'fa' } })
    expect(registry.findByCapability('financial')).toHaveLength(1)
    expect(registry.findByCapability('data')).toHaveLength(1)
  })

  test('spawnFromRegistry spawns via SubagentSpawner', async () => {
    registry.register({
      id: 'test-worker',
      name: 'Test Worker',
      description: 'Does work',
      capabilities: ['work'],
      spawnConfig: { agentId: 'worker', defaultDepth: 1 },
    })
    const spawner = new SubagentSpawner(makeMockRuntime() as any)
    const record = await registry.spawnFromRegistry('test-worker', spawner, { task: 'Do the work' })
    expect(record).not.toBeNull()
    expect(record!.status).toBe('completed')
    expect(record!.agentId).toBe('worker')
    spawner.cleanup()
  })

  test('spawnFromRegistry returns null for unknown id', async () => {
    const spawner = new SubagentSpawner(makeMockRuntime() as any)
    const record = await registry.spawnFromRegistry('unknown', spawner)
    expect(record).toBeNull()
    spawner.cleanup()
  })

  test('spawnFromRegistry respects maxDepth', async () => {
    registry.register({
      id: 'shallow',
      name: 'Shallow',
      description: '',
      capabilities: ['x'],
      spawnConfig: { agentId: 'shallow', defaultDepth: 1, maxDepth: 2 },
    })
    const spawner = new SubagentSpawner(makeMockRuntime() as any)
    const blocked = await registry.spawnFromRegistry('shallow', spawner, { depth: 2 })
    expect(blocked).toBeNull()
    const allowed = await registry.spawnFromRegistry('shallow', spawner, { depth: 1 })
    expect(allowed).not.toBeNull()
    spawner.cleanup()
  })

  test('getStats returns correct counts', () => {
    registry.register({ name: 'A', description: '', capabilities: ['x', 'y'], spawnConfig: { agentId: 'a' } })
    registry.register({ name: 'B', description: '', capabilities: ['y', 'z'], spawnConfig: { agentId: 'b' } })
    const stats = registry.getStats()
    expect(stats.totalRegistrations).toBe(2)
    expect(stats.totalCapabilities).toBe(3)
    expect(stats.topCapabilities.length).toBeGreaterThanOrEqual(1)
  })

  test('health returns healthy status', () => {
    registry.register({ name: 'A', description: '', capabilities: ['x'], spawnConfig: { agentId: 'a' } })
    const h = registry.health()
    expect(h.status).toBe('healthy')
    expect(h.registrationCount).toBe(1)
  })

  test('export returns all registrations as plain data', () => {
    registry.register({ id: 'x1', name: 'X', description: '', capabilities: ['a'], spawnConfig: { agentId: 'x' } })
    const data = registry.export()
    expect(data).toHaveLength(1)
    expect(data[0].id).toBe('x1')
  })

  test('import restores registrations from plain data', () => {
    const data: SubagentRegistration[] = [
      {
        id: 'imp1',
        name: 'Imported',
        description: '',
        capabilities: ['imp'],
        spawnConfig: { agentId: 'imp' },
        createdAt: Date.now(),
      },
    ]
    const count = registry.import(data)
    expect(count).toBe(1)
    expect(registry.get('imp1')?.name).toBe('Imported')
  })

  test('clear removes all registrations', () => {
    registry.register({ name: 'A', description: '', capabilities: ['x'], spawnConfig: { agentId: 'a' } })
    registry.clear()
    expect(registry.getAll()).toHaveLength(0)
  })

  test('seedDefaultRegistrations adds 3 seed agents', () => {
    seedDefaultRegistrations(registry)
    expect(registry.getAll()).toHaveLength(3)
    expect(registry.get('financial_analyst')).toBeDefined()
    expect(registry.get('security_auditor')).toBeDefined()
    expect(registry.get('qa_tester')).toBeDefined()
  })

  test('findByCapability finds seeded agents', () => {
    seedDefaultRegistrations(registry)
    expect(registry.findByCapability('financial')).toHaveLength(1)
    expect(registry.findByCapability('security')).toHaveLength(1)
    expect(registry.findByCapability('qa')).toHaveLength(1)
  })
})
