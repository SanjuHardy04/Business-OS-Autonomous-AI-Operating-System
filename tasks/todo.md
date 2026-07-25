# #26 — DEVIL'S ADVOCATE SYSTEM — Todo

> Build order follows dependency chain: Types → Prompts → Engine → Routes → Integration → Polish

## Phase 1: Foundation

### Task 1: Types & Config
**Description:** Define all Zod schemas: DevilsAdvocateRequest, DevilsAdvocateResponse, DecisionRecord, DevilsAdvocateStats, engine config.

**Acceptance criteria:**
- [ ] DevilsAdvocateRequestSchema validates recommendation (string, min 1 char), context (optional), forceAdvocate (optional bool)
- [ ] DevilsAdvocateResponseSchema defines optionA, optionB, counterArguments ([string,string,string]), riskLevel enum, finalRecommendation, wasChallenged, error (optional)
- [ ] DecisionRecordSchema includes all request + response fields plus id, timestamp
- [ ] DevilsAdvocateConfigSchema defines dataDir, maxDecisions, flushIntervalMs, trivialThreshold (default 50), model
- [ ] RiskLevel enum: 'low' | 'medium' | 'high' | 'critical'
- [ ] DEFAULT_CONFIG exported
- [ ] generateDecisionId() function (uuid-like)

**Verification:**
- [ ] 5+ type-level tests pass
- [ ] TS compiles clean with `npx tsc --noEmit`

**Dependencies:** None

**Files likely touched:**
- `server/devils-advocate/types.ts`

**Estimated scope:** Small (1 file)

---

### Task 2: System Prompts
**Description:** Devil's Advocate system prompt that instructs the AI to produce structured counter-arguments. Retry prompt for JSON parse failures.

**Acceptance criteria:**
- [ ] DEVILS_ADVOCATE_SYSTEM_PROMPT exported — instructs AI to return strict JSON with optionA, optionB, counterArguments[3], riskLevel, finalRecommendation
- [ ] DEVILS_ADVOCATE_RETRY_PROMPT exported — stricter prompt for retry on JSON parse failure
- [ ] Both prompts include the exact JSON schema the AI must follow
- [ ] Prompts include the instruction "Respond ONLY with valid JSON, no preamble, no markdown"

**Verification:**
- [ ] Prompts load without error
- [ ] Prompts reference correct field names matching types.ts

**Dependencies:** Task 1 (types)

**Files likely touched:**
- `server/devils-advocate/prompts.ts`

**Estimated scope:** Small (1 file)

---

## Checkpoint: Foundation
- [ ] 5+ tests pass
- [ ] `npx tsc --noEmit` clean
- [ ] Types + prompts ready

---

## Phase 2: Engine

### Task 3: Engine Core
**Description:** DevilsAdvocateEngine class with AI orchestration, JSONL persistence, decision lifecycle, and the exported `challenge()` function.

**Acceptance criteria:**
- [ ] init() loads existing decisions from JSONL
- [ ] challenge(recommendation, context?, options?) — main entry point:
  - [ ] If recommendation length < trivialThreshold and !forceAdvocate → return trivial response (wasChallenged: false, no AI call)
  - [ ] Otherwise, call generate() with DA system prompt + recommendation + context
  - [ ] Parse JSON response; on failure → retry once with retry prompt
  - [ ] On retry failure → return error response (wasChallenged: false, error message)
  - [ ] On success → construct DevilsAdvocateResponse, store DecisionRecord in JSONL
  - [ ] Return DevilsAdvocateResponse
- [ ] getDecision(id) returns single DecisionRecord or null
- [ ] getDecisions(limit?, offset?) returns paginated DecisionRecord[]
- [ ] getStats() returns DevilsAdvocateStats (totalDecisions, challengedCount, riskDistribution)
- [ ] persist is async + periodic flush (5s interval)
- [ ] shutdown() flushes and clears

**Verification:**
- [ ] 10+ engine tests pass (with mocked generate())
- [ ] TS compiles clean

**Dependencies:** Task 1 (types), Task 2 (prompts)

**Files likely touched:**
- `server/devils-advocate/engine.ts`
- `server/devils-advocate/__tests__/engine.test.ts`

**Estimated scope:** Medium (2 files)

---

## Checkpoint: Engine
- [ ] 10+ engine tests pass
- [ ] `npx tsc --noEmit` clean
- [ ] challenge() export works

---

## Phase 3: API + Server Wiring

### Task 4: Hono Routes
**Description:** 4 Hono endpoints at `/api/devils-advocate` for decision challenge, listing, detail, and stats.

**Acceptance criteria:**
- [ ] `POST /api/devils-advocate` — accepts { recommendation, context?, forceAdvocate? }, returns DevilsAdvocateResponse (201)
- [ ] `GET /api/devils-advocate/decisions` — lists recent decisions with optional limit/offset (200)
- [ ] `GET /api/devils-advocate/decisions/:id` — get single decision (200/404)
- [ ] `GET /api/devils-advocate/stats` — returns DevilsAdvocateStats (200)
- [ ] All inputs validated by Zod, errors return 400 with details
- [ ] Non-existent IDs return 404

**Verification:**
- [ ] Route tests pass
- [ ] TS compiles clean

**Dependencies:** Task 3 (engine)

**Files likely touched:**
- `server/devils-advocate/routes.ts`

**Estimated scope:** Small (1 file)

---

### Task 5: Server Integration
**Description:** Wire the module into server/index.ts following the exact pattern of communications-hub and tasks modules.

**Acceptance criteria:**
- [ ] Import in server/index.ts
- [ ] Init engine after bootstrap
- [ ] Mount routes at `/api/devils-advocate`
- [ ] Shutdown hook registered for graceful teardown
- [ ] Module index.ts exports: initDevilsAdvocate, shutdownDevilsAdvocate, getDevilsAdvocateEngine, challenge

**Verification:**
- [ ] Server starts without error
- [ ] `curl POST /api/devils-advocate -d '{"recommendation":"Test decision"}'` returns 201
- [ ] Zero regressions on full server test suite

**Dependencies:** Task 4 (routes)

**Files likely touched:**
- `server/devils-advocate/index.ts`
- `server/index.ts`

**Estimated scope:** Small (2 files)

---

## Checkpoint: API
- [ ] 15+ tests pass
- [ ] Full suite zero regressions
- [ ] TS compiles clean
- [ ] Manual curl verification passes

---

## Phase 4: Polish

### Task 6: Edge Case Hardening
**Description:** Harden edge cases: forceAdvocate flag, trivial bypass threshold, retry logging, concurrent decision handling.

**Acceptance criteria:**
- [ ] forceAdvocate=true bypasses trivial recommendation check
- [ ] trivialThreshold configurable (env/config, default 50 chars)
- [ ] JSON parse failures logged with original AI response (truncated to 500 chars)
- [ ] Concurrent challenge() calls don't corrupt JSONL (per-key mutex pattern)
- [ ] Engine handles empty state (no decisions) gracefully in all methods

**Verification:**
- [ ] 5+ edge case tests pass
- [ ] All acceptance criteria verifiable by test

**Dependencies:** Task 3 (engine)

**Files likely touched:**
- `server/devils-advocate/engine.ts`
- `server/devils-advocate/__tests__/engine.test.ts`

**Estimated scope:** Small (2 files)

---

## Checkpoint: Complete
- [ ] All 6 tasks complete
- [ ] 20+ tests passing
- [ ] Full suite: zero regressions
- [ ] TS compiles clean
- [ ] loop-run-log.md appended
- [ ] STATE.md updated
- [ ] MISSING_FEATURES_TODO.md marked [x] for #26
