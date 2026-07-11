# 🚨 Bug Fixing TODO — Business OS Production Readiness

**Last Updated:** July 11, 2026
**Source:** AUDIT_REPORT.md
**Fixed So Far:** ~136 bugs (Tasks 1-3 + P0-A + P0-B + P0-C + P0-D)
**Remaining:** ~333 issues

---

## Priority Legend

| Icon | Priority | Description |
|------|----------|-------------|
| 🔴 P0 | CRITICAL | Will crash, lose data, or leak secrets |
| 🟠 P1 | HIGH | Wrong behavior, broken features, partial data loss |
| 🟡 P2 | MEDIUM | Problems under edge cases or heavy load |
| 🔵 P3 | LOW | Bad practice, maintenance issues |

**Rule:** When fixing a bug, mark `[x]` here AND append to `bug-fixing-log.md` with date/time/details.

---

# 🔴 P0 — CRITICAL (27 remaining)

## P0-A: Auth Missing — All Routes Unprotected (12 issues) ✅ FIXED

- [x] `routes/agents.ts` — Agent CRUD, pause, kill (covered by global founderOnly middleware)
- [x] `routes/approvals.ts` — Approve/reject decisions (covered by global founderOnly middleware)
- [x] `routes/approval-system.ts` — Classify, approve, reject approvals (covered by global founderOnly middleware)
- [x] `routes/sandbox.ts` — Create/run experiments, reset sandbox (covered by global founderOnly middleware)
- [x] `routes/hallucination.ts` — Run hallucination checks, reset data (covered by global founderOnly middleware)
- [x] `routes/ai-cost.ts` — Add/remove providers with API keys (covered by global founderOnly middleware)
- [x] `routes/events.ts` — Publish arbitrary events, clear DLQ (covered by global founderOnly middleware)
- [x] `routes/dashboard.ts` — Read all dashboard data (revenue, costs) (covered by global founderOnly middleware)
- [x] `routes/policy.ts` — Create/delete policies, reset everything (covered by global founderOnly middleware)
- [x] `routes/prompts.ts` — Read prompt internals, run resource-intensive tests (covered by global founderOnly middleware)
- [x] `routes/config.ts` — Read/write settings, manage backups (covered by global founderOnly middleware)
- [x] `routes/governance.ts` — Modify permissions, budgets, audit logs (covered by global founderOnly middleware)

## P0-B: Data Loss (7 issues) ✅ FIXED

