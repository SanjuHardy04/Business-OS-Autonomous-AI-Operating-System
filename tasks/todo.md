# K2: Letta Virtual Context Management — Task List

## Phase 1A: Foundation Modules

- [ ] **Task 1: ContextAssembly (`assembly.ts`)**
  - Build `ContextAssembler` class + `ContextMessage` type
  - Verify: `bun test server/agents/context/__tests__/assembly.test.ts`
  - Files: `server/agents/context/assembly.ts`

- [ ] **Task 2: ContextCompressor (`compression.ts`)**
  - Build `ContextCompressor` class (compress + summarize)
  - Verify: `bun test server/agents/context/__tests__/compression.test.ts`
  - Files: `server/agents/context/compression.ts`

- [ ] **Task 3: ContextMaintenance (`maintenance.ts`)**
  - Build `ContextMaintenance` class (pruneByAge, pruneByCount, deduplicate, maintain)
  - Verify: `bun test server/agents/context/__tests__/maintenance.test.ts`
  - Files: `server/agents/context/maintenance.ts`

### Checkpoint: Foundation
- [ ] `bun test server/agents/context/__tests__/assembly.test.ts` ✅
- [ ] `bun test server/agents/context/__tests__/compression.test.ts` ✅
- [ ] `bun test server/agents/context/__tests__/maintenance.test.ts` ✅
- [ ] All 3 suites green before proceeding

## Phase 1B: K2 Orchestrator

- [ ] **Task 4: VirtualContext (`virtual-context.ts`)**
  - Build `VirtualContext` class with Letta-style orchestration (push, getContext, search, swap, maintain, archive, stats)
  - Write `virtual-context.test.ts` covering all public API methods + edge cases
  - Verify: `bun test server/agents/context/`

### Checkpoint: Orchestrator
- [ ] `bun test server/agents/context/` — all 5 suites green

## Phase 1C: Integration

- [ ] **Task 5: Barrel Export (`index.ts`)**
  - Create `server/agents/context/index.ts` re-exporting all 6 modules
  - Wire `VirtualContext` into `server/agents/index.ts`
  - Verify: `bun run build`

### Final Checkpoint
- [ ] `bun test server/agents/context/` ✅ (all 5 suites)
- [ ] `bun run build` ✅
- [ ] CODE_REVIEW.md written and reviewed
- [ ] Tracking files updated (TODO.md, BUILD_STATUS.md, SESSION_CONTEXT.md)
