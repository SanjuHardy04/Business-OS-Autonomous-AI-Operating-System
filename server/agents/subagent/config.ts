export const DEFAULT_MAX_DEPTH = 5
export const DEFAULT_SPAWN_TIMEOUT_MS = 30_000
export const DEFAULT_ORPHAN_TTL_MS = 30_000

export interface SubagentConfig {
  maxDepth: number
  spawnTimeoutMs: number
  orphanTtlMs: number
  allowNestedSpawn: boolean
}

export function resolveConfig(overrides?: Partial<SubagentConfig>): SubagentConfig {
  return {
    maxDepth: DEFAULT_MAX_DEPTH,
    spawnTimeoutMs: DEFAULT_SPAWN_TIMEOUT_MS,
    orphanTtlMs: DEFAULT_ORPHAN_TTL_MS,
    allowNestedSpawn: false,
    ...overrides,
  }
}
