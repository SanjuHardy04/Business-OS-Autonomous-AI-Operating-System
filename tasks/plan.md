# Implementation Plan: #27 — IRREVERSIBLE ACTION GUARD

## Overview

Build a guard system that prevents catastrophic mistakes by enforcing verification gates before irreversible actions execute. Each action type (mass email, deploy, spend, legal, delete data, fire agent) has custom requirements. Follows the established #25/#26 module pattern.

## Architecture Decisions

1. **Follow #25/#26 pattern** — Engine class with DI, JSONL persistence, singleton lifecycle, Hono routes. Consistent with existing modules.
2. **Static action type definitions** — Guard requirements encoded in a static config map, not hardcoded per-action. Adding new types requires only a config entry.
3. **State machine transitions** — Guard status follows: SUBMITTED → COOLING → AWAITING_CONFIRMATIONS → APPROVED/REJECTED/EXPIRED. Illegal transitions are blocked.
4. **Cooling period via timestamp comparison** — No background timers needed. Check `coolingPeriodEnd` against current time on each operation.
5. **AI only for legal risk** — Only `legalAgreement` type calls `generate()`. Other types have purely procedural guards.

## Task List

### Task 1: Types
- **Files:** `server/irreversible-guard/types.ts`
- **Description:** Define ActionType enum, GuardStatus enum, ConfirmationType enum, GuardAction schema, GuardStep schema, ActionTypeDefinition config map, IrreversibleGuardConfig.
- **Acceptance:** All Zod schemas parse correctly. Static action type definitions have correct steps for each of 6 types.

### Task 2: Engine
- **Files:** `server/irreversible-guard/engine.ts`
- **Description:** IrreversibleActionGuard class with: submitAction(), confirm(), getStatus(), listActions(), getStats(), deleteAction(). JSONL persistence, mutex per ID, cooling period enforcement, AI integration for legal review.
- **Acceptance:** Full lifecycle works. Cooling enforcement works. AI fallback works.

### Task 3: Routes
- **Files:** `server/irreversible-guard/routes.ts`
- **Description:** 5 Hono endpoints: POST /, POST /:id/confirm, GET /:id, GET /, GET /stats. Input validation via Zod schemas.
- **Acceptance:** All endpoints return correct status codes and data shapes.

### Task 4: Index / Wiring
- **Files:** `server/irreversible-guard/index.ts`, `server/index.ts`
- **Description:** Singleton lifecycle (initIrreversibleGuard, shutdownIrreversibleGuard, getIrreversibleGuardEngine). Wire into server/index.ts (import, init on startup, route mount at /api/irreversible-guard, shutdown in shutdown sequence).
- **Acceptance:** Server starts without errors, routes are accessible.

### Task 5: Tests
- **Files:** `server/irreversible-guard/__tests__/engine.test.ts`
- **Description:** Submit all 6 action types, full approval flow, rejection, cooling enforcement, AI integration, concurrent confirmations, persistence roundtrip, listing/stats.
- **Acceptance:** 20+ tests pass, zero regressions.

### Checkpoints
- [x] After Task 1: Types defined, verifying with test script
- [x] After Task 3: Engine + routes functional via manual check
- [x] After Task 4: Server wiring verified
- [x] After Task 5: Full test suite passes, zero regressions

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Cooling period background watcher complexity | Medium | Use timestamp comparison instead of timers — simpler and testable |
| AI legal review prompt quality | Medium | Use existing generate() with structured prompt; test with mock |
| Concurrent confirmations race | Medium | Mutex per guard ID (same pattern as #26) |
| JSONL corruption on crash | Low | Flush on every state change; accept last-N-records loss window |

## Open Questions

None — spec is clear from MISSING_FEATURES_TODO.md and existing patterns.
