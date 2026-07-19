# M7: RAG Failure Diagnostics — Task Breakdown

## Phase 1: Foundation

- [ ] **Task 1: Zod schema definitions**
  - Acceptance: All 6 schemas defined with complete Zod validation, typed exports
  - Verify: `bun test` passes
  - Files: `server/agents/advanced/rag-diagnostics.ts` (top section)

- [ ] **Task 2: RagDiagnosticsEngine class**
  - Acceptance: Full engine with 7 detectors, monitor/check/remediate, CRUD, stats/health, export/import, singleton `ragDiagnostics`
  - Verify: `bun test` passes
  - Files: `server/agents/advanced/rag-diagnostics.ts` (engine section)

- [ ] **Task 3: Barrel exports**
  - Acceptance: `ragDiagnostics` + all types exported from `server/agents/index.ts`
  - Verify: `bun test` passes
  - Files: `server/agents/index.ts`

### Checkpoint: Engine
- [ ] `bun test` passes
- [ ] `ragDiagnostics` singleton exports correctly
- [ ] No module resolution errors

## Phase 2: Routes

- [ ] **Task 4: Hono routes**
  - Acceptance: 11 endpoints implemented with Zod validation, error handling, correct HTTP codes
  - Verify: `bun test` passes
  - Files: `server/routes/rag-diagnostics.ts`

- [ ] **Task 5: Route mounting**
  - Acceptance: `app.route('/api/rag-diagnostics', ...)` wired in server index
  - Verify: Server starts without errors
  - Files: `server/index.ts`

### Checkpoint: Routes
- [ ] Server starts cleanly
- [ ] All routes respond as expected

## Phase 3: Tests

- [ ] **Task 6: Full test suite**
  - Acceptance: Schema tests, engine tests (all 7 detectors, CRUD, stats/health, export/import, auto-remediation), edge cases, route tests
  - Verify: All tests pass, no regressions in existing tests
  - Files: `server/agents/advanced/__tests__/rag-diagnostics.test.ts`

### Checkpoint: Complete
- [ ] `bun test` — all pass
- [ ] `git diff` — clean diff reviewed
- [ ] Tracking files updated

## Build Commands
```bash
bun test                    # Run all tests
bun test --preload ./server/agents/advanced/__tests__/rag-diagnostics.test.ts  # Single file
bun run dev                 # Dev server
```
