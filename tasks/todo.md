# M8 Subagent Registry — Task List

## Phase A: Missing Foundation (Prerequisite)

- [ ] **Task 1: config.ts** — SubagentConfig + resolveConfig() + 4 defaults (~25 lines)
  - Files: `server/agents/subagent/config.ts`
  - Tests: `server/agents/subagent/__tests__/config.test.ts` (3 tests)
  - Verification: `bun test server/agents/subagent/__tests__/config.test.ts`

- [ ] **Task 2: spawn.ts** — SubagentSpawner class + SubagentRecord/SpawnInput/RunResult (~150 lines)
  - Files: `server/agents/subagent/spawn.ts`
  - Tests: `server/agents/subagent/__tests__/spawn.test.ts` (13 tests)
  - Verification: `bun test server/agents/subagent/__tests__/spawn.test.ts`

- [ ] **Task 3: steering.ts** — SubagentSteering + SteeringResult (~80 lines)
  - Files: `server/agents/subagent/steering.ts`
  - Tests: `server/agents/subagent/__tests__/steering.test.ts` (6 tests)
  - Verification: `bun test server/agents/subagent/__tests__/steering.test.ts`

### Checkpoint: Foundation
- [ ] All 22 existing tests pass
- [ ] TypeScript compiles (`bun run build` or `npx tsc --noEmit`)

## Phase B: M8 Registry

- [ ] **Task 4: registry.ts** — SubagentRegistry class (~100 lines)
  - Files: `server/agents/subagent/registry.ts`, `server/agents/subagent/__tests__/registry.test.ts`
  - Tests: 15+ tests
  - Verification: `bun test server/agents/subagent/__tests__/registry.test.ts`

- [ ] **Task 5: barrel exports** — Add subagent exports to `server/agents/index.ts`
  - Verification: imports work in test suite

### Checkpoint: Complete
- [ ] All foundation + M8 tests pass (>37 total)
- [ ] Build succeeds
- [ ] Barrel exports verified
