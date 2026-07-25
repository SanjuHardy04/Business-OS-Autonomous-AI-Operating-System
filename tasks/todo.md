# TODO: #27 — IRREVERSIBLE ACTION GUARD

## Phase 3 (Build)

### Task 1: Types
- [ ] Define `ActionType`, `GuardStatus`, `ConfirmationType` enums
- [ ] Define `GuardAction`, `GuardStep` Zod schemas
- [ ] Define `IrreversibleGuardConfig` Zod schema with defaults
- [ ] Define static `ACTION_TYPE_DEFINITIONS` map (6 action types)
- [ ] Export `generateGuardId()`, `DEFAULT_CONFIG`
- **Files:** `server/irreversible-guard/types.ts`
- **Verify:** `bun test server/irreversible-guard/__tests__/engine.test.ts`

### Task 2: Engine
- [ ] `IrreversibleActionGuard` class with DI constructor
- [ ] `submitAction()` — creates guard with correct steps for action type
- [ ] `confirm()` — processes a confirmation step, enforces state machine
- [ ] `getStatus()`, `listActions()`, `getStats()`, `deleteAction()`
- [ ] Cooling period enforcement (timestamp comparison)
- [ ] AI integration for `legalAgreement` type via `generate()`
- [ ] JSONL persistence (load on init, flush on changes)
- [ ] Mutex per guard ID
- **Files:** `server/irreversible-guard/engine.ts`
- **Verify:** `bun test server/irreversible-guard/__tests__/engine.test.ts`

### Task 3: Routes
- [ ] `POST /` — submit action (returns guard with ID)
- [ ] `POST /:id/confirm` — confirm step (body: { confirmationType, value? })
- [ ] `GET /:id` — get full guard status
- [ ] `GET /` — list actions (limit, offset, status filter)
- [ ] `GET /stats` — summary counts
- **Files:** `server/irreversible-guard/routes.ts`
- **Verify:** `bun test server/irreversible-guard/__tests__/engine.test.ts`

### Task 4: Index + Wiring
- [ ] `initIrreversibleGuard()`, `shutdownIrreversibleGuard()`, `getIrreversibleGuardEngine()`
- [ ] Export `createIrreversibleGuardRoutes`
- [ ] Wire into `server/index.ts`: import, init, route mount, shutdown
- **Files:** `server/irreversible-guard/index.ts`, `server/index.ts`
- **Verify:** `bun test --filter irreversible`

### Task 5: Tests
- [ ] Submit each of 6 action types — verify correct required steps
- [ ] Full approval flow (submit → cool → confirm all → approved)
- [ ] Rejection flow
- [ ] Cooling period enforcement (cannot confirm during cooling)
- [ ] Cooling period expiry (status check after cooling ends)
- [ ] AI legal review (mock generate, verify analysis stored)
- [ ] AI failure fallback (no crash, action remains guarded)
- [ ] Concurrent confirmations (mutex prevents race)
- [ ] JSONL persistence roundtrip
- [ ] Invalid confirmations (wrong step, missing params, already approved)
- [ ] Stats accuracy
- [ ] List with pagination
- **Files:** `server/irreversible-guard/__tests__/engine.test.ts`
- **Verify:** Full test suite passes, zero regressions