- [x] **Dashboard** `snapshots.ts:65-68` — `writeSnapshot` overwrites entire history (append, don't overwrite) — fixed: read existing + append + atomic write
- [x] **Events** `bus.ts:327-362` — `replay()` iterates wrong direction, re-sends OLD events after restart — fixed: iterate cursor-1→0 (newer events, chronological order)
- [x] **Events** `bus.ts:107-117` — Idempotency protection resets every 10,000 requests (duplicate events slip through) — fixed: Map + FIFO eviction (remove oldest 25%)
- [x] **Keystore** `keystore.ts:92-98` — `setProviderKey` read-modify-write race (two concurrent calls lose data) — fixed: in-memory storeData source of truth, no re-read from disk
- [x] **Governance** `budget.ts + audit.ts + matrix.ts` — Tests write to REAL production files (`~/.business-os/config/`) — fixed: lazy getter paths via BUSINESS_OS_CONFIG_DIR env var
- [x] **Events** `bus.ts:142` — Every `publish()` serializes ALL 10,000 events to JSON + writes to disk (1GB/sec I/O) — fixed: switched to `eventStore.update()` (in-memory prepend + mutex write)
- [x] **Events** `bus.ts:XXX` — Remaining events store fix after Task 1 (bus.ts:142 still needs fixing) — covered by above fix

## P0-C: Crashes & Runtime Errors (10 issues) ✅ FIXED

- [x] **Database** `db/migrate.ts:17` — Missing migrations dir no longer silently exits 0; now errors with exit 1 when DB configured, cleanly skips when `DATABASE_URL` unset
- [x] **Database** `db/migrate.ts:7-11` — No-DB now exits 0 (optional), missing dir with DB set exits 1 (real error) — no false success
- [x] **Observability** `observability.ts:479,493` — `require('fs')` in ESM removed; `statSync/openSync/readSync/closeSync` now imported at top (same fix applied to `snapshots.ts:107`, `hallucination/store.ts:79`, `knowledge/store.ts:41` — all were the identical ESM crash class)
- [x] **Memory** `memory.ts:61,111,167` — Already wrapped in `createHandler` global catch (Task 2); verified no crash path
- [x] **Sandbox** `observations.ts:61` — Audit stale: code uses non-blocking `if (writeLock) return null`, not a spinlock; no deadlock
- [x] **SOP** `sop/engine.ts:309-314` — Already releases lock via `.finally(() => releaseFileLock())`; verified `acquire/releaseFileLock` correct
- [x] **Frontend** `client.ts:13` — Already wrapped in try/catch (lines 14-18); `JSON.parse` failures yield `body = undefined`, no throw
- [x] **Frontend** `App.tsx:49` — Already uses `r.riskLevel?.toUpperCase()` with `?? 'MEDIUM'` fallback; no crash on undefined
- [x] **Connections** `google-ads.ts:16` — Fixed auth: now sends `Authorization: Bearer <accessToken>` + `developer-token` + optional `login-customer-id`; added `accessToken`/`loginCustomerId` to schema; returns clear error if no OAuth token
- [x] **Connections** `search-console.ts:15+18` — Fixed auth: now uses OAuth2 `Bearer` (not `X-Goog-Api-Key`) + validated `siteUrl`; added `accessToken` to schema; returns clear error if misconfigured

## P0-D: Security & Secrets (9 issues) ✅ FIXED

- [x] **AI** `gemini.ts:21` — API key sent in URL query parameter (logged by every proxy/load balancer) — fixed: key now in `x-goog-api-key` header, never in URL
- [x] **AI** `anthropic.ts:36` + `gemini.ts:34` — Zero timeout on AI API calls (hanging API exhausts connections) — fixed: added `fetchWithTimeout` + `AbortSignal.timeout(60_000)`; aborts throw a clear "timed out" error
- [x] **Config** `config.ts:37,48` — Path traversal vulnerability (`../../etc/passwd` reads/writes arbitrary files) — fixed: `assertSafeConfigName()` blocks `/`, `\`, `..` and any non-basename
- [x] **Config Routes** `config.ts:232,319,365,388` — 4 backup endpoints with path traversal — fixed: `resolveBackupPath()` + `assertValidBackupName()` contain all names inside the backups dir
- [x] **Observability** `log-correlation.ts:22-25` — Log correlation wrong trace ID (global Map instead of AsyncLocalStorage) — fixed: `AsyncLocalStorage`-based `runWithTraceContext`; `getTraceContext` reads the store; old setters are no-ops
- [x] **Observability** `openinference.ts:27-28` — Full prompts + system messages stored in span attributes = PII leak — fixed: raw `llm.prompt`/`llm.system` removed; only `.length` is emitted
- [x] **Fortress** `fortress.ts:59` — Request signature uses literal `'TODO'` as body (HMAC useless) — fixed: `verifyRequestSignature` is async and signs the real request body bytes via `c.req.text()`
- [x] **AI Cost Routes** `ai-cost.ts:232-254` — API key sent in JSON body + no try/catch + no rollback — fixed: route wrapped in `createHandler`; on failure it rolls back `unregisterProvider`/`removeCustomProvider`/`deleteProviderKey` and throws `ApiError.internal`; response never echoes the key
- [x] **Observability** `openinference.ts:27-28` — Prompts (may contain PII/API keys) stored in span attributes on disk — fixed: covered by the raw-prompt removal above (length-only)


## P0-E: Business Logic Wrong (10 issues)

- [ ] **AI** `index.ts:80` — Wrong `startMetricsCollection` called (observability metrics NEVER start)
- [ ] **AI** `index.ts:319-331` — Server start retry wraps identical call in bare `catch {}` (zero survival value)
- [ ] **AI** `budget-enforcer.ts:87-89` — Daily spike warning formula is completely wrong
- [ ] **Hallucination** `engine.ts:293` — `applyFeedbackAutoTune` counts TRUE positives as FALSE (auto-tuning broken)
- [ ] **Memory** `metrics.ts:1-4` — Unbounded arrays that grow forever (memory leak)
- [ ] **Memory** `store.ts:27-38` — Mutex race condition (two code sections run simultaneously)
- [ ] **Dashboard** `aggregator.ts:309-323` — `mergeSections` is dead code (no error isolation)
- [ ] **Governance** `enforcer.ts:98-104` — TOCTOU race on budget check (two agents spend same budget)
- [ ] **Observability** `tracing.ts:489` — Condition always true (overwrites correct start time)
- [ ] **SOP** `sop/engine.ts:311` — Schedule lock never released on success (SOP runs once)

---

# 🟠 P1 — HIGH (~64 remaining after Task 1 & 2 fixes)

- [ ] **Secret-in-memory leaks** `embedding.ts:10` — API key stored in module-level string, never zeroed
- [ ] **Secret-in-memory leaks** — Other instances (~4 more)
- [x] ~~**All routes lack try/catch** ~40+ occurrences~~ — **FIXED ✅ Task 2** (createHandler global error catch)
- [x] ~~**No input validation** ~15+ occurrences~~ — **FIXED ✅ Task 2** (safeInt, validateBody, parseBody)
- [x] ~~**Race conditions in stores** ~8+ occurrences~~ — **FIXED ✅ Task 1** (BaseFileStore per-file mutex)
- [ ] **Stale caches never invalidated** (~3+ remaining after Task 1 partial fix) — Non-BaseFileStore caches
- [ ] **Unhandled promise rejections** `backup.ts:332` — will crash Node.js under error conditions
- [ ] **Unhandled promise rejections** `subscriber.ts:91` — will crash Node.js under error conditions
- [ ] **Unhandled promise rejections** (other ~6+ instances)
- [ ] **Missing OAuth2** — Google Ads connection (will always fail)
- [ ] **Missing OAuth2** — Search Console connection (will always fail)
- [ ] **Missing OAuth2** — Other connection (will always fail)
- [ ] **Timer leaks** `runner.ts:55-65` — timers never cleared, accumulate
- [ ] **Timer leaks** `bus.ts:176-180` — timers never cleared, accumulate
- [ ] **Timer leaks** (~3 more instances)

---

# 🟡 P2 — MEDIUM (176 issues, categories)

- [x] ~~**Race conditions in stores** (no mutexes)~~ — **FIXED ✅ Task 1**
- [x] ~~**No file locking** on concurrent file writes~~ — **FIXED ✅ Task 1** (JSON stores, JSONL still open)
- [ ] **No file locking** on JSONL files (still not locked after Task 1)
- [ ] **Dynamic imports on every call** — replace with static imports
- [ ] **Windows-incompatible paths** — hardcoded `/` instead of `path.sep` (find all instances)
- [ ] **`as any` casts** everywhere — TypeScript safety bypassed (systematic cleanup)
- [ ] **O(n²) algorithms** — will block event loop at scale (identify and optimize)
- [ ] **No connection timeouts** on external API calls
- [ ] **Empty catch `{}` blocks** — errors silently disappear (find and fix all)

---

# 🔵 P3 — LOW (117 issues, categories)

- [ ] **Stale comments** — comments that don't match code
- [ ] **Dead code** — unused functions/variables
- [ ] **Hardcoded values** — where config should be used
- [ ] **Emoji in production strings** — remove emoji from API responses/logs
- [ ] **Console.error instead of proper logging** — replace with logging framework
- [ ] **Shallow clone sharing references** — fix to deep clone where needed

---

# 💀 Systems That Will Not Work Today

These are **completely non-functional** — they will always fail:

- [ ] **Google Ads connection** — wrong auth type (developer token ≠ OAuth2 Bearer)
- [ ] **Search Console connection** — wrong API endpoint + wrong auth
- [ ] **Database migrations** — migrations directory doesn't exist
- [ ] **Observability SSE endpoint** — `require('fs')` crashes in ESM
- [ ] **SOP scheduled execution** — file lock never released, runs once
- [ ] **Sandbox concurrent access** — spinlock deadlock

---

# ✅ Already Fixed (Tasks 1-3)

- [x] **Task 1:** 8 stores → BaseFileStore — ~40+ race/mutex/cache/fsync/locking bugs
- [x] **Task 2:** 26 routes → createHandler + ApiError — ~40+ try/catch + ~15+ input validation
- [x] **Task 3:** Rate limiter + response cache middleware added

---

*Auto-generated from AUDIT_REPORT.md. Update this file + bug-fixing-log.md on every fix.*
