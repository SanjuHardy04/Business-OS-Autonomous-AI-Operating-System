# 🧪 AethOS — Complete Testing Memory

> **For:** Boss & AI Agent (JARVIS)
> **Version:** 2.1 (Linux/Bash — Template Format)
> **Source:** docs/TESTING_BLUEPRINT.md (all 20 sections)
> **Purpose:** One file that covers EVERYTHING about testing — no gaps, no missing content
> **Trigger:** Boss says `🧪 run daily tests`

---

## 📖 TABLE OF CONTENTS

### 🚀 PART 0: QUICK START
- [0.1 Intro + Trigger Commands](#01-🎯-intro--trigger-commands)
- [0.2 Foundation Library Tests (3 Files)](#02-🏗️-foundation-library-tests-3-files)
- [0.3 Testing Pyramid + Targets](#03-🧱-testing-pyramid--targets)
- [0.4 Quick Reference Card](#04-📋-quick-reference-card)

### 📋 PART 1: TEST CATALOG
- [1.1 Unit Tests — 22 Systems Checklist](#11-🧪-unit-tests--22-systems-checklist)
- [1.2 Integration Tests — 10 Pairs](#12-🔗-integration-tests--10-pairs)
- [1.3 API Tests — 27 Routes Checklist](#13-🌐-api-tests--27-routes-checklist)
- [1.4 Frontend Tests — Priority Components](#14-🖥️-frontend-tests--priority-components)
- [1.5 E2E Tests — 20 Flows](#15-🏃-e2e-tests--20-flows)
- [1.6 Security Tests — 100+ Checks](#16-🔒-security-tests--100-checks)
- [1.7 Performance Tests — 16 Baselines](#17-⚡-performance-tests--16-baselines)
- [1.8 Edge Case Tests — 10 Universal + 22 System-Specific](#18-🌀-edge-case-tests)
- [1.9 Mutation Tests — 80%+ Target](#19-🧬-mutation-tests)

### 📊 PART 2: SCENARIOS & DESIGN
- [2.1 Best Case & Worst Case — 22 Systems](#21-📊-best-case--worst-case-scenarios-for-22-systems)
- [2.2 Per-Feature Checklist — 10 Steps](#22-✅-per-feature-checklist)

### 🤖 PART 3: AI EXECUTION
- [3.1 AI Agent Auto-Test — 6-Step Loop](#31-🤖-ai-agent-auto-test)
- [3.2 Full Commands — 10 with Expected Output](#32-🧹-full-commands-with-expected-output)

### ✅ PART 4: PRODUCTION READINESS
- [4.1 Production Readiness — 10 Gates](#41-🏭-production-readiness-gate)

### 🛠️ PART 5: TOOLS & SECURITY
- [5.1 Tools Reference — 11 Tools + Install Order](#51-🔧-tools-reference)
- [5.2 No Source Code Leakage](#52-🔒-no-source-code-leakage)

### 📁 PART 6: LOGGING
- [6.1 Test Logging & Reports](#61-📁-test-logging--reports)

### 🐛 PART 7: BUG TRACKING
- [7.1 Bug Tracking & Reporting](#71-🐛-bug-tracking--reporting)

### 🏁 FINAL SUMMARY

---

## 🚀 PART 0: QUICK START

---

### 0.1 🎯 Intro + Trigger Commands

AethOS = Spaceship 🚀. Testing = Checking every bolt before Mars.

**Testing = checking homework before submitting:**
- All answers right? → Unit Tests
- Paragraphs connect? → Integration Tests
- Teacher gets right paper? → API Tests
- Final page looks neat? → Frontend Tests
- Solved whole problem? → E2E Tests
- Hid from cheaters? → Security Tests
- Finish in time? → Performance Tests
- Weird question? → Edge Cases

#### 🚀 Trigger Commands (Linux/WSL Bash)

| Boss Says | What AI Does | How AI Runs It |
|-----------|-------------|----------------|
| `🧪 run daily tests` | ALL checks + save log + bug report | `bun test server/lib/__tests__/ && bun test && npx tsc --noEmit && npm run build` then save report to `test-logs/` |
| `🧪 run daily tests` | Same as above | Same as above |
| `test feature [name]` | Tests one specific system | `bun test server/[name]/` |
| `test security` | Only security tests | `bun test server/__tests__/security/` |
| `test performance` | Only benchmarks | `bun test --filter "benchmark"` or `bun test */__tests__/benchmark*` |
| `show test logs` | Lists all past test reports | `ls -1t test-logs/*.md` |
| `show bug report` | Lists all tracked bugs | `node -e "const b=require('./test-logs/bugs.json');b.filter(x=>x.status==='open').forEach(x=>console.log(x.id,x.title))"` |
| `production gate` | Full suite + security + perf + edge cases + mutation + bug audit | `bun test && npx tsc --noEmit && npm run build && bun test */__tests__/benchmark* && bun test server/__tests__/security/ && npx stryker run` then save + bug audit |

---

### 0.2 🏗️ Foundation Library Tests (3 Files)

**Files:** `server/lib/ApiError.ts`, `server/lib/BaseFileStore.ts`, `server/lib/BaseRouter.ts`

**Tests:** `server/lib/__tests__/BaseFileStore.test.ts` (11 tests), `server/lib/__tests__/BaseRouter.test.ts` (18 tests)

**Purpose:** Fix 330 of 469 bugs at root cause — consistent error handling, atomic file stores, route handler safety.

**Run them:** `bun test server/lib/__tests__/`

**ApiError (server/lib/ApiError.ts)**
- Custom error class with statusCode, code, details
- Static factories: notFound, badRequest, validationFailed, unauthorized, forbidden, conflict, internal
- `toResponse()` for consistent JSON error shape
- `fromError()` wraps any error into ApiError

**BaseFileStore (server/lib/BaseFileStore.ts)**
- Abstract generic class: extend with a domain name + file name
- Atomic writes: `.tmp` → fsync → rename → fsync → backup on failure
- Auto backup recovery on corrupt data
- Cache with `invalidateCache()`
- Per-file mutex for async writes via `doWriteWithMutex()`
- `health()`, `reset(archive)` for ops

**BaseRouter (server/lib/BaseRouter.ts)**
- `createHandler(handler)` — wraps route handlers with auto try/catch, auto ApiError → JSON, auto ZodError → 400
- `parseBody(c)` — safe JSON body parsing (returns null on failure)
- `validateBody(c, schema)` — parse + Zod validate in one call
- `safeInt(value, default, min?, max?)` — parseInt with NaN safeguard + clamping
- `paginationParams(c, defaultLimit, maxLimit)` — consistent pagination extractor

**Test Coverage**
- BaseFileStore: happy path, atomic writes (no .tmp left), backup creation, corrupt file recovery, deleted file recovery, cache isolation, cache invalidation, reset archive, 10-way concurrent mutex, health reporting
- BaseRouter: 200 success, ApiError 404/409, ZodError 400, generic Error 500, valid/invalid body validation, invalid JSON, safeInt edge cases, parseBody, paginationParams

---

### 0.3 🧱 Testing Pyramid + Targets

```
            ⬆️
          ⬆️⬆️⬆️
        ⬆️ E2E ⬆️          ← Few tests (5-10), expensive, full app
      ⬆️⬆️⬆️⬆️⬆️⬆️⬆️
    ⬆️ Integration ⬆️      ← Some tests (50-100), medium cost
  ⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️
⬆️ Unit Tests (Most!) ⬆️   ← MANY tests (1000+), cheap, single pieces
⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️
```

#### 🎯 Targets

| Layer | Current | Target | Status |
|-------|---------|--------|--------|
| Unit Tests 🧱 | ~1,170 | 3,000+ | ⚠️ Need more |
| Integration 🤝 | ~0 | 200+ | ❌ Zero |
| Frontend 👁️ | 0 ❌ | 300+ | ❌ Zero |
| E2E 🏃 | 0 ❌ | 20+ | ❌ Zero |
| Security 🔒 | 0 ❌ | 100+ | ❌ Zero |
| Performance ⚡ | 16 | 50+ | ⚠️ Partial |
| Edge Case 🌌 | ~50 | 500+ | ⚠️ Partial |
| Mutation 🧬 | 0 ❌ | Run regularly | ❌ Zero |

---

### 0.4 📋 Quick Reference Card

#### 6 Most Important Commands

```bash
# 1. Run ALL tests
bun test

# 2. Test one file
bun test server/__tests__/keystore.test.ts

# 3. TypeScript check
npx tsc --noEmit

# 4. Build
npm run build

# 5. Master command (ALL checks + save log)
#    → Copy from Part 3.2 Command #10

# 6. View most recent test log
ls -t test-logs/*.md | head -1 | xargs cat
```

#### When To Test What

| When | What | Why |
|------|------|-----|
| Before every commit | TS check + bun test + save log | Catch early |
| After adding a function | bun test + add new tests | Verify works |
| After adding an API route | bun test routes/ | Verify endpoint |
| After adding UI | Add Vitest tests | Verify renders |
| Before deploying | ALL 10 Production Gates | Safety first |
| Weekly | bun test --coverage | Track coverage |
| Monthly | Stryker mutation + k6 load | Full audit |

#### Naming Conventions

```
Unit:       subsystem/__tests__/engine.test.ts
Integration: subsystem/__tests__/integration.test.ts
API:         subsystem/__tests__/routes.test.ts
Benchmark:   subsystem/__tests__/benchmark.test.ts
Security:    __tests__/security/fortress.test.ts
Frontend:    src/components/__tests__/ComponentName.test.tsx
E2E:         e2e/flows/flow-name.spec.ts
```

#### File Structure Needed

```
server/__tests__/security/
  fortress.test.ts          ← ADD (CRITICAL)
  auth.test.ts              ← ADD

src/components/__tests__/
  MissionControl.test.tsx   ← ADD
  Settings.test.tsx         ← ADD
  ApprovalSystem.test.tsx   ← ADD
  ...

e2e/flows/
  health.test.ts            ← ADD
  auth.test.ts              ← ADD
  backup.test.ts            ← ADD
  playwright.config.ts      ← ADD

.opencode/
  TESTING_MEMORY.md         ← THIS FILE ✅

test-logs/                  ← AUTO-CREATED
  test-report-2026-07-09_*.md

everyday-project-testing-log.md  ← DAILY SUMMARY
```

---

## 📋 PART 1: TEST CATALOG

---

### 1.1 🧪 Unit Tests — 22 Systems Checklist

**Tool:** `bun:test` ✅ already installed
**Location:** `server/subsystem-name/__tests__/engine.test.ts`

#### 📐 Code Pattern (Copy This)

```typescript
import { describe, test, expect, beforeAll, vi } from 'bun:test';
import { myFunction } from '../myModule';

vi.mock('../database', () => ({
  query: vi.fn(() => [{ id: 1, name: 'test' }]),
}));

function makeTestData(overrides = {}) {
  return { id: 'default', name: 'default', ...overrides };
}

describe('MyFunction', () => {
  test('✅ happy path', () => {
    const r = myFunction(makeTestData());
    expect(r.success).toBe(true);
  });
  test('❌ sad path', () => {
    const r = myFunction(null);
    expect(r.success).toBe(false);
  });
  test('🌀 edge case', () => {
    const r = myFunction(makeTestData({ value: 999999 }));
    expect(r.error).toBeUndefined();
  });
});
```

#### ✅ What EVERY Unit Test Must Check

| Check | Why |
|-------|-----|
| ✅ Happy Path | Works when nothing is wrong |
| ❌ Sad Path | Fails gracefully |
| 🌀 Edge Case | Handles weird inputs |
| 📏 Boundaries | Respects limits |
| 🔀 State Change | Doesn't leak state |
| ⏱️ Idempotency | Predictable (call 10x = same result) |
| 🔐 Auth | Unauthorized → blocked |

#### 📋 ALL 22 Systems

| # | System | File | Tests | Action Needed |
|---|--------|------|-------|--------------|
| 1 | Data Sovereignty | server/config.ts | 23 ✅ | Add path traversal, encoding edge cases |
| 2 | Settings Hub | server/routes/config.ts | 0 ❌ | **CRITICAL** — add route tests |
| 3 | Backup | server/backup.ts | 25 ✅ | Add corruption, partial write, disk full |
| 4 | SOP Engine | server/sop/engine.ts | 35 ✅ | Add concurrent execution, infinite loop |
| 5 | Governance | server/governance/ | 41 ✅ | Add role escalation, race condition |
| 6 | Priority | server/priority/ | 38 ✅ | Add tie-breaking, overflow |
| 7 | Event System | server/events/ | 25 ✅ | Add DLQ full, subscriber crash |
| 8 | Dashboard | server/dashboard/ | 35 ✅ | Add stale data, empty state |
| 9 | Policy Engine | server/policy/ | 20 ✅ | Add all 73 policies evaluated |
| 10 | Approval | server/approval/ | 24 ✅ | Add timeout, double-approve |
| 11 | Trust | server/trust/ | 50 ✅ | Add yoyo-lock, freeze boundary |
| 12 | Accountability | server/accountability/ | 69 ✅ | Add all 6 anomaly types |
| 13 | Growth/Psyche | server/growth/ | 35 ✅ | Add negative growth, zero milestone |
| 14 | Knowledge | server/knowledge/ | 71 ✅ | Add large payload, empty search |
| 15 | Cost Optimization | server/ai/ | 79 ✅ | Add all 5 layers boundary |
| 16 | Sandbox | server/sandbox/ | 39 ✅ | Add all 7 safety checks |
| 17 | Hallucination | server/hallucination/ | 29 ✅ | Add all intent types, pipeline fail |
| 18 | Model Lab | server/ai/lab/ | 60 ✅ | Add all drift types, freeze |
| 19 | Memory | server/memory/ | 72 ✅ | Add full, corruption, concurrent |
| 20 | Observability | server/observability/ | 159 ✅ | Add OTel down, WAL full |
| 21 | OTel Integration | (in #20) | ✅ | Add export failure, retry |
| 22 | Prompts | server/prompts/ | 35 ✅ | Add template injection, cache miss |

#### 🚨 Missing Tests (Zero Coverage)

| Missing | Why Critical |
|---------|-------------|
| ❌ Fortress middleware (fortress.ts) | Core security — 0 tests! |
| ❌ All 27 API route files | Business logic — 0 tests! |
| ❌ Environment validation (env.ts) | Config — 0 tests! |
| ❌ Connection store/scheduler | External data flow — 0 tests! |
| ❌ Journal system (journal.ts) | Data recovery — 0 tests! |
| ❌ AI provider wrappers | Costs money if broken — 0 tests! |

---

### 1.2 🔗 Integration Tests — 10 Pairs

**Tool:** `bun:test` (real deps, not mocked)
**Location:** `server/*/__tests__/integration.test.ts`

#### 📐 Pattern

```typescript
import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import { mkdtempSync, rmSync } from 'fs';

const TEST_DIR = mkdtempSync('/tmp/aethos-test-');
beforeAll(() => {
  process.env.FOUNDER_MASTER_KEY = 'test-key-12345678901234567890123456789012';
});
afterAll(() => { rmSync(TEST_DIR, { recursive: true, force: true }); });

describe('Policy + Approval integration', () => {
  test('Policy blocks → Approval NOT created', async () => { /* ... */ });
  test('Policy warns → Approval IS created (L2)', async () => { /* ... */ });
});
```

#### ✅ All 10 Integration Pairs

| Pair | Test | Priority |
|------|------|----------|
| Fortress → Every API route | Auth passes/blocks correctly | 🔴 |
| Policy → Approval System | Blocked actions don't create approvals | 🔴 |
| Governance → Budget | Over-budget actions blocked | 🟡 |
| Events → Memory | Events stored in episodic memory | 🟡 |
| Trust → Accountability | Trust changes affect accountability | 🟡 |
| Sandbox → Hallucination | Sandbox checks hallucination | 🟡 |
| Backup → Keystore | Backup includes encrypted keys | 🟡 |
| Config → Keystore | Config changes persist | 🟡 |
| Dashboard → All sources | Correct data from all sources | 🟢 |
| Knowledge → Memory | Knowledge uses memory context | 🟢 |

---

### 1.3 🌐 API Tests — 27 Routes Checklist

**Tool:** Hono Test Helper + `bun:test`
**Location:** `server/*/__tests__/routes.test.ts`

#### 📐 Pattern

```typescript
import { describe, test, expect } from 'bun:test';
import app from '../../index';

describe('GET /api/health', () => {
  test('Returns 200', async () => {
    const res = await app.request('/');
    expect(res.status).toBe(200);
    expect(await res.json()).toHaveProperty('status', 'ok');
  });
});

describe('POST /api/policy/evaluate', () => {
  test('401 without auth', async () => {
    const res = await app.request('/api/policy/evaluate', { method: 'POST' });
    expect(res.status).toBe(401);
  });
  test('200 with valid key', async () => {
    const res = await app.request('/api/policy/evaluate', {
      method: 'POST',
      headers: { 'X-Founder-Key': 'test-key-12345678901234567890123456789012' },
      body: JSON.stringify({ agentId: 'a1', action: 'test', context: {} }),
    });
    expect(res.status).toBe(200);
  });
  test('429 after 31 rapid requests', async () => {
    for (let i = 0; i < 30; i++) {
      await app.request('/api/policy/evaluate', { method: 'POST', headers: { 'X-Founder-Key': 'test' } });
    }
    const res = await app.request('/api/policy/evaluate', { method: 'POST', headers: { 'X-Founder-Key': 'test' } });
    expect(res.status).toBe(429);
  });
});
```

#### ✅ ALL 27 Routes

| # | Route | CRUD | Auth | Edge | Action |
|---|-------|------|------|------|--------|
| 1 | /api/agents | ❌ | ❌ | ❌ | ADD |
| 2 | /api/approvals | ❌ | ❌ | ❌ | ADD |
| 3 | /api/logs | ❌ | ❌ | ❌ | ADD |
| 4 | /api/analytics | ❌ | ❌ | ❌ | ADD |
| 5 | /api/config | ❌ | ❌ | ❌ | ADD |
| 6 | /api/sops | ❌ | ❌ | ❌ | ADD |
| 7 | /api/governance | ❌ | ❌ | ❌ | ADD |
| 8 | /api/priority | ❌ | ❌ | ❌ | ADD |
| 9 | /api/events | ❌ | ❌ | ❌ | ADD |
| 10 | /api/dashboard | ❌ | ❌ | ❌ | ADD |
| 11 | /api/policy | ❌ | ❌ | ❌ | ADD |
| 12 | /api/approval-system | ❌ | ❌ | ❌ | ADD |
| 13 | /api/connections | ❌ | ❌ | ❌ | ADD |
| 14 | /api/trust | ❌ | ❌ | ❌ | ADD |
| 15 | /api/growth | ❌ | ❌ | ❌ | ADD |
| 16 | /api/psyche | ❌ | ❌ | ❌ | ADD |
| 17 | /api/influencer | ❌ | ❌ | ❌ | ADD |
| 18 | /api/accountability | ❌ | ❌ | ❌ | ADD |
| 19 | /api/knowledge | ❌ | ❌ | ❌ | ADD |
| 20 | /api/ai-cost | ❌ | ❌ | ❌ | ADD |
| 21 | /api/memory | ❌ | ❌ | ❌ | ADD |
| 22 | /api/sandbox | ❌ | ❌ | ❌ | ADD |
| 23 | /api/hallucination | ❌ | ❌ | ❌ | ADD |
| 24 | /api/lab | ❌ | ❌ | ❌ | ADD |
| 25 | /api/observability | ✅ | ✅ | ❌ | ADD edge |
| 26 | /api/prompts | ❌ | ❌ | ❌ | ADD |
| 27 | / (health) | ❌ | ❌ | ❌ | ADD |

---

### 1.4 🖥️ Frontend Tests — Priority Components

**Tool:** Vitest + @testing-library/react (need to install)
**Location:** `src/components/__tests__/ComponentName.test.tsx`

#### 📐 Pattern

```typescript
import { describe, test, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import MyComponent from '../MyComponent';

describe('MyComponent', () => {
  test('renders with defaults', () => {
    render(<MyComponent />);
    expect(screen.getByText('Hello')).toBeTruthy();
  });
  test('button click triggers callback', () => {
    let clicked = false;
    render(<MyComponent onClick={() => { clicked = true; }} />);
    fireEvent.click(screen.getByRole('button'));
    expect(clicked).toBe(true);
  });
  test('shows loading state', () => {
    render(<MyComponent loading={true} />);
    expect(screen.getByTestId('skeleton')).toBeTruthy();
  });
  test('shows error state', () => {
    render(<MyComponent error="Broke" />);
    expect(screen.getByText('Broke')).toBeTruthy();
  });
});
```

#### 🚨 Frontend = ZERO Tests ❌

| Component | Tests Needed | Priority |
|-----------|-------------|----------|
| MissionControl.tsx | 15+ | 🔴 |
| Settings.tsx (1179 lines!) | 20+ | 🔴 |
| ApprovalSystem.tsx | 15+ | 🔴 |
| PolicyEngine.tsx | 15+ | 🔴 |
| ErrorBoundary.tsx | 5+ | 🔴 |
| Sidebar.tsx | 10+ | 🔴 |
| api/client.ts (762 lines) | 30+ | 🔴 |
| ALL 18 Dashboard widgets | 5 each | 🟡 |
| Each Modal component | 10+ | 🟡 |

---

### 1.5 🏃 E2E Tests — 20 Flows

**Tool:** Playwright (need to install)
**Location:** `e2e/flows/`

#### ✅ 10 Core Flows (Minimum Viable)

| # | Flow | Steps | Proves |
|---|------|-------|--------|
| 1 | Health check | Load page → See dashboard | App starts |
| 2 | Auth flow | Invalid key → 401 | Security works |
| 3 | Settings CRUD | Open → Change → Save → Reload → See change | Config persists |
| 4 | Policy eval | Enter action → See block/warn | Business rules work |
| 5 | Approval flow | Trigger → See queue → Approve → See approved | Governance works |
| 6 | Key management | Add key → Stored → Use → Works | Keystore works |
| 7 | Backup flow | Create → List → Restore → Data intact | Recovery works |
| 8 | Dashboard load | All widgets load → No errors | Dashboard works |
| 9 | Knowledge search | Search → See results → Click | Knowledge works |
| 10 | Sandbox run | Create exp → Run → See results | Sandbox works |

---

### 1.6 🔒 Security Tests — 100+ Checks

**Tool:** `bun:test` + OWASP ZAP (optional)
**Location:** `server/__tests__/security/`

#### 🔴🔥 Fortress Middleware (12 Tests — ALL NEED TO ADD)

| # | Test | Expect | Priority |
|---|------|--------|----------|
| 1 | No founder key → | 401 | 🔴 |
| 2 | Wrong founder key → | 401 | 🔴 |
| 3 | Empty founder key → | 401 | 🔴 |
| 4 | Wrong-length key → | 401 | 🔴 (timing attack) |
| 5 | 31 requests in 60s → | 429 | 🔴 |
| 6 | Rate limit → 1hr ban | Auto-ban | 🔴 |
| 7 | Blocked IP → | 403 | 🔴 |
| 8 | Invalid HMAC signature → | 401 | 🔴 |
| 9 | Expired timestamp → | 401 | 🔴 (replay) |
| 10 | Different IP in header → | 403 | 🔴 (spoofing) |
| 11 | No CORS → | Blocked | 🟡 |
| 12 | Path traversal → | 400 | 🔴 |

#### 🔴 Keystore Tests

| Test | Expect |
|------|--------|
| Encrypted key ≠ original key | AES-256-GCM works |
| Corrupted store → no crash | Handles corruption |
| Can't read file → graceful | Permission errors |
| Key only in memory → no leak | Memory safety |

#### 🔴 Input Validation

| Test | Priority |
|------|----------|
| SQL injection in ALL string inputs | 🔴 |
| XSS in ALL rendered outputs | 🔴 |
| Prototype pollution in JSON | 🔴 |
| Very large payloads (100MB) | 🔴 |
| Very deep nested JSON | 🔴 |
| Unicode/Emoji injection | 🟡 |
| Null bytes in strings | 🔴 |

#### 🟡 Session/Auth

| Test | Priority |
|------|----------|
| No auth on ANY endpoint | 🔴 |
| Auth header injection | 🟡 |
| Timing attack on key compare | 🟡 |
| Rate limit bypass (IP rotation) | 🟡 |

---

### 1.7 ⚡ Performance Tests — 16 Baselines

**Tool:** `bun:test` (benchmark) + k6 (load) + Lighthouse (frontend)
**Location:** `server/*/__tests__/benchmark.test.ts`

#### 📐 Pattern

```typescript
import { describe, test, expect } from 'bun:test';

describe('Performance — Keystore', () => {
  test('1000 writes under 2s', () => {
    const start = performance.now();
    for (let i = 0; i < 1000; i++) setProviderKey(`key-${i}`, 'x'.repeat(100));
    expect(performance.now() - start).toBeLessThan(2000);
  });
});
```

#### 📊 Baselines

| # | Test | Target | Status |
|---|------|--------|--------|
| 1 | 1000 keystore writes | < 2s | ❌ Unknown |
| 2 | 1000 working memory writes | < 5s | ✅ Tested |
| 3 | 100 episodic writes | < 3s | ✅ Tested |
| 4 | 500 semantic facts | < 3s | ✅ Tested |
| 5 | 10K log writes | < 5s | ✅ Tested |
| 6 | 10K cost entries | < 5s | ✅ Tested |
| 7 | 10K metric requests | < 5s | ✅ Tested |
| 8 | Policy eval (73 policies) | < 100ms | ❌ Unknown |
| 9 | Dashboard aggregate | < 500ms | ❌ Unknown |
| 10 | Knowledge search | < 200ms | ❌ Unknown |
| 11 | Approval check | < 100ms | ❌ Unknown |
| 12 | Sandbox validation | < 50ms | ❌ Unknown |
| 13 | Hallucination check | < 200ms | ❌ Unknown |
| 14 | Memory query | < 100ms | ❌ Unknown |
| 15 | Frontend page load | < 2s | ❌ Unknown |
| 16 | First paint (FCP) | < 1s | ❌ Unknown |

---

### 1.8 🌀 Edge Case Tests

#### 10 Universal Edge Cases (Every Function)

| # | Case | Example |
|---|------|---------|
| 1 | Empty | `""`, `[]`, `{}` |
| 2 | Zero | `0`, `0.0`, `-0` |
| 3 | Null/Undefined | `null`, `undefined` |
| 4 | Max Length | 10,000 char string |
| 5 | Max Number | Number.MAX_SAFE_INTEGER |
| 6 | Duplicate | Same data twice |
| 7 | Race Condition | 2 requests at once |
| 8 | Special Chars | `!@#$%^&*()_+` |
| 9 | Unicode | `你好`, `😀` |
| 10 | Deep Nesting | 100-level JSON |

#### 22 System-Specific Edge Cases

| System | Edge Case | Should |
|--------|-----------|--------|
| Fortress | IPv6 IP format | Work correctly |
| Fortress | 1000 unique IPs hitting rate limiter | Not OOM, LRU cleanup |
| Fortress | 32-char vs 64-char key | Both work |
| Keystore | Corrupted master.key | Regenerate, no crash |
| Keystore | Wrong file permissions | Log warning, no crash |
| Backup | Disk full during backup | Clean error, rollback |
| Backup | Corrupted backup file | Verification fails, alert |
| Backup | Restore to different version | Migration check |
| SOP | Infinite loop (A→B→A) | Max step limit, kill |
| SOP | 1000 SOPs scheduled same time | Queue, no crash |
| Governance | User has EVERY role | Most permissive wins |
| Governance | User has NO role | Default deny |
| Priority | ALL same priority | Stable sort |
| Priority | Score is NaN | Treat as lowest |
| Events | 1M events in queue | Throttle, no OOM |
| Events | DLQ has 100K messages | Process slowly |
| Dashboard | ALL 18 widgets error | Error state each |
| Dashboard | Widget takes 30s | Timeout, skip |
| Policy | ALL 73 policies match | All applied, highest first |
| Policy | Self-referencing policy | Circular detection |
| Approval | Same request twice | Idempotent, reject dup |
| Approval | Stale 1-week | Auto-escalate/reject |
| Trust | Oscillates L2↔L3 | Yoyo-lock |
| Trust | All agents L5 | Still works |
| Accountability | Score < 0 | Clamp at 0 |
| Accountability | Score > 10 | Clamp at 10 |
| Growth | Negative revenue | Treat as zero |
| Growth | $0 valuation target | Prevent div/0 |
| Knowledge | 10K search results | Paginate |
| Knowledge | Embedding API down | BM25 fallback |
| Cost | Budget = 0 | Zero-cost ops only |
| Cost | All 5 layers trigger | Compose, not conflict |
| Sandbox | 100 experiments/sec | Flood detection |
| Sandbox | 0% lift predicted | Accept (null hypothesis) |
| Hallucination | Every sentence flagged | Escalate agent |
| Hallucination | Pipeline crash step 2 | Partial results |
| Memory | Working memory has 0 items | Empty state |
| Memory | 1M semantic facts | Paginate |
| Observability | OTel unreachable | Buffer, retry |
| Observability | 100K spans/min | Sample 10% |
| Prompts | Missing template variable | Default/warning |
| Prompts | 1000 versions | Archive old |

---

### 1.9 🧬 Mutation Tests

**Tool:** Stryker (need to install)
**Command:** `npx stryker run`

#### How It Works

```
Original:  if (x > 5) return "big";
Mutation:  if (x >= 5) return "big";   ← Changed >
Mutation:  if (x < 5) return "big";    ← Reversed
Mutation:  if (x > 5) return "small";  ← Changed value

✅ Test catches = mutation killed
❌ Test misses = mutation survived (test is weak!)
```

#### 🎯 Targets (80%+)

| System | Target |
|--------|--------|
| Keystore | 90%+ |
| Backup | 85%+ |
| Policy | 85%+ |
| Trust | 80%+ |
| Accountability | 80%+ |
| Knowledge | 85%+ |
| Memory | 80%+ |
| Hallucination | 80%+ |
| Sandbox | 80%+ |
| Governance | 85%+ |

---

## 📊 PART 2: SCENARIOS & DESIGN

---

### 2.1 📊 Best Case & Worst Case Scenarios for 22 Systems

### Best Case ☀️ = Everything perfect. Fast, accurate, happy.
### Worst Case 🌪️ = Everything fails. No crash, no data loss, recovers gracefully.

---

### System 1 — Fortress

| Aspect | Best ✅ | Worst ❌ |
|--------|---------|----------|
| Auth | Key matches → 200 | Brute-force 1M/s → timing-safe blocks |
| Rate Limit | 5/min → all pass | 10K IPs → memory leak risk |
| IP Allowlist | Known IP → 200 | Spoofed X-Forwarded-For |
| HMAC | Correct sig → 200 | Replay attack → timestamp expires |

---

### System 2 — Keystore

| Aspect | Best ✅ | Worst ❌ |
|--------|---------|----------|
| Init | Clean → key created | Wrong perms → secret leak |
| Set | Encrypt + write | fsync fails → OS buffer loss |
| Get | Exists → decrypt | Null bytes → mismatch |
| Delete | Removed | Write during delete → corrupt |
| Persist | Restart → all OK | BOM marker → parse fail → all keys lost |

---

### System 3 — Backup

| Aspect | Best ✅ | Worst ❌ |
|--------|---------|----------|
| Create | All encrypted → verified | 30 min backup → inconsistent snapshot |
| Restore | Full restore | Overwrites newer data → loss |
| Verify | SHA-256 matches | Hash collision (rare) |
| Scheduled | Daily 3am | Runs during peak → slowdown |

---

### System 4 — SOP

| Aspect | Best ✅ | Worst ❌ |
|--------|---------|----------|
| Execution | 10 steps → success | Bug → infinite loop |
| Trigger | Event → runs | Same event 1000x → exhaustion |
| Schedule | 9am → runs at 9am | Scheduled in past → immediate |

---

### System 5 — Governance

| Aspect | Best ✅ | Worst ❌ |
|--------|---------|----------|
| Permissions | Founder all access | Role deleted → permissionless |
| Audit | All logged | 10K limit → oldest deleted |
| Budget | Under → allowed | $0 budget → all blocked |

---

### System 6 — Priority

| Aspect | Best ✅ | Worst ❌ |
|--------|---------|----------|
| Scoring | Clear winner | Tie → non-deterministic |
| Override | Founder → respected | Conflicts with policy |

---

### System 7 — Events

| Aspect | Best ✅ | Worst ❌ |
|--------|---------|----------|
| Publish | All subscribers get it | Publisher crashes before notify |
| Subscribe | Processes + ACK | Subscriber crashes → lost |
| DLQ | Failed → can replay | 10K limit → oldest deleted |

---

### System 8 — Dashboard

| Aspect | Best ✅ | Worst ❌ |
|--------|---------|----------|
| Load | All widgets show data | One widget crashes whole dashboard |
| Refresh | Auto-updates | During interaction → flicker |
| Empty | "No data yet" | 500 → blank screen |

---

### System 9 — Policy

| Aspect | Best ✅ | Worst ❌ |
|--------|---------|----------|
| Evaluation | Passes → allowed | All 73 match → which order? |
| Severity | Critical → blocked | Blocked urgent action |
| Disabled | Skipped | Disable critical path → silent allow |

---

### System 10 — Approval

| Aspect | Best ✅ | Worst ❌ |
|--------|---------|----------|
| Creation | Created → notified | 1000/sec → founder overwhelmed |
| Escalation | Stale → auto | Chain loops → never resolved |
| L3 Decision | Founder approves | Founder on vacation → stuck |

---

### System 11 — Trust

| Aspect | Best ✅ | Worst ❌ |
|--------|---------|----------|
| Promotion | Meets criteria → L5 | Too fast → dangerous |
| Demotion | Violates → demoted | Oscillates → yoyo-lock |
| Freeze | Frozen → no changes | Never expires → stuck forever |

---

### System 12 — Accountability

| Aspect | Best ✅ | Worst ❌ |
|--------|---------|----------|
| Scoring | 10/10 perfect | Zombie agent → 0 |
| Anomalies | None detected | All 6 fire → alert storm |
| Decay | Stale → zero | Before reported → always 0 |

---

### System 13 — Growth/Psyche/Influencer

| Aspect | Best ✅ | Worst ❌ |
|--------|---------|----------|
| Valuation | Growing → $1B | Revenue -50% → negative |
| Milestones | A→B→C | Skip → wrong timeline |
| Influencer | Viral 1000x ROI | Flop → budget wasted |

---

### System 14 — Knowledge

| Aspect | Best ✅ | Worst ❌ |
|--------|---------|----------|
| Search | Top result correct | 10K chars → memory overflow |
| Embeddings | Semantic match | API down → BM25 fallback works |
| Decay | Old → fresh | All decay → empty base |

---

### System 15 — Cost Optimization (5 Layers)

| Aspect | Best ✅ | Worst ❌ |
|--------|---------|----------|
| Smart Tokens | Exact → no waste | Wrong estimate → truncated |
| Model Routing | Simple → cheap 90% | All fail → no fallback |
| Prompt Cache | Repeated → instant | Stale → old data |
| Response Cache | Same → no API | Never invalidates → always same |
| Budget | Under → good | All hit cap → system stops |

---

### System 16 — Sandbox

| Aspect | Best ✅ | Worst ❌ |
|--------|---------|----------|
| Hypothesis | Valid → runs | Control = Variant → invalid |
| Execution | Completes → recorded | 100/s → flood blocks |
| Safety | All 7 pass | Injection → blocked |

---

### System 17 — Hallucination

| Aspect | Best ✅ | Worst ❌ |
|--------|---------|----------|
| Detection | Real → flagged | False positive → good blocked |
| Auto-Tune | Feedback improves | Loop amplifies → all flagged |
| Cost | $0.001/query | Slower than AI response |

---

### System 18 — Model Lab

| Aspect | Best ✅ | Worst ❌ |
|--------|---------|----------|
| Scoring | Clear winner | All identical → no diff |
| Drift | Stable → no drift | False positive → swap to worse |
| Freeze | Bad → frozen | All frozen → no AI |

---

### System 19 — Memory (3-Tier)

| Aspect | Best ✅ | Worst ❌ |
|--------|---------|----------|
| Working | LRU → instant | 1M entries → memory full |
| Episodic | Append → durable | 1GB journal → slow read |
| Semantic | Fast retrieval | 1M facts → slow BM25 |
| Consolidation | High quality facts | 1000 conflicting → which correct? |

---

### System 20 — Observability

| Aspect | Best ✅ | Worst ❌ |
|--------|---------|----------|
| Logging | All logged | 10K/s → disk fills |
| Tracing | All traced → waterfall | 1% sampling → invisible |
| Metrics | Prometheus scrapes | Server down → no monitoring |
| OTel | Exports to Jaeger | Unreachable → memory grows |
| Alerts | Critical → fired | 100/s → alert fatigue |

---

### System 21 — OTel

| Aspect | Best ✅ | Worst ❌ |
|--------|---------|----------|
| Init | SDK initializes | Wrong endpoint → graceful fallback |
| Export | 200 OK | 500 → retry + buffer |

---

### System 22 — Prompts

| Aspect | Best ✅ | Worst ❌ |
|--------|---------|----------|
| Assembly | Template + vars → prompt | Missing var → error? |
| Versioning | New → old preserved | 1000 versions → store size |
| Testing | Expected output | Infinite self-ref → loop |

---

### 2.2 ✅ Per-Feature Checklist

#### The 10-Step "I Just Built Something" Checklist

```
[ ] 1. 🧪 UNIT TESTS for every new function
       → Happy path + sad path + 3 edge cases
[ ] 2. ✅ ALL existing tests still pass
       → Run: bun test
[ ] 3. 🌐 API TESTS for every new endpoint
       → Test: 200 (success), 401 (no auth), 400 (bad input)
[ ] 4. 🖥️ COMPONENT TESTS for every new UI
       → Test: renders, loading, error, empty states
[ ] 5. 🔒 SECURITY check done
       → No secrets in code, auth enforced, inputs validated
[ ] 6. 📏 EDGE CASES covered
       → Empty, null, max, min, special chars, duplicates
[ ] 7. 📊 BEST/WORST CASE checked
       → What's the best? Worst?
[ ] 8. ⚡ PERFORMANCE check
       → New feature doesn't slow the rest
[ ] 9. 📘 AI can auto-test
       → No manual steps needed
[ ] 10. ✅ PRODUCTION READY
       → All checks pass, no warnings, no errors
```

#### Example — Building System #23 (Kill Switch)

**Unit Tests** (server/kill-switch/__tests__/engine.test.ts):
- ✅ Activate → all agents pause
- ✅ Deactivate → agents resume
- ❌ Unauthorized → blocked
- 🌀 Activate twice → idempotent
- 🌀 Deactivate when deactivated → no error
- 🌌 Global pause + lockdown → lockdown wins

**API Tests** (server/kill-switch/__tests__/routes.test.ts):
- ✅ POST /api/kill-switch/activate with auth → 200
- ❌ POST /api/kill-switch/activate without auth → 401
- ✅ POST /api/kill-switch/deactivate → 200
- ✅ GET /api/kill-switch/status → current state

**Edge Cases:**
- Activated + power out → persistent on restart?
- Activated 30 days → auto-deactivate?
- 100 agents activate simultaneously → only first succeeds

**Security:**
- Demoted agent activate? NO
- L1 agent read status? YES (read-only)

---

## 🤖 PART 3: AI EXECUTION

---

### 3.1 🤖 AI Agent Auto-Test

#### The Testing Loop

```
Boss: "🧪 run daily tests"
  ↓
Step 1: IDENTIFY what tests to run
Step 2: RUN unit tests → bun test
Step 3: RUN integration → bun test --coverage
Step 4: RUN security → bun test security/
Step 5: CHECK frontend → npm run build + TS check
Step 6: RUN any new tests for new features
Step 7: SAVE detailed test log → test-logs/
Step 8: REPORT results
Step 9: FIX any failures → re-run → confirm ALL pass
Step 10: REPORT final to Boss
```

#### The Exact Prompt for Any AI

```
You are JARVIS, testing AethOS.

STEP 1: Run "bun test" → ALL unit tests pass.
STEP 2: If any FAIL → read error, fix code, re-run until ALL pass.
STEP 3: Run "bun test --coverage" → check coverage.
STEP 4: Run "npx tsc --noEmit" → check TypeScript.
STEP 5: Fix any TS errors.
STEP 6: Check which system was modified. Verify:
   - New functions have tests (happy + sad + 3 edge cases)
   - API endpoints have 200/401/400 tests
   - Error handling for ALL error paths
STEP 7: Run "bun test" AGAIN → confirm everything passes.
STEP 8: SAVE log to test-logs/test-report-{YYYY-MM-DD_HH-mm-ss}.md
   Include: date, time, git branch, git commit, each step PASS/FAIL,
   full errors, coverage, git status
STEP 9: Append summary to everyday-project-testing-log.md
STEP 10: CHECK for bugs (see Part 7). If new bugs found, add to bug report.
STEP 11: Print report:
   { "passed": number, "failed": number, "coverage": "%",
     "tsErrors": number, "newTestsAdded": number,
     "bugsFound": number, "bugsFixed": number,
     "status": "✅ ALL PASS" | "❌ HAS FAILURES" }
```

---

### 3.2 🧹 Full Commands with Expected Output

#### Command 1: Run ALL Tests
```bash
bun test
```
**✅ Expected:**
```
bun test v1.3.x
  1170 pass
  0 fail
  Done in 2.34s.
```
**❌ Failure:**
```
  1158 pass
  12 fail
  FAIL server/__tests__/keystore.test.ts
  ✗ Keystore > init then set then get round-trips correctly
  error: Expected "sk-ant-test123" but got null
```

#### Command 2: Test One System
```bash
bun test server/__tests__/keystore.test.ts
```
**✅ Expected:** `18 pass, 0 fail`

#### Command 3: Coverage
```bash
bun test --coverage
```
**✅ Expected:**
```
-------------|---------|---------|-------------------
File         | % Funcs | % Lines | Uncovered Line #s
keystore.ts  |   100%  |   98.2% | 42-44
```
**🎯 Target:** 80%+ across all files

#### Command 4: TypeScript Check
```bash
npx tsc --noEmit
```
**✅ Expected:** (no output, exit 0)
**❌ Failure:** `error TS2322: Type 'string' not assignable to type 'number'`

#### Command 5: Build Frontend
```bash
npm run build
```
**✅ Expected:** `✓ built in 3.21s`
**❌ Failure:** `✗ Build failed — Cannot find module './NonExistent'`

#### Command 6: Server Health
```bash
curl http://localhost:3001/
```
**✅ Expected:** `{"status":"ok","service":"aethos-api","storage":"memory"}`

#### Command 7: Auth Enforcement
```bash
# Without auth
curl -s http://localhost:3001/api/policy/evaluate -X POST

# With auth
curl -s http://localhost:3001/api/policy/evaluate -X POST \
  -H "X-Founder-Key: your-key" \
  -H "Content-Type: application/json" \
  -d '{"agentId":"a1","action":"test","context":{}}'
```
**✅ Without auth:** `{"error":"Invalid founder key — check FOUNDER_MASTER_KEY and VITE_FOUNDER_KEY match"}`
**✅ With auth:** 200 or valid response

#### Command 8: Rate Limiting
```bash
for i in $(seq 1 31); do
  curl -s -o /dev/null -w "%{http_code} " \
    -H "X-Founder-Key: test" \
    -X POST http://localhost:3001/api/policy/evaluate
done
```
**✅ Expected:** 30x `200` then `429`

#### Command 9: Full Security Scan
```bash
# Check for secret leaks
git secrets --scan

# Check .env files exist
ls -la .env* 2>/dev/null && echo ".env files exist" || echo "No .env files"

# Check keystore file permissions
ls -la server/keystore.ts
```

#### Command 10: Master Command (ALL Checks + Save Log + Append Daily Summary)
```bash
#!/bin/bash
TIMESTAMP=$(date +"%Y-%m-%d_%H-%M-%S")
LOGDIR="test-logs"
mkdir -p "$LOGDIR"
LOGFILE="$LOGDIR/test-report-$TIMESTAMP.md"
DAILY_LOG="everyday-project-testing-log.md"

START_TIME=$(date +%s)

{
  echo "# 🧪 AethOS Test Report"
  echo "Date: $(date +'%Y-%m-%d')"
  echo "Time: $(date +'%H:%M:%S')"
  echo "Timestamp: $TIMESTAMP"
  echo "Git Branch: $(git branch --show-current 2>/dev/null)"
  echo "Git Commit: $(git log --oneline -1 2>/dev/null)"
  echo ""
  echo "---"
  echo ""

  ALL_PASSED=true

  # STEP 1: TS Check
  echo "--- STEP 1/5: TypeScript Check ---"
  if TS_OUT=$(npx tsc --noEmit 2>&1); then
    echo "## ✅ TS Check — PASS"
  else
    echo "## ❌ TS Check — FAIL"
    echo "$TS_OUT"
    ALL_PASSED=false
  fi

  # STEP 2: Build
  echo "--- STEP 2/5: Build Check ---"
  if BUILD_OUT=$(npm run build 2>&1); then
    echo "## ✅ Build — PASS"
  else
    echo "## ❌ Build — FAIL"
    echo "$BUILD_OUT"
    ALL_PASSED=false
  fi

  # STEP 3: Unit Tests
  echo "--- STEP 3/5: Unit Tests ---"
  TEST_OUT=$(bun test 2>&1)
  TEST_EXIT=$?
  if [ $TEST_EXIT -eq 0 ]; then
    PASS_COUNT=$(echo "$TEST_OUT" | grep -o '[0-9]* pass' | head -1)
    echo "## ✅ Tests — PASS (${PASS_COUNT:-all pass})"
  else
    echo "## ❌ Tests — FAIL"
    echo "$TEST_OUT"
    ALL_PASSED=false
  fi

  # STEP 4: Coverage
  echo "--- STEP 4/5: Coverage ---"
  echo "## Coverage"
  bun test --coverage 2>&1

  # STEP 5: Git Status
  echo "--- STEP 5/5: Git Status ---"
  echo "## Git Status"
  git status --short 2>&1

  echo ""
  echo "---"
  echo ""
  echo "## Final Summary"
  if [ "$ALL_PASSED" = true ]; then
    echo "✅ OVERALL: ALL PASSED"
  else
    echo "❌ OVERALL: HAS FAILURES"
  fi
} 2>&1 | tee "$LOGFILE"

END_TIME=$(date +%s)
DURATION=$((END_TIME - START_TIME))

# Append entry to everyday-project-testing-log.md
if [ ! -f "$DAILY_LOG" ]; then
  echo "# 🧪 AethOS — Daily Test Log" > "$DAILY_LOG"
  echo "" >> "$DAILY_LOG"
  echo "| Entry # | Date | Branch | Result | Duration |" >> "$DAILY_LOG"
  echo "|---------|------|--------|--------|----------|" >> "$DAILY_LOG"
fi

ENTRY_NUM=$(tail -n +4 "$DAILY_LOG" 2>/dev/null | grep -c '^|' || echo 0)
ENTRY_NUM=$((ENTRY_NUM + 1))
RESULT_FLAG=$( [ "$ALL_PASSED" = true ] && echo "✅ ALL PASS" || echo "❌ FAILURES" )

echo "| $ENTRY_NUM | $(date +'%Y-%m-%d %H:%M') | $(git branch --show-current 2>/dev/null) | $RESULT_FLAG | ${DURATION}s |" >> "$DAILY_LOG"

echo ""
echo "📁 Full report: $LOGFILE"
echo "📊 Daily log: $DAILY_LOG"
```

---

## ✅ PART 4: PRODUCTION READINESS

---

### 4.1 🏭 Production Readiness Gate

#### 10 Gates to Production

```
Gate  1: ✅ bun test → 0 failures
Gate  2: ✅ Integration tests pass
Gate  3: ✅ API route tests pass (200/401/400 tested)
Gate  4: ✅ npx tsc --noEmit → 0 errors
Gate  5: ✅ npm run build → no errors
Gate  6: ✅ Security tests pass (ALL new endpoints)
Gate  7: ✅ No secrets in code (git diff clean)
Gate  8: ✅ Performance within 2x baseline
Gate  9: ✅ New feature has unit + edge case tests
Gate 10: ✅ Test log saved to test-logs/ folder

🚀 ALL 10 PASS → SHIP TO PRODUCTION
❌ ANY FAIL → FIX BEFORE SHIPPING
```

#### Health Scorecard

| Metric | Target | Measure |
|--------|--------|---------|
| Test Pass Rate | 100% | `bun test` |
| Code Coverage | 80%+ | `bun test --coverage` |
| Mutation Score | 80%+ | `npx stryker run` |
| TS Errors | 0 | `npx tsc --noEmit` |
| Build | Pass | `npm run build` |
| Page Load | < 2s | Lighthouse |
| Critical Vulns | 0 | Snyk scan |
| Performance | Within 2x baseline | Benchmark tests |
| Auth Coverage | 100% endpoints | API route tests |
| Secrets Leaked | 0 | `git secrets` |

---

## 🛠️ PART 5: TOOLS & SECURITY

---

### 5.1 🔧 Tools Reference

#### All 11 Tools

| Tool | For | Install? | Cost |
|------|-----|----------|------|
| Bun Test 🥟 | Unit + Integration + API | Already have ✅ | Free |
| Vitest ⚡ | Frontend component tests | Need to install | Free |
| @testing-library/react 🧪 | React rendering | Need to install | Free |
| Playwright 🎭 | E2E browser tests | Need to install | Free |
| Stryker 🧬 | Mutation testing | Need to install | Free |
| k6 📊 | Load/performance | Need to install | Free |
| OWASP ZAP 🕵️ | Security scanning | Need to install | Free |
| Lighthouse 📈 | Frontend performance | In Chrome ✅ | Free |
| Snyk 🔍 | Dependency vulns | Need to install | Free tier |
| SonarQube 📉 | Code quality | Optional | Free tier |
| Husky 🐶 | Git hooks (test before commit) | Need to install | Free |

#### Install Order

```
1. Bun Test (already have ✅)
2. Vitest + @testing-library/react (frontend)
3. Playwright (E2E)
4. Husky (auto-test before commit)
5. Stryker (mutation)
6. GitHub Actions (CI pipeline)
7. Snyk (dependency scan)
8. k6 (load test)
9. OWASP ZAP (security scan)
10. SonarQube (code quality)
```

---

### 5.2 🔒 No Source Code Leakage

#### ✅ Safe

| Action | Why Safe |
|--------|----------|
| Run bun test locally | Everything on your machine |
| Run Vitest locally | Everything on your machine |
| Run Playwright locally | Everything on your machine |
| Run Stryker locally | Everything on your machine |
| OWASP ZAP against localhost | Scans from outside, no code upload |
| GitHub Actions (private repo) | Encrypted at rest, private |
| Snyk CLI | Only dependency tree, not source |

#### ❌ NOT Safe

| Action | Why Dangerous |
|--------|--------------|
| Upload to random code review site | IP stolen |
| Paste code into ChatGPT/Claude web | IP used for training |
| Cloud testing service with source upload | Read terms carefully |
| Commit secrets to public GitHub | Obviously 😅 |

#### AI Agent Security Rules

- ✅ Never install packages without Boss approval
- ✅ Never send code to external services
- ✅ Run all tests locally (Bun/Vitest)
- ✅ Never commit secrets to git

---

## 📁 PART 6: LOGGING

---

### 6.1 📁 Test Logging & Reports

Every full test run auto-saves to: **`test-logs/test-report-{YYYY-MM-DD_HH-mm-ss}.md`**

Run summary saves to: **`everyday-project-testing-log.md`**

#### What Each Log Contains

```
# 🧪 AethOS Test Report
Date: 2026-07-09
Time: 14:30:00
Timestamp: 2026-07-09_14-30-00
Git Branch: main
Git Commit: abc1234 — "Added kill switch"

───────────────────────────────

## ✅ TS Check — PASS
## ✅ Build — PASS
## ✅ Tests — PASS (1170 pass, 0 fail)
## 📊 Coverage
  keystore.ts  | 100% | 98.2%
## 📦 Git Status
  M server/kill-switch/engine.ts

───────────────────────────────

## 🐛 Bug Report
  No bugs found.

## 🏁 Final Summary
  ✅ — TS
  ✅ — Build
  ✅ — Tests
  ✅ — Coverage
  ✅ OVERALL: ALL PASSED
```

#### View Logs (Linux/WSL Bash)

```bash
# List all (newest first)
ls -1t test-logs/*.md

# Read latest
ls -t test-logs/*.md | head -1 | xargs cat

# Search for FAIL
grep -l "FAIL\|❌" test-logs/*.md

# Count passes
grep -c "ALL PASSED" test-logs/*.md

# View daily summary
cat everyday-project-testing-log.md
```

#### Clean Up Old Logs

```bash
# Delete >30 days old
find test-logs/ -name "*.md" -mtime +30 -delete

# Keep last 10
ls -t test-logs/*.md | tail -n +11 | xargs rm -f
```

---

## 🐛 PART 7: BUG TRACKING

---

### 7.1 🐛 Bug Tracking & Reporting

#### Why Track Bugs?
Every test run can find bugs. When a bug is found, it must be **recorded** so it's never forgotten.

#### Bug Report Format

Every test log includes a bug report section. Bugs are recorded in: **`test-logs/bugs.json`**

#### Bug Entry Format

```json
{
  "id": "BUG-001",
  "title": "Fortress middleware allows empty founder key",
  "system": "Fortress Middleware",
  "severity": "critical",
  "status": "open",
  "foundDate": "2026-07-09",
  "foundBy": "bun test server/__tests__/security/fortress.test.ts",
  "expected": "Empty key → 401",
  "actual": "Empty key → 200 (passes through)",
  "rootCause": "verifyMasterKey returns false but middleware continues",
  "fix": "Add if (!verifyMasterKey) return 401 before next()",
  "fixedDate": null,
  "testAdded": false
}
```

#### Bug Severity Levels

| Level | Meaning | Action |
|-------|---------|--------|
| 🔴 Critical | Data loss, security breach, crash | Fix immediately |
| 🟡 High | Wrong behavior, broken feature | Fix before deploy |
| 🟢 Medium | Minor issue, cosmetic | Fix this sprint |
| 🔵 Low | Enhancement, nice-to-have | Backlog |

#### Bug Report Section in Test Log

When AI runs tests, it must add this to every log:

```
## 🐛 Bug Report

### Bugs Found: 2
### Bugs Fixed: 1
### Bugs Remaining: 1

| ID | Title | Severity | Status |
|----|-------|----------|--------|
| BUG-001 | Fortress allows empty key | 🔴 Critical | ❌ Open |
| BUG-002 | Typo in Settings.tsx label | 🔵 Low | ✅ Fixed |

### Open Bugs Detail

#### BUG-001: Fortress allows empty founder key
- **System:** Fortress Middleware
- **Found:** 2026-07-09
- **Expected:** Empty key → 401
- **Actual:** Empty key → 200
- **Root Cause:** verifyMasterKey returns false but middleware doesn't stop
- **Fix:** Add `if (!verifyMasterKey(key)) return c.json(..., 401)` before `next()`
```

#### Commands for Bug Tracking (Linux/WSL Bash)

```bash
# View all open bugs
node -e "const b=require('./test-logs/bugs.json');b.filter(x=>x.status==='open').forEach(x=>console.log(x.id,x.title,x.severity))"

# Count bugs by severity
node -e "const b=require('./test-logs/bugs.json');const g=b.reduce((a,x)=>{a[x.severity]=(a[x.severity]||0)+1;return a},{});console.log(JSON.stringify(g,null,2))"

# Show bugs for a specific system
node -e "const b=require('./test-logs/bugs.json');b.filter(x=>x.system==='Fortress Middleware').forEach(x=>console.log(x.id,x.title))"
```

#### Bug Tracking Integration with Test Run

When AI runs the full test suite:

1. **Before tests:** Load existing bugs from `test-logs/bugs.json`
2. **During tests:** If any test FAILS, create a bug entry:
   - Extract error message
   - Determine system/component
   - Assign severity based on error type
   - Record expected vs actual behavior
3. **After fix:** Update bug status to "fixed" + set `fixedDate` + `testAdded: true`
4. **In report:** Show:
   - Total bugs found this run
   - Total bugs fixed this run
   - Total bugs remaining (open)
   - Detailed table of each bug

#### Bug Lifecycle

```
Found → Open (recorded in bugs.json)
  ↓
Investigating (AI reads error + code)
  ↓
Fix Applied (AI fixes the code)
  ↓
Re-test (AI re-runs the failing test)
  ↓
Passes? → Fixed (status = "fixed", fixedDate set)
Fails? → Still Open (try different fix)
  ↓
Test Added (AI adds regression test to prevent reoccurrence)
```

---

## 🏁 FINAL SUMMARY

### ✅ What We Have
- **29 foundation lib tests** (ApiError, BaseFileStore, BaseRouter — preventive, catches bugs before they're written)
- 1,170+ unit tests across 22 systems
- 16 benchmark tests
- 5 auth tests for observability
- bun:test + vi.mock patterns
- Auto test-logging to test-logs/ folder
- Bug tracking system
- Master command for full suite + report
- Daily summary in everyday-project-testing-log.md

### 🚧 What We MUST Build

| Priority | What | Why |
|----------|------|-----|
| 🔴🔥 IMMEDIATE | Fortress middleware tests | Core security = 0 tests |
| 🔴🔥 IMMEDIATE | API route tests (ALL 27) | Business logic = 0 tests |
| 🔴🔥 IMMEDIATE | Frontend tests (Vitest + RTL) | UI = 0 tests |
| 🟡 HIGH | 500+ edge case scenarios | Weird inputs break things |
| 🟡 HIGH | 20 E2E flows (Playwright) | Full flows untested |
| 🟢 MEDIUM | Mutation tests (Stryker) | Test quality unverified |
| 🟢 MEDIUM | Load tests (k6) | System limits unknown |

### 🥇 Golden Rule
> **If you didn't test it, it doesn't work.**
> **If you didn't test the edge case, it WILL break.**
> **If you didn't test security, you WILL get hacked.**
> **If you found a bug and didn't track it, it will come back.**

---

*End of Testing Memory v2.1 — JARVIS. Reorganized for Linux/WSL bash, all content preserved. Ready, Boss.* 🎯
