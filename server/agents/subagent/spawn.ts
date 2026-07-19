import { DEFAULT_SPAWN_TIMEOUT_MS, DEFAULT_ORPHAN_TTL_MS } from './config'
import type { SubagentConfig } from './config'

let nextId = 1
function generateId(): string {
  return `subagent_${nextId++}_${Date.now()}`
}

export interface SubagentRecord {
  id: string
  parentId: string | null
  agentId: string
  task: string
  depth: number
  status: 'running' | 'completed' | 'failed' | 'timed_out' | 'orphaned'
  result: RunResult | null
  startedAt: number
  completedAt: number | null
  error?: string
}

export interface SpawnInput {
  agentId: string
  task: string
  depth: number
  parentId?: string
  config?: { spawnTimeoutMs?: number }
}

export interface RunResult {
  agentId: string
  runId: string
  task: string
  finalContent: string
  iterations: number
  toolCalls: number
  toolErrors: number
  duration: number
  stoppedReason: string
  events: any[]
}

export class SubagentSpawner {
  private records: Map<string, SubagentRecord> = new Map()
  private reaperTimer: ReturnType<typeof setInterval> | null = null
  private runtime: { run: (config: any) => Promise<any> }

  constructor(runtime: { run: (config: any) => Promise<any> }) {
    this.runtime = runtime
  }

  async spawn(input: SpawnInput): Promise<SubagentRecord> {
    const id = generateId()
    const startedAt = Date.now()

    const record: SubagentRecord = {
      id,
      parentId: input.parentId ?? null,
      agentId: input.agentId,
      task: input.task,
      depth: input.depth,
      status: 'running',
      result: null,
      startedAt,
      completedAt: null,
    }
    this.records.set(id, record)

    try {
      const timeout = input.config?.spawnTimeoutMs ?? DEFAULT_SPAWN_TIMEOUT_MS
      const result: RunResult = await Promise.race([
        this.runtime.run({ agentId: input.agentId, task: input.task }),
        new Promise<any>((_, reject) =>
          setTimeout(() => reject(new Error('Subagent timed out')), timeout),
        ),
      ])
      const completed: SubagentRecord = {
        ...record,
        status: 'completed',
        result,
        completedAt: Date.now(),
      }
      this.records.set(id, completed)
      return completed
    } catch (err: any) {
      const isTimeout = String(err.message ?? err).includes('Subagent timed out')
      const failed: SubagentRecord = {
        ...record,
        status: isTimeout ? 'timed_out' : 'failed',
        error: err.message ?? String(err),
        completedAt: Date.now(),
      }
      this.records.set(id, failed)
      return failed
    }
  }

  async spawnWithDepthCheck(
    input: SpawnInput,
    options: { maxDepth: number },
  ): Promise<SubagentRecord | null> {
    if (input.depth >= options.maxDepth) return null
    return this.spawn(input)
  }

  getRecord(id: string): SubagentRecord | undefined {
    return this.records.get(id)
  }

  getAllRecords(): SubagentRecord[] {
    return Array.from(this.records.values())
  }

  getActiveCount(): number {
    let count = 0
    for (const r of this.records.values()) {
      if (r.status === 'running') count++
    }
    return count
  }

  getByParent(parentId: string): SubagentRecord[] {
    return Array.from(this.records.values()).filter(r => r.parentId === parentId)
  }

  getOrphans(timeoutMs: number): SubagentRecord[] {
    const now = Date.now()
    return Array.from(this.records.values()).filter(
      r =>
        r.status !== 'running' &&
        r.completedAt !== null &&
        now - r.completedAt > timeoutMs,
    )
  }

  startOrphanReaper(intervalMs: number, timeoutMs?: number): void {
    this.stopReaper()
    const ttl = timeoutMs ?? DEFAULT_ORPHAN_TTL_MS
    this.reaperTimer = setInterval(() => {
      const orphans = this.getOrphans(ttl)
      for (const orphan of orphans) {
        this.records.set(orphan.id, { ...orphan, status: 'orphaned' })
      }
    }, intervalMs)
  }

  clear(): void {
    this.records.clear()
  }

  cleanup(): void {
    this.stopReaper()
    this.clear()
  }

  private stopReaper(): void {
    if (this.reaperTimer !== null) {
      clearInterval(this.reaperTimer)
      this.reaperTimer = null
    }
  }
}
