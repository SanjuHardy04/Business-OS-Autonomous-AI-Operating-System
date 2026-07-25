# Spec: #27 — IRREVERSIBLE ACTION GUARD

## Objective

Prevent catastrophic mistakes by adding verification gates before irreversible actions execute. Each action type has custom guard requirements (confirmations, cooling periods, approvals). The system tracks every guard through its lifecycle and ensures no irreversible action can bypass its required checks.

## Action Types & Guard Requirements

| Action | Risk Level | Requirements |
|--------|-----------|--------------|
| Mass email (10K+ customers) | High | Type confirmation (must type "CONFIRM SEND") |
| Deploy to production | Critical | Desktop confirm + mobile approve (2-factor) |
| Spend > $1K | Medium | 24-hour cooling period + final confirmation |
| Sign legal agreement | Critical | AI risk analysis + flag for human lawyer review |
| Delete customer data | Critical | Three confirmations + backup verification |
| Fire/suspend AI agent | High | Second verification cycle + reason recording |

## Tech Stack

- TypeScript 5, Bun runtime
- Zod for runtime validation
- Hono for HTTP routes
- bun:test + bun:test-mock for testing
- JSONL file persistence (following #25/#26 pattern)
- AI via existing `generate()` from `server/ai/router.ts` (for legal risk analysis only)

## Project Structure

```
server/irreversible-guard/
├── types.ts              # Enums, Zod schemas, config, defaults
├── engine.ts             # IrreversibleActionGuard class
├── routes.ts             # Hono endpoints
├── index.ts              # Singleton lifecycle (init/shutdown/getEngine)
└── __tests__/
    └── engine.test.ts    # All tests
```

Wiring: `server/index.ts` — import `{ initIrreversibleGuard, shutdownIrreversibleGuard }`, mount routes at `/api/irreversible-guard`.

## Architecture Pattern

Follows the established module pattern from #25 (Unit Economics) and #26 (Devil's Advocate):

```
index.ts                    → singleton init/shutdown/getEngine + export routes
  ├── engine.ts             → class with DI, JSONL persistence, mutex, config
  │   ├── types.ts          → Zod schemas, enums, defaults
  │   └── prompts.ts        → AI prompts (legal risk analysis)
  └── routes.ts             → Hono routes, accepts engine instance
```

- **Engine DI:** Constructor accepts optional `{ generate? }` for mockable AI calls in tests.
- **JSONL persistence:** Auto-load on init, periodic flush, manual flush on shutdown.
- **Mutex per guard ID:** Prevents race conditions on concurrent confirmations.

## Core Data Model

### GuardAction
- `id`: string (UUID)
- `actionType`: ActionType enum
- `status`: GuardStatus enum
- `params`: Record<string, unknown> — action-specific parameters (emailContent, deployTarget, amount, contractText, etc.)
- `requiredSteps`: GuardStep[] — the steps that must be completed
- `completedSteps`: CompletedStep[] — steps already done
- `coolingPeriodEnd`: ISO timestamp or null
- `aiAnalysis`: string or null — legal risk analysis result
- `createdAt`, `updatedAt`: ISO timestamps
- `metadata`: Record<string, unknown> — extensible

### GuardStep
- `type`: ConfirmationType enum
- `label`: string — human-readable description
- `required`: boolean — must complete for approval
- `completedAt`: ISO timestamp or null
- `completedBy`: string or null

### ActionType Definition (static config)
- `actionType`: ActionType
- `riskLevel`: 'low' | 'medium' | 'high' | 'critical'
- `steps`: array of required ConfirmationType
- `coolingPeriodMs`: number (0 = no cooling)
- `requiresAiReview`: boolean
- `description`: string

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/irreversible-guard` | Submit action for guarding |
| POST | `/api/irreversible-guard/:id/confirm` | Complete a confirmation step |
| GET | `/api/irreversible-guard/:id` | Get guard status |
| GET | `/api/irreversible-guard` | List actions (paginated, filterable) |
| GET | `/api/irreversible-guard/stats` | Summary statistics |

## Guard Lifecycle

```
SUBMITTED → COOLING (if cooling period) → AWAITING_CONFIRMATIONS → APPROVED
                                                                    → REJECTED
                                                                    → EXPIRED
```

- `SUBMITTED`: Action submitted, cooling timer starts if applicable
- `COOLING`: In cooling period, confirmations cannot be processed
- `AWAITING_CONFIRMATIONS`: All confirmations must be completed
- `APPROVED`: All required steps done, action can proceed
- `REJECTED`: Any confirmation rejected
- `EXPIRED`: Cooling period ran out without action (re-submit required)

## Confirmation Types

| Type | How It Works |
|------|-------------|
| `typeConfirm` | User must type a specific phrase (e.g., "CONFIRM SEND") |
| `desktopConfirm` | Confirm from desktop device |
| `mobileApprove` | Approve from mobile device |
| `lawyerReview` | AI performs legal risk analysis, flags for human review |
| `backupVerify` | Verify backup was created before deletion |
| `reasonRecord` | Record the reason for the action |
| `cooldownWait` | Wait for cooling period to expire |

## AI Integration

Legal agreement review uses existing `generate()` from `server/ai/router.ts`:
- Prompt: Analyze the legal agreement text, flag risky clauses, return structured JSON
- Fallback: If AI call fails, mark as "AI review unavailable" — action still requires human lawyer review
- Only used for `legalAgreement` action type

## Testing Strategy

- Framework: `bun:test` with `mock` module
- Test file: `server/irreversible-guard/__tests__/engine.test.ts`
- Coverage targets: engine core 100%, routes covered via engine integration

### Test Scenarios
- Submit each action type (6 types) — verify correct steps created
- Full approval flow — submit → cool → confirm all → approved
- Rejection flow — submit → reject → status = REJECTED
- Cooling period — verify action cannot be confirmed during cooling
- Cooling period expiry — verify status changes after cooling ends
- Legal AI review — mock generate(), verify analysis stored
- AI failure fallback — verify graceful handling
- Concurrent confirmations — mutex prevents race conditions
- JSONL persistence — save/load roundtrip
- Invalid confirmations — wrong step type for action, missing params
- ID uniqueness — verify no collisions
- GetStats — verify counts correct
- GetStatus — verify full state returned
- ListActions — verify pagination works

## Boundaries

- **Always:** Validate all inputs with Zod. Enforce guard lifecycle state transitions. Run full test suite before marking done.
- **Ask first:** Adding new action types. Changing cooling period durations. Modifying the state machine.
- **Never:** Allow bypassing guards. Allow confirmations during cooling period. Remove audit trail.

## Success Criteria

- [ ] 6 action types defined with correct guard requirements
- [ ] Full lifecycle works: submit → cool → confirm → approve/reject/expire
- [ ] Cooling periods enforced (cannot confirm during cooling)
- [ ] AI legal review integrated with fallback
- [ ] All tests pass (20+), zero regressions
- [ ] TS compiles with zero errors
- [ ] Wired into `server/index.ts` at `/api/irreversible-guard`
