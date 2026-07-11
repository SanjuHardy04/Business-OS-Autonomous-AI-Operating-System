# Build & Bug Fix Checklist

> 🔴 MANDATORY FLOW (per global AGENTS.md): READ THIS FILE + `BUILD_STATUS.md` BEFORE any new build. After EVERY bug fix, auto-update BOTH files. Build code so it passes every checklist item and avoids every Known Bug Pattern — ship correct, not broken-then-fixed.
> Auto-read every session. Before any new build or bug fix, run ALL relevant checks.
> After each fix, update the Known Bug Patterns section with the new pattern found.

---

## 🔴 NEW SYSTEM BUILD CHECKLIST

Before building ANY new system (#53, #64, #141, #146, etc.), verify ALL:

```
☐ Verify bug list is CURRENT — check if issue already fixed before acting
☐ founderOnly auth on EVERY route (global middleware at index.ts:268)
☐ Input validation (Zod — validateBody/parseBody)
☐ Error handling (createHandler or try/catch — no silent crashes)
☐ BaseFileStore for file persistence (not raw fs)
☐ Lazy file path getters (not hardcoded paths — use env override)
☐ In-memory source of truth (no re-read from disk on every write)
☐ Append-mode for logs/history (not overwrite with renameSync)
☐ Idempotency with FIFO eviction (not Set.clear() that loses all keys)
☐ Tests (unit + integration — run after build)
☐ Log in bug-fixing-log.md + mark [x] in bug-fixing-todo.md
```

---

## 🔴 BUG FIX CHECKLIST

```
☐ Verify bug is STILL present — check current code before fixing
☐ Identify root cause (not just symptom)
☐ Check if SAME bug exists in other files/systems — fix ALL, not just one
☐ Apply fix
☐ Run tests (existing suite + manual verify)
☐ Append entry to docs/ops/bug-fixing-log.md
☐ Mark [x] in docs/ops/bug-fixing-todo.md
☐ Update Fixed So Far count in bug-fixing-todo.md header
☐ Add pattern to Known Bug Patterns below (if new type of bug)
```

---

## 🧠 KNOWN BUG PATTERNS (check during every build)

These were found and fixed in P0 fixes. Check for these patterns in new code:

### Auth & Security
- [ ] Routes unprotected (no founderOnly) → global middleware at index.ts:268 covers all /api/*
- [ ] API keys in URL query params (logged by proxies/load balancers) → send via header (`x-goog-api-key`, `x-api-key`, `Authorization: Bearer`)
- [ ] API keys in JSON response body → never echo secrets back; return only non-sensitive metadata
- [ ] No timeout on external AI/HTTP calls → wrap fetch with `AbortSignal.timeout(N)` so hangs abort and throw a clear error (prevents connection exhaustion)
- [ ] Path traversal in file operations (config read/write, backup endpoints) → reject names containing `/`, `\`, `..`, or any non-basename; resolve + contain inside the target dir; return null/reject otherwise
- [ ] Request signature signs a literal placeholder body (e.g. `'TODO'`) → HMAC must cover the ACTUAL request bytes (read `c.req.text()`); verify timestamp freshness (±300s) and use `timingSafeEqual`
- [ ] Trace/request context via global mutable Map → concurrent requests bleed ids; use `AsyncLocalStorage` (`runWithTraceContext`) so context is per-async-invocation
- [ ] Raw prompts/system messages stored in observability span attributes → PII/secret leak to disk; emit only `llm.prompt.length` / `llm.system.length`, never the content
- [ ] Provider/credential registration with no rollback → on downstream failure, reverse partial state (unregister + remove config + delete key) so no dangling secret remains

### Data Loss
- [ ] `renameSync(tmp, dst)` overwrites history instead of appending → read existing + append first
- [ ] `replay()` iterates wrong direction → newer events first, cursor-1→0
- [ ] Idempotency uses `Set.clear()` → use Map + FIFO eviction (remove oldest 25%)
- [ ] In-memory store re-reads from disk every write → keep in-memory source of truth
- [ ] Hardcoded file paths → use lazy getter + env var override (BUSINESS_OS_CONFIG_DIR)
- [ ] `write([event, ...read()])` serializes ALL records every time → use `update()` with mutator

### Crashes & Runtime
- [ ] `require('fs')` in ESM module — crashes immediately  ⚠️ FIXED in prod (observability.ts, snapshots.ts, hallucination/store.ts, knowledge/store.ts) — only `__tests__/backup.test.ts` still uses it (vitest provides `require`, safe)
- [ ] Zero try/catch on I/O handlers → process crash
- [ ] Busy-wait spinlock in single-threaded Node.js → deadlock
- [ ] File lock never released → resource runs once only
- [ ] `JSON.parse(options.body)` throws on non-JSON → use parseBody()
- [ ] `.toUpperCase()` on undefined/null → guard with optional chaining
- [ ] **Wrong OAuth auth header** — sending `developer-token` as `Bearer` (google-ads) or using `X-Goog-Api-Key` instead of OAuth2 `Bearer` (search-console) → always 401 / zeros. Use `Authorization: Bearer <accessToken>` + provider-specific headers.
- [ ] **DB migrate misreports status** — exiting 0 when DB not configured hides real errors; missing migrations dir must exit 1, not 0.

### Verified Safe (Stale Audit — DO NOT re-fix)
- `memory.ts` health/write/query — already wrapped in `createHandler` global catch
- `observations.ts:61` — uses non-blocking `if (writeLock) return null`, NOT a spinlock
- `sop/engine.ts:309` — file lock released via `.finally(() => releaseFileLock())`
- `client.ts:13` — `JSON.parse` already wrapped in try/catch (body = undefined on fail)
- `App.tsx:49` — already `r.riskLevel?.toUpperCase() ?? 'MEDIUM'`

### Business Logic
- [ ] Wrong metrics collection called → verify startMetricsCollection
- [ ] Bare `catch {}` with zero survival value → log and handle
- [ ] Spike/detection formula wrong → verify with real numbers
- [ ] TRUE/FALSE inverted in feedback loops
- [ ] Unbounded arrays growing forever → set max limit with eviction
- [ ] TOCTOU race on budget check → lock before check-and-spend
- [ ] Condition always true → verify comparison logic

### Testing
- [ ] Tests write to REAL production files → use env override for paths
- [ ] Timing assertions too tight for Windows → allow 2x-3x margin
- [ ] Test mutation poisons other tests → use structuredClone for shared defaults
- [ ] `renameSync` on Windows fails when dst exists → unlinkSync guard before rename

---

## 📋 Bug Fix Log Template

```
## Entry #N | YYYY-MM-DD | Day | 🔴/🟠/🟡/🔵 Task/Manual
**System:** system name
**Files:** `path/file.ts:line`
**Bug:** what the bug was
**Fix:** what was done to fix it
**Tests:** test results
```

---

*Update this file after every bug fix if a new pattern is discovered.*
