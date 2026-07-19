# Implementation Plan: M8 Subagent Registry (Build Missing Foundation + Registry)

## Overview

Build 4 files to complete the subagent system:
1. `config.ts` (#16 Depth Control) — pure defaults + merge, 25 lines
2. `spawn.ts` (#15 Spawning + Orphan Recovery) — SubagentSpawner class, 150 lines
3. `steering.ts` (#18 Subagent Steering) — evaluate() decision engine, 80 lines
4. `registry.ts` (M8 Subagent Registry) — capability-based discovery, ~100 lines

These 4 files form the complete subagent stack: Config → Spawner → Steering → Registry.

## Architecture Decisions

- **Config first** — spawn.ts and steering.ts both import from config.ts
- **Spawn second** — defines SubagentRecord type that steering.ts imports
- **Steering third** — depends only on SubagentRecord type from spawn.ts
- **Registry last** — wraps SubagentSpawner with capability-based discovery
- Follow exact interfaces defined by the existing 22 test files — zero new design divergence
- Project conventions: Zod schemas, barrel exports, stats/health/export/import patterns
- Barrel file `server/agents/index.ts` updated after all files build

## Task List

### Phase A: Foundation

- [ ] **Task 1: config.ts** — SubagentConfig interface + resolveConfig() + 4 defaults
- [ ] **Task 2: spawn.ts** — SubagentSpawner class + SubagentRecord/SpawnInput/RunResult types
- [ ] **Task 3: steering.ts** — SubagentSteering class + SteeringResult type

### Checkpoint: Foundation
- [ ] All 22 existing tests pass (config: 3, spawn: 13, steering: 6)
- [ ] TypeScript compiles clean

### Phase B: M8 Registry

- [ ] **Task 4: registry.ts** — SubagentRegistry class: register, findByCapability, get, getAll, remove, spawnFromRegistry, stats, health, export, import
- [ ] **Task 5: barrel exports** — Add all 4 files to `server/agents/index.ts`
- [ ] **Task 6: M8 tests** — Write tests for SubagentRegistry

### Checkpoint: Complete
- [ ] All tests pass (foundation + M8)
- [ ] Build succeeds (`bun run build` or `npx tsc --noEmit`)
- [ ] Barrel exports working

## Task Details

### Task 1: config.ts (XS, ~25 lines)

**Description:** Pure configuration module with defaults and merge. Zero dependencies.

**Acceptance criteria:**
- [ ] `DEFAULT_MAX_DEPTH = 5`
- [ ] `DEFAULT_SPAWN_TIMEOUT_MS = 30_000`
- [ ] `DEFAULT_ORPHAN_TTL_MS = 30_000`
- [ ] `SubagentConfig` interface: `{ maxDepth, spawnTimeoutMs, orphanTtlMs, allowNestedSpawn }`
- [ ] `resolveConfig()` with no args → full defaults (allowNestedSpawn: false)
- [ ] `resolveConfig(partial)` → deep merge with defaults
- [ ] All 3 existing config tests pass

**Verification:** `bun test server/agents/subagent/__tests__/config.test.ts`

### Task 2: spawn.ts (M, ~150 lines)

**Description:** SubagentSpawner class — spawn subagents via runtime, track records, depth check, timeout, orphan reaper.

**Acceptance criteria:**
- [ ] `SubagentRecord` interface exported: `{ id, parentId, agentId, task, depth, status, result, startedAt, completedAt, error? }`
- [ ] `SpawnInput` interface: `{ agentId, task, depth, parentId?, config?: { spawnTimeoutMs? } }`
- [ ] `RunResult` interface matching test mock shape
- [ ] `SubagentSpawner` class with all 11 methods from tests
- [ ] Constructor accepts runtime with `{ run(config) }` method
- [ ] `spawn()` creates record, calls runtime.run(), handles success/error/timeout
- [ ] `spawnWithDepthCheck()` returns null if depth >= maxDepth
- [ ] `startOrphanReaper()` periodic cleanup via setInterval
- [ ] `cleanup()` stops reaper + clears
- [ ] All 13 existing spawn tests pass

**Verification:** `bun test server/agents/subagent/__tests__/spawn.test.ts`

### Task 3: steering.ts (S, ~80 lines)

**Description:** Evaluate subagent records and decide next action: continue/pause/stop/escalate.

**Acceptance criteria:**
- [ ] `SteeringResult` interface: `{ action, reason, escalateTo? }`
- [ ] `SubagentSteering` class with evaluate(records) method
- [ ] Constructor config: `{ maxConsecutiveFailures?, maxTotalFailures?, escalationAgentId? }`
- [ ] All completed or empty → continue
- [ ] Consecutive failures (failed + timed_out) exceed maxConsecutiveFailures → pause
- [ ] Total failures exceed maxTotalFailures, no escalationAgentId → stop
- [ ] Total failures exceed maxTotalFailures, has escalationAgentId → escalate
- [ ] Orphans only → continue (with note in reason)
- [ ] All 6 existing steering tests pass

**Verification:** `bun test server/agents/subagent/__tests__/steering.test.ts`

### Task 4: registry.ts (M, ~100 lines)

**Description:** Capability-based subagent catalog for runtime discovery.

**Acceptance criteria:**
- [ ] `SubagentRegistration` interface: `{ id, name, description, capabilities[], createSpawnInput() }`
- [ ] `SubagentRegistry` class:
  - `register(spec)` — register subagent by capability tags
  - `findByCapability(query)` — text match against name, description, capabilities
  - `get(id)` / `getAll()` / `remove(id)` — CRUD
  - `spawnFromRegistry(registryId, spawner, input)` — spawn registered agent via SubagentSpawner
  - `getStats()` / `health()` — project convention
  - `export()` / `import(data)` — project convention
- [ ] Seed registrations: 3+ sample domain subagents (financial_analyst, security_auditor, qa_tester)
- [ ] `findByCapability("financial")` returns matching registrations
- [ ] `spawnFromRegistry("financial_analyst", spawner, { task: "Analyze Q3" })` spawns via SubagentSpawner

**Verification:** Write and run `server/agents/subagent/__tests__/registry.test.ts` — 15+ tests

## Implementation Order (dependency chain)

```
config.ts → spawn.ts → steering.ts → registry.ts
```

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Test interface assumptions wrong | Med | Read tests twice before implementation; ask Boss if unclear |
| Orphan reaper timing flakiness | Low | Use fake timers or generous timeouts in tests |
| Registry capability matching too naive | Low | Start with simple string/fuzzy match; upgrade to semantic if needed |

## Open Questions

- Default values for `DEFAULT_MAX_DEPTH`, `DEFAULT_SPAWN_TIMEOUT_MS`, `DEFAULT_ORPHAN_TTL_MS` — tests reference them but don't assert specific values. What should they be? (Suggestion: 5, 30000, 30000 — matching config reference from THREE_REPOS_IMPRESSED_ME.md)
