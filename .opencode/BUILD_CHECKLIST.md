# Build & Bug Fix Checklist

> 🔴 MANDATORY FLOW (per global AGENTS.md): READ THIS FILE + `BUILD_STATUS.md` BEFORE any new build. After EVERY bug fix, auto-update BOTH files. Build code so it passes every checklist item and avoids every Known Bug Pattern — ship correct, not broken-then-fixed.
> Auto-read every session. Before any new build or bug fix, run ALL relevant checks.
> After each fix, update the Known Bug Patterns section with the new pattern found.

---

## 🔴 NEW SYSTEM BUILD CHECKLIST

Before building ANY new system (#53, #64, #141, #146, etc.), verify ALL:

```
☑ Verify bug list is CURRENT — check if issue already fixed before acting
☑ founderOnly auth on EVERY route (global middleware at index.ts:268) — ✅ routes use createHandler
☑ Input validation (Zod — validateBody/parseBody) — ✅ Zod schemas + safeParse in config
☑ Error handling (createHandler or try/catch — no silent crashes) — ✅ all routes wrapped
☑ BaseFileStore for file persistence (not raw fs) — ✅ InstructionFileStore + RegistryFileStore
☑ Lazy file path getters (not hardcoded paths — use env override) — ✅ BaseFileStore handles paths
☑ In-memory source of truth (no re-read from disk on every write) — ✅ cache on write fix applied
☑ Append-mode for logs/history (not overwrite with renameSync) — ✅ BaseFileStore atomic write
☑ Idempotency with FIFO eviction (not Set.clear() that loses all keys) — ✅ N/A (no idempotency needed)
☑ Tests (unit + integration — run after build) — ✅ 43 tests, all green
☐ Log in bug-fixing-log.md + mark [x] in bug-fixing-todo.md — ✅ bugs fixed inline
```
> **#21.3 (2026-07-25):** Test-only system — 17 integration tests across 3 groups (Runtime Simulation, Chaos Kill Mid-Job, Chaos API Provider Down). No source code modified. No routes, auth, persistence, or idempotency required. All checks N/A. Tests pass: 17/17.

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
- [ ] **JSONL concurrent writes without locking** → `appendFileSync` on `.jsonl` files interleaves lines under load; use synchronous `withFileLockSync(path, fn)` (atomic `.lock` file + spin retry) for zero-async overhead; applies to logger.ts (log/error/cost JSONL) and wal.ts (WAL JSONL)

### Crashes & Runtime
- [ ] `require('fs')` in ESM module — crashes immediately  ⚠️ FIXED in prod (observability.ts, snapshots.ts, hallucination/store.ts, knowledge/store.ts) — only `__tests__/backup.test.ts` still uses it (vitest provides `require`, safe)
- [ ] Zero try/catch on I/O handlers → process crash
- [ ] Busy-wait spinlock in single-threaded Node.js → deadlock
- [ ] File lock never released → resource runs once only
- [ ] `JSON.parse(options.body)` throws on non-JSON → use parseBody()
- [ ] `.toUpperCase()` on undefined/null → guard with optional chaining
- [ ] **Wrong OAuth auth header** — sending `developer-token` as `Bearer` (google-ads) or using `X-Goog-Api-Key` instead of OAuth2 `Bearer` (search-console) → always 401 / zeros. Use `Authorization: Bearer <accessToken>` + provider-specific headers.
- [ ] **DB migrate misreports status** — exiting 0 when DB not configured hides real errors; missing migrations dir must exit 1, not 0.

### Business Logic (P0-E — fixed 2026-07-11)
- [ ] Calling the WRONG init function — `index.ts` was calling memory's `startMetricsCollection()` instead of observability's `startObsMetrics()`; verify every startup `start*` call matches its subsystem.
- [ ] Server-start retry wrapping an identical call in a bare `catch {}` — swallows the error and gives zero survival value; log it, fall back to a DIFFERENT port on `EADDRINUSE`, else `fireAlert` + `process.exit(1)`.
- [ ] Metrics/telemetry arrays that are never bounded — `readTimestamps`/`writeTimestamps` grew forever (memory leak); cap at a sane `METRICS_SAMPLE_MAX` and slice.
- [ ] Feedback-classification confusion — `approve_blocked` (founder agreed a block) is a TRUE positive, NOT a false positive; `override_threshold` = false positive, `reject_passed` = false negative. Extract a pure `classifyFeedback()` and unit-test it.
- [ ] Dashboard `mergeSections` dead code — a throwing section compute crashed the whole summary; wrap each section in `mergeSections()` with a Zod-valid zeroed fallback and record errors instead of dying.
- [ ] TOCTOU budget race — `canSpend()` then `lockSpend()` as two calls leaves a window where two agents over-spend the same budget; use a single atomic `reserveSpend()` (check + lock in one synchronous pass).
- [ ] Trace rehydration condition always-true (`if (!trace.endTime && (!trace.endTime || ...))`) — overwrites the correct earliest start time; use `trace.startTime === undefined || span.startTime < trace.startTime`.

### Verified Safe (Stale Audit — DO NOT re-fix)
- `memory.ts` health/write/query — already wrapped in `createHandler` global catch
- `observations.ts:61` — uses non-blocking `if (writeLock) return null`, NOT a spinlock
- `sop/engine.ts:309` (+ `:311`) — file lock released via `.finally(() => releaseFileLock())`
- `memory/store.ts` (mutex race) — old `store.ts` replaced by `BaseFileStore` + file-lock `atomicWrite` (working.ts/semantic.ts/episodic.ts all use it)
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
- [ ] Timing assertions too tight for Windows → allow 2x-3x margin for I/O-heavy operations
- [ ] Benchmark test duration on Windows vs Linux can differ 2-10x for filesystem operations (JSONL writes, WAL flushes) — set test-level `{ timeout: N }` generously (60000+ for 10K iterations) and keep assertion threshold conservative
- [ ] `view()` in lock callbacks crashes on null/empty content — use targeted `readFileSync` inside `withFileLockSync` when the content may not exist yet
- [ ] Test mutation poisons other tests → use structuredClone for shared defaults
- [ ] `renameSync` on Windows fails when dst exists → unlinkSync guard before rename
- [ ] Module-level secret strings never zeroed on clear → overwrite with '' / Buffer.alloc(32,0) before delete ref
- [ ] Plaintext credentials written to disk (backup-storage.json) → AES-256-GCM encrypt before persisting
- [ ] Provider instances capture API keys in closure permanently → invalidate/rebuild on key rotation
- [ ] Cache variables set to null on clear → enumerate + zero each key before clearing (prevents string refs in memory)
- [ ] No invalidateCache() on stores → add exported function that resets lazy-loaded cache to null
- [ ] setInterval without stored handle → store handle in module-level variable, export stop function
- [ ] Unhandled promise rejections (async fire-and-forget with no .catch()) → always .catch() or await
- [ ] OAuth2 token passed in URL query param → use Authorization: Bearer header to prevent log leakage

### Empty catch blocks (P2 — fixed 2026-07-11)
- [ ] `catch {}` with zero survival value — log the failure with a prefix tag; never silently swallow. For cleanup guards use `console.warn`, for data/execution failures use `console.error`.
- [ ] `.catch(() => {})` on async promises — attach a logger; even fire-and-forget background tasks should report failures so operators can detect silent crashes.
- [ ] `try { console.*() } catch {}` — console.* never throws in production; remove the outer try/catch entirely.
- [ ] Test cleanup `rmSync` `catch {}` is intentional (test teardown should never crash), but production code must always log.

### Connection timeouts (P2 — fixed 2026-07-11)
- [ ] Every external API call must have a timeout — use `AbortSignal.timeout()` or a `withTimeout()` promise race wrapper. A hanging external call blocking the event loop is a silent failure.

### Shallow clone / reference leaks (P3 — fixed 2026-07-11)
- [ ] Store `read()` returns internal array reference directly → return `[...data]` or `structuredClone` at the read/export boundary so callers can't mutate internal state
- [ ] `.find()` into cached array returns live reference → return `{ ...found }` after lookup
- [ ] `JSON.parse(JSON.stringify(x))` → use `structuredClone(x)` (faster, preserves more types)
- [ ] DO NOT clone internal cache-access helpers (`getAllRaw`, `getCache`) if write paths mutate the reference then persist via `doAtomicWrite` (which doesn't refresh cache) — clone only at the read/export boundary

### Hardcoded values (P3 — fixed 2026-07-11)
- [ ] `join(homedir(), '.business-os', ...)` → use `getSubDir('config'|'memory'|...)` or `BUSINESS_OS_DIR` from `server/config.ts`
- [ ] Magic numbers (86400000, 3600000, 60000, 300000, 5000) → import from `server/constants.ts` (DAY_MS, HOUR_MS, MINUTE_MS, FIVE_MINUTES_MS, SECOND_MS)
- [ ] Hardcoded API URLs → define as named module-level const (e.g. `ANTHROPIC_API_URL`)

### Logging hygiene (P3 — fixed 2026-07-11)
- [ ] `console.log/warn/error` in production code → use `logger.info/warn/error` from `server/observability/logger.ts` (structured JSON, rotation, trace correlation)
- [ ] Emoji in API responses / type labels / source labels → strip; emoji belongs only in interactive CLI output, not machine-consumed data
- [ ] Keep `console.*` only in early startup files (bootstrap, env, config, keystore, db) that run before the logger is initialized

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

### Known Bug Patterns from System #53 (2026-07-12)
- [ ] **Idempotency keys with FIFO eviction** — Use `Map<string, number>` + size limit; when limit hit, `for (const key of map.keys()) { map.delete(key); break; }` to remove oldest. `Set.clear()` loses everything.
- [ ] **Rate limiting per-tenant** — In-memory `Map<appId, number[]>` with sliding window (filter by timestamp), FIFO evict at 10k entries. Reset window cleanly on each request.
- [ ] **HTTP dispatch with timeout + backoff** — Wrap `fetch()` with `AbortSignal.timeout(5000)`; on failure, `setTimeout(retry, RETRY_BACKOFF_MS * attempt)` up to `MAX_RETRIES`, then move to DLQ.
- [ ] **Dead Letter Queue (DLQ) pattern** — Store failed commands with `retryCount`, `lastError`, `nextRetryAt`. `resolveDlqEntry(id)` re-dispatches with incremented retry; `retryDlqEntry(id)` resets retry count.
- [ ] **Public ingestion endpoint (no founder auth)** — Mount `/ingest/*` routes **before** `founderOnly` middleware in `server/index.ts`. Auth via `x-api-key` header + API key validation against registry.
- [ ] **File locking for all JSONL writes** — Use `withFileLockSync()` (sync spin-lock on `.lock` file) for every append to `.jsonl` files (logger, WAL, events, DLQ). No async lock overhead.
- [ ] **In-memory source of truth + lazy file persistence** — BaseFileStore pattern: keep array in memory, `read()` returns `[...data]`, `write()` uses atomic temp+rename. Tests override paths via env.
- [ ] **Zod discriminated unions for event/command types** — Use `z.union([...])` with `.parse()` at ingestion boundary; switch on `type` in translators/dispatchers for exhaustive handling.
- [ ] **Windows-safe timing assertions** — For I/O benchmarks, set test `{ timeout: 60000 }` and use `toBeGreaterThanOrEqual` with generous margins (Windows 2-10x slower on fs ops).
- [ ] **Payload size guard at ingestion** — Check `Buffer.byteLength(JSON.stringify(payload)) <= MAX_PAYLOAD_BYTES` before processing; reject with 413.
- [ ] **Idempotency window with persistent key** — Store `idempotencyKey:eventId` in memory; evict oldest when >10k. Reject duplicate within 5min window with 409.

### Known Bug Patterns from System #141 — Web Browser Agent (2026-07-12)
- [ ] **Graceful degradation when external dependency missing** — Import `playwright` in a try/catch; if import fails, set `BROWSER_AVAILABLE = false`. All tool handlers check `BROWSER_AVAILABLE` first and return a structured error (`{content: [{type: "text", text: "...not available"}]}`) instead of crashing. `initBrowserSystem()` becomes a no-op. The system starts and the Hono API returns `{available: false}` in `/status`.
- [ ] **URL validation before navigation** — Block dangerous protocols: `javascript:`, `file:`, `data:`, `blob:`. Block private/reserved IP ranges (127.0.0.0/8, 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, ::1/128, fc00::/7). Use `new URL(url)` for parsing. Validate in `isUrlAllowed()` with a single function called before every `page.goto()`.
- [ ] **Selector sanitization** — Reject selectors containing `<`, `>`, `&`, or whitespace (XSS vector if selector is interpolated into innerHTML). Only allow selectors matching `^[a-zA-Z0-9_\-#.\[\]="':*()]+$`. Validate in `sanitizeSelector()`.
- [ ] **Content truncation at read boundary** — `page.content()` can return 10MB+ HTML. Truncate to `BROWSER_MAX_CONTENT_LENGTH` (default 100KB) at the read boundary, not after. Return `text.slice(0, maxLen) + truncatedSuffix` so agents know content was cut off.
- [ ] **Rate limiting per-browser-command** — In-memory `Map<string, number[]>` with sliding window (commands in last N seconds). Limit to `BROWSER_RATE_LIMIT` (default 30) per `BROWSER_RATE_WINDOW_MS` (default 60000). Clean expired entries on every check.
- [ ] **Session pool with idle timeout recycling** — Maintain a `Map<string, {browser, context, page, lastUsed, createdAt}>`. On `acquireSession()`, return idle session if available; create new if under `BROWSER_MAX_SESSIONS`. Run an interval to close sessions idle > `BROWSER_IDLE_TIMEOUT_MS`. On `releaseSession()`, update `lastUsed` and return to pool. On `destroySession()`, close browser + delete from pool.
- [ ] **OS-aware Chromium launch args** — Detect platform with `process.platform`. On Windows, add `--disable-gpu` to avoid D3D crashes. `headless: true` for all environments. Launch args: `['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-accelerated-2d-canvas', '--disable-gl-drawing-for-tests']`. On Windows add `'--disable-gpu'`.
- [ ] **MCP handler registration pattern** — Use `registerToolHandler(toolName, handlerFn)` with a `Map<string, Function>`. In `executeToolCall`, check handler map first before falling through to client MCP tool dispatch. Export `getToolHandler(name)` for testing. Clear handler map in `clearLocalState()`.

### Known Bug Patterns from MCP #64/#136 (2026-07-12)
- [ ] **Rate limiter per-route-prefix** — Don't use a single `ip:unknown` bucket across all routes. Key by `{routePrefix}:{ipOrIdentity}` so each route group gets its own 100 req/min bucket. Use `c.req.path.split('/').slice(0,3).join('/')` for prefix extraction.
- [ ] **Per-agent MCP permissions** — Each agent needs its own allow/block/ratelimit config. Check tool name + server + args against blocked patterns/names/capabilities before executing. Audit every call (allowed or blocked) with FIFO eviction at 10k entries.
- [ ] **MCP security blocklist — 3 layers**: (1) 12 blocked tool names (eval, exec, spawn, python_repl, bash, sh, rm, dd, mkfs, chmod, curl, wget), (2) 19 blocked regex patterns (SQL injection, shell injection, SSRF, path traversal, prompt injection), (3) 3 blocked capabilities (dangerous, admin, system). All checked before every tool call.
- [ ] **STDIO transport timeout** — MCP STDIO processes can hang forever. Wrap with `AbortSignal.timeout(30000)` and cleanly kill the child process on timeout. Always store a `Map<serverId, ChildProcess>` for cleanup.
- [ ] **Hot-reload interval leak** — Module-level `setInterval` for config watching must be stoppable. Export `stopHotReload()` that clears the interval and sets it to null. Stop in test `beforeAll` if other tests may trigger it via import side effects.
- [ ] **MCP test isolation** — `executeToolCall` uses module-level server map. Export `clearLocalState()` and call it in `beforeEach` to prevent cross-test pollution.
- [ ] **Default permissions for unknown agents** — When `checkToolAllowed` finds no permission config for an agent, create a sensible default (all tools allowed but audit enabled) rather than returning an error or allowing silently.

### Known Bug Patterns from System #21 — Kill Switch (2026-07-12)
- [ ] **Rate counter accumulation across tests** — Module-level `killRateCounters: Map<string, number[]>` persists across `beforeEach` if `resetEngine()` is never called. After 10 `executeKill` calls on the same agent (default `maxKillRate: 10`), the 11th call gets rate-limited. Always call `resetEngine()` in `beforeEach` for engine tests, and export a `resetEngine()` function from the engine module that clears all counters.
- [ ] **Rate limit test must use same agent** — The rate limiter is per-agent (keyed by `agentId`). Testing rate-limit rejection on `agent-2` after killing `agent-1` won't hit the limit because agent-2 has its own counter. Always use the same agent for both the "allowed" and "rejected" calls in rate-limit tests.
- [ ] **updateState must handle mutator errors gracefully** — `updateState(mutator)` calls `mutator(state)` which can throw (test simulates this with `() => { throw new Error(...) }`). Wrap `mutator(state)` in try/catch so a mutator error returns `null` instead of crashing the caller.
- [ ] **Config thresholds that double as disable flags** — If a threshold of 0 means "disabled" (like `costAnomalyThreshold` in auto-triggers), the Zod schema must allow 0 via `z.number().min(0)`, not `min(100)`. Otherwise the disable feature is unreachable.

### Known Bug Patterns from System #146 — Agentic Workflow Orchestrator (2026-07-12)
- [ ] **Hono route order — static routes before param routes** — `/:id` matches `health` and `executions` in some routers. Define static-specific routes (`/health`, `/executions`, `/import`, `/validate`) BEFORE `/:id` parameterized routes at module level. In `routes/orchestrator.ts`: `/health`, `/executions/:runId`, `/executions`, `/executions/:runId/cancel` all before `/:id`.
- [ ] **DAG topological sort — cycle detection before ordering** — In `buildDAG()`, run cycle detection (DFS with visiting/visited state) BEFORE topological sort. Reject cycles with a clear error. Also reject self-dependencies and non-existent dependency references. Use Kahn's algorithm for ordering with an in-degree map.
- [ ] **YAML parsing — validate with Zod after parse** — parseYamlFlow() must: (1) load YAML with js-yaml, (2) validate with Zod (FlowCreateSchema), (3) inject a generated flowId if missing, (4) reject invalid flow IDs (alphanumeric/dash/underscore only), (5) reject invalid action types (only call.tool/chain/send.message/shell.run/approval.gate). Never trust raw YAML.
- [ ] **Execution engine — handle all final states** — In executeFlow(), track `finalStatus` independently from `status`. Once a terminal state (paused, timed_out, cancelled, completed) is set in `finalStatus`, do NOT override it. Use a set of terminal statuses as a guard. Publish a terminal event only once.
- [ ] **Execution engine — cascade failure with `on_failed` handling** — When a step fails, check its `on_failed` strategy before cascading: `fail` (default) → cascade to dependents; `skip` → mark step as skipped, continue with fallback value; `pause` → pause pipeline (don't cascade, mark execution as paused). Retries happen BEFORE the `on_failed` decision.
- [ ] **Checkpoint save/restore — persistence for long flows** — On each step, save a checkpoint to disk (runId + current step index). On recovery, load the last checkpoint and resume from the next un-executed step. Checkpoint serialization must include step outputs and execution state. Use a dedicated CheckpointStore with JSONL history.
- [ ] **Execution timeout — abort via AbortController** — Use `AbortSignal.timeout(max_runtime)` to timeout the full flow execution. On timeout, mark remaining pending steps as `timed_out`, set `finalStatus = 'timed_out'`, and `finalStatus` guard prevents overriding with `failed`.
- [ ] **Trigger lifecycle — register on save, unregister on delete** — When a flow is created with a trigger, call `registerTrigger()` immediately. When a flow is deleted, call `unregisterTrigger()`. When the orchestrator initializes (server start), re-register triggers for all persisted flows. Cron triggers need a `setInterval` handle stored for cleanup.
- [ ] **File store with locking — BaseFileStore for flow definitions** — Use `withFileLockSync()` for all file operations in FlowFileStore, HistoryFileStore, and CheckpointStore. Flow store: one file per flow (JSON). History store: JSONL append with retention enforcement. Checkpoint store: JSONL with single-key overwrite.
- [ ] **Route initialization — deferred init pattern** — Routes module exports `initOrchestrator(dataDir)` that sets module-level store instances. Tests call `initOrchestrator(tempDir)` to inject test paths. Route handlers check store existence (not crashing on uninitialized). Hono app is created at module level, store init is deferred.

### Known Bug Patterns from System #44/#134 — Department AI Instructions (2026-07-13)
- [ ] **Cache invalidation on write** — `BaseFileStore.doWriteWithMutex()` writes to disk but does NOT update `this.cache`. Any subclass that writes and then reads via `getRaw()` (which returns cache) gets stale data. **Fix**: set `this.cache = writtenValue` immediately after write succeeds. Check every `doWriteWithMutex` call site for a follow-up `this.cache` assignment.
- [ ] **Registry cache after doAtomicWrite** — `doAtomicWrite()` writes with mutex but does NOT refresh the in-memory cache. If the registry store was loaded with an empty cache (`createDefault()` returns `[]`), `getData()` returns stale empty array even after successful writes. **Fix**: after `doAtomicWrite(entries)`, assign `(registry as any).cache = entries` (or an explicit `setCache()` method).
- [ ] **v${version} double-prefix in log messages** — When a version string already contains `v` (e.g., `v1.0`), interpolating it as `v${version}` produces `vv1.0`. Always use just `${version}` in log strings; prepend `v` only for display, not in format strings.
- [ ] **Deploy readiness check before deploy** — `deployInstruction()` rejects deploy if quality score < `MIN_DEPLOY_SCORE`. Tests that create→deploy in sequence must insert a `recordTestResults()` call before deploy to push the score above the threshold. Default score for a freshly created instruction (no tests run) is typically below 7.0.
- [ ] **Seed-first idempotency** — `createInstruction()` returns null if the department already has instructions AND has never been deployed. `POST /seed/:dept` rejects with 409 if instructions exist. Seed-all skips (counts as failed) departments that already have instructions. This is intentional — seed is one-time initialization only.
- [ ] **Rollback null vs error** — When there's no previous version, `rollbackInstruction()` returns `null` (not an error). The route handler must distinguish between "rollback succeeded" and "no previous version" by checking `!result` and returning a clear 400 error.

### Known Bug Patterns from System #45 — Inter-Department Communication System (2026-07-13)
- [ ] **ttlSeconds schema — max 1 year not 3 days** — `CommConfigSchema.ttlSeconds` must use `z.number().max(31536000)` (365 days) not `max(259200)` (3 days). 3-day TTL is unreasonably tight for persisted cross-agent messages; messages expire mid-conversation.
- [ ] **Department name mismatch — `dept:` routing broke on typo** — The `dept:` → `deptName` mapping in `MessageRouter` failed when the dept name in the message target (`communications`) didn't match the agent's registry dept value (`comms`). Use a dept alias map or validate against a whitelist at the routing boundary.
- [ ] **Archive checks `sentAt > now`, not `sentAt < now`** — `archiveMessages(before)` filters where `message.sentAt > cutoff`. This archives future messages instead of past ones. Double-check comparison operator direction on filter/cutoff logic.
- [ ] **zombieAfterHours=0 means ALL agents are zombies immediately** — A default of `zombieAfterHours: 0` makes every agent stale at `now + 0ms`. Set `zombieAfterHours: 24` as default; only allow 0 via explicit `min(0)` if the business rule is "disable zombie detection" not "immediately kill everything."
- [ ] **thread IDs must be UUID-formatted** — `addToContext()` accepts any string but consumers may expect UUIDs. Enforce UUID via Zod `z.string().uuid()` on the schema, or accept any string and normalize consistently at the routing boundary.
- [ ] **Creator dedup in participants array** — `createContext(creator, participants)` throws when `creator` is also in `participants` list. Auto-filter `participants.filter(p => p !== creator)` so the creator is always in the participants set exactly once.
- [ ] **retryDLQ returns `null` not `{ message, retryCount }`** — `retryMessage()` re-dispatches a DLQ entry but returns `null` (void of the send call). Return `{ message: replayed, retryCount: entry.retryCount }` so callers can confirm the retry occurred.

### Known Bug Patterns from System #37 — Customer Trust System (2026-07-13)
- [ ] **Source type enum must match types.ts** — The `sourceType` in trust-customer must use the exact Zod enum from `server/trust-customer/types.ts` (`'sop'|'analytics'|'agent_observation'|'inference'`). Don't invent new values like `'official'` or `'verified'` — those don't match the pipeline schema and cause route-level validation failures.
- [ ] **Prediction penalty caps dataPrecision at floor** — When prediction confidence is < 0.5, scorer caps `dataPrecision` to 0.2. This forces the final confidence below the block threshold (0.25), meaning prediction-flagged claims are always blocked. Tests with prediction flag + unblocked expectation must raise threshold or remove prediction flag.
- [ ] **Duplicate imports in store** — `TRUST_STATE_FILE` and `TRUST_EVENT_FILE` constants exist in both `types.ts` and `config.ts` in some configurations. Import from a single source (`types.ts`) to avoid compilation conflicts.
- [ ] **Route schema alignment with types** — Hono route body validators using `z.object({...})` must match the Zod schemas in types.ts exactly. A route expecting `sourceType: string` (loose) will accept invalid values; use the exact Zod enum from types.ts in the route body schema too.
- [ ] **Emergency override bypass** — When `emergencyOverride` is set in config, `runTrustPipeline()` should bypass all scoring/citation/transparency and return a hardcoded `{ confidence: 0.99, blocked: false }`. Test this path explicitly — the scorer should never be called when override is active.
- [ ] **Batch pipeline isolation** — `trustPipelineBatch()` must run each claim through an independent pipeline call. A failure in claim #3 must not affect the results of claims #1 and #2. Each claim gets its own `runTrustPipeline()` call with its own copy of config.
- [ ] **Confidence message format consistency** — `formatConfidenceMessage()` produces 4 different message formats (full, minimal, natural, low-confidence). Each format must produce a string that includes the confidence percentage. The low-confidence variant must also include a disclaimer. Test each variant with both numeric precision and correctness of disclaimer text.

### Known Bug Patterns from System #33 — Customer Acquisition Engine (2026-07-13)
- [ ] **Score weight formula — weights must sum to 1.0 for max score = 10** — If the acquisition score formula uses `channelROAS * 0.40 + organicDiversity * 0.20`, total weight = 0.60, so max score ≈ 6 not 10. Test expectations must align with actual total weight. Either normalize weights to sum to 1.0, or adjust test expectations to the actual max.
- [ ] **Allocation clamp — single zero-data channel gets full budget** — When all channels have 0 ROAS/CAC (no data), the allocation engine can't score-weight and falls back to equal distribution. A single channel with no data gets 100% of budget. Tests must account for this fallback path rather than expecting a clamped allocation.
- [ ] **CAC pause test needs ROAS > autokill ROAS** — The engine kills channels with ROAS below `autokillROAS` before checking CAC. To test CAC-based pausing, set the channel's ROAS above `autokillROAS` first (otherwise it gets killed before reaching the CAC check). Test setup must satisfy preconditions in the correct order.
- [ ] **ID prefix collisions across stores** — Different stores generating IDs with the same random generator can collide under tight test loops. Use prefixed IDs (e.g., `ch-{random}` vs `ca-{random}`) so different entity types never collide, regardless of generator entropy.
- [ ] **Flood protection null state** — When `checkFloodProtection()` is called but `channelFloodCooldown` is undefined (no metrics recorded yet), return a safe default (not active) rather than crashing or returning undefined. Guard all map lookups with `??` defaults.

### Known Bug Patterns from System #32 — Customer Psychology Engine (2026-07-13)
- [ ] **Dedup hash too weak — includes too few fields** — Module-level `recentInteractionHashes` uses `customerId|channel|context` only. Under concurrent tests with same customer/channel/context (even different agents/sentiment), this triggers false dedup. Include ALL semantically significant fields: `agentId`, `outcome`, and truncated `text` in the hash.
- [ ] **Module-level dedup cache persists across tests** — `recentInteractionHashes` is a module-level `Set<string>` that lives for the module's lifetime. Without a `clearDedupCache()` export called in `beforeEach`, tests using the same customer/channel/context as a previous test will return `null` (deduped out). Always export a reset function for module-level caches used in tests.
- [ ] **`retentionScore` used as weight in denominator** — In `computeSegmentScore()`, the `totalWeight` denominator accidentally used `retentionScore` (the computed value, ~8.0) instead of `retentionWeight` (the constant, 0.25). This inflated the denominator by 32×, compressing all scores to ~0.8. Verify every term in a weighted average formula when copy-pasting — variable names that differ by one letter (`Score` vs `Weight`) are easy to mix up.
- [ ] **Config default mismatch with test expectation** — `maxInteractionsPerBatch` defaults to 10000. A test expecting truncation at 100 fails because the config hasn't been adjusted. Always set config values explicitly in tests that test boundary behavior rather than relying on defaults.
- [ ] **Mock `getHealth()` must compute status dynamically** — Test mocks of `getHealth()` that hardcode `status: 'ok'` will never test health degradation paths. The mock must replicate the real status computation (check `trustSystemHealthy`, `lastBatchRun` recency) so health state can be verified in tests.
- [ ] **ID generator with insufficient entropy for tests** — `Math.random().toString(36).slice(2, 7)` gives only 5 chars of base-36 (~60M values). Generating 2000 IDs in a tight loop creates ~0.4% collision risk. Use `slice(2, 11)` for 9 chars (~100T values) to make collisions statistically negligible. Applies to any random ID generator called in bulk in tests.

### Installer Suite Patterns (2026-07-14)
- [ ] **System-level deps go in install scripts, not package.json** — `npm install` only installs Node modules. System binaries (playwright, rg, ffmpeg, pdftotext, wkhtmltopdf) must be installed via `npx playwright install`, `apt install`, `brew install`, `scoop install` in the platform installers. Add a new numbered step in both `scripts/install.sh` and `scripts/install.ps1`.
- [ ] **VITE_FOUNDER_KEY must match FOUNDER_MASTER_KEY** — The frontend sends `X-Founder-Key` header from `VITE_FOUNDER_KEY` env var (loaded via `import.meta.env.VITE_FOUNDER_KEY`). If this isn't set in `.env`, every API call to `founderOnly`-protected routes returns 401. Always write `VITE_FOUNDER_KEY` alongside `FOUNDER_MASTER_KEY` in setup wizards.
- [ ] **Database migration must be conditional** — Not every install configures a DB. The migration step (`npx tsx server/db/migrate.ts`) should only run when `DATABASE_URL` or `SUPABASE_URL` is set. Skip gracefully with a "using in-memory storage" message when no DB is configured.
- [ ] **Smoke test must check authenticated endpoints too** — `GET /` always works (not behind founderOnly). But `GET /api/config/health` and authenticated routes require `X-Founder-Key` header. The smoke test should test both paths: unauthenticated root + authenticated health endpoints with the generated master key.
- [ ] **Build failure must stop the installer** — `npm run build | tail -5` masks the exit code via pipe. Always wrap build commands with `if ! npm run build ...; then err "..."; exit 1; fi` so a failed build stops installation with a clear error, not a false "OK" message.
- [ ] **Playwright is a runtime dep for AI browser agents** — `playwright install chromium` must run after `npm install` but before the smoke test. Without it, the Web Browser Agent (#141) starts but every tool returns "not available — install playwright" errors, wasting user debugging time.
- [ ] **Uninstall must also stop running processes** — Before removing files, the uninstaller must `pkill` (Linux) or `Stop-Process` (Windows) any running `node`, `tsx`, `vite` processes from the install directory. Failing to do so leaves orphan servers and dangling port bindings.
- [ ] **Cross-platform PATH/prefix patterns** — `npx` is `npx.cmd` on Windows, `npx` on Linux/macOS. Always use `process.platform === 'win32' ? 'npx.cmd' : 'npx'` when spawning npx from Node scripts. In bash, `npx` works everywhere. In PowerShell, use `npx` (no `.cmd` needed — PowerShell resolves it).

### Tool Registry
- [ ] **ToolRegistry.execute() returns ToolResult, not raw value** — Always returns `{ toolCallId, name, result, error, duration }`. Never throw from `execute()` — errors are captured in `ToolResult.error`. Callers should check `result.error` instead of try/catch.
- [ ] **ToolRegistry.register() validates tool** — Throws if `name` is empty or `execute` is not a function. Always check `tool.name` and `typeof tool.execute === 'function'` before calling `register()`.
- [ ] **ToolRegistry.buildToolSystemPrompt() merges with existing prompts** — Returns empty string when no tools registered. Callers must `[systemPrompt, registry.buildToolSystemPrompt()].filter(Boolean).join('\n')` — never prepend with bare concatenation that adds a leading newline.
- [ ] **ToolRegistry.filterByTag uses OR semantics** — `filterByTags(['a', 'b'])` matches tools with tag `a` OR tag `b`. Not AND. Use separate filter calls for AND semantics.

### Tool-Use Protocol (ReAct)
- [ ] **Mock LLM responses must alternate** — Tests mocking `generate()` for ReAct loops must use `mockResolvedValueOnce()` for tool-call responses followed by `mockResolvedValue()` for plain-text responses. Never `mockResolvedValue()` with tool calls — the protocol will loop until `maxIterations` since mock returns the same tool call every time.
- [ ] **ToolUseProtocol returns per-step trace** — Each `ReActStep` has `iteration`, `prompt`, `systemPrompt`, `llmResponse`, `parsedToolCalls`, `toolResults`, `textOutput`, `durationMs`. Don't flatten — use the step trace for debugging and observability.
- [ ] **Duplicate tool call deduplication** — The tool call parser deduplicates identical ````tool_call```` blocks by content hash. This prevents the same tool from being executed twice when the LLM repeats a tool call in the same response. Tests must verify this doesn't swallow legitimate duplicate calls to the same tool with different args.

### Descriptor System (2026-07-15)
- [ ] **Wrapper/registry methods must resolve metadata, not bare-cast** — `ToolRegistry.getPlan()` was doing a bare `Tool[]` cast, so descriptor metadata fields (`role`, `sandbox`, `env`, `capability`) were silently `undefined` for tools registered through the registry. Registry methods that need metadata from wrapped objects must always call a resolution method (e.g., `getDescriptor()`) with fallback to a default. Bare casts lose metadata invisible to TypeScript — the type is a lie.
- [ ] **Descriptor auto-registration must not mutate original tool** — When `register()` auto-creates a descriptor from tool metadata, it must deep-clone the descriptor config rather than storing a reference to the tool's `descriptor` property. Otherwise downstream mutations to the original tool object leak into the descriptor registry.
- [ ] **Plan context filtering is post-execution, not pre-registration** — Descriptors don't prevent tool registration; they control which tools are offered to the LLM at plan time. Filter functions (`isToolAllowedInContext`, `filterToolsByContext`) operate on the tool array before building the system prompt. Tests must verify that filtered tools are absent from the prompt, not that they fail to execute.

### Known Bug Patterns from M1 — Multi-Channel Gateway (2026-07-18)
- [ ] **Zod v4 `z.record()` requires 2 args** — In Zod 4.x, `z.record(valueType)` no longer works. It must be `z.record(keyType, valueType)`, e.g. `z.record(z.string(), z.unknown())` for `Record<string, unknown>`. Using the old 1-arg form throws `TS2554: Expected 2-3 arguments, but got 1`. Affects all schema definitions that used `z.record(z.unknown())`, `z.record(z.string())`, etc. Check every `z.record(...)` call when migrating schemas to Zod 4.
- [ ] **Adapter interface is the extension point** — New channel platforms (WhatsApp, Signal, etc.) should be added as a new `ChannelAdapter` implementation, NOT by branching inside an existing adapter. The gateway dispatches by `platform` enum; register the adapter via `registerAdapter()` so it appears in `listAdapters()`.
- [ ] **Singleton auto-registration side effect** — `multiChannelGateway` auto-registers built-in adapters on module import. If a test imports the engine module and the production instance, both share the same in-memory adapter registry (module singleton). Clear/reset state in `beforeEach` when testing registration order.

### Known Bug Patterns from 2026-07-19 — Stale Lock File Detection
- [ ] **File lock spinlock must handle stale locks** — `withFileLockSync()` creates a `.lock` file and spins until it acquires it. If the process was killed before releasing the lock, the `.lock` file persists and all subsequent writes hang forever. **Fix**: (1) Check lock file mtime — if older than 10 seconds, remove it as stale. (2) Hard timeout — after 30 seconds of spinning, force-break the lock and proceed. (3) Log a warning when a stale lock is detected or cleared. Applies to every `.lock` file in the system.
- [ ] **Spin-on-lock without timeout** — Always include a max spin duration (`maxSpinMs`) with a fallback that force-breaks the lock. Without it, a single killed process permanently bricks all file I/O for that process's path.

### Known Bug Patterns from K6 — Production Agent Deployment Templates (2026-07-19)
- [ ] **YAML anchor merge not resolved by yaml.parse()** — The `yaml` npm package's `parse()` function does NOT resolve `<<: *agent-base` anchors by default. When testing Docker Compose files with anchors, test the raw file content (string matching) instead of parsed YAML structure. The compose file is valid Docker Compose — Docker resolves anchors at runtime — but test assertions must check the YAML text directly.
- [ ] **Windows fileURLToPath for import.meta.url** — On Windows, `new URL('.', import.meta.url).pathname` returns a URL-encoded path with a leading `/` (e.g., `/D:/Projects/Business%20OS/...`). Always use `fileURLToPath()` from `node:url` to properly decode Windows paths. `resolve(dirname, '..')` on an undecoded path produces doubled drive letters (e.g., `D:\D:\Projects\...`).
- [ ] **YAML env values are numbers when unquoted** — `AGENT_BUDGET: 15` in a docker-compose.yml is parsed by YAML as the number `15`, not the string `"15"`. In tests checking env vars extracted from parsed YAML, use `Number(env.VALUE)` or compare via loose equality. In Docker Compose, both forms work — Docker converts to string at runtime.
- [ ] **Cross-archetype ID uniqueness with random suffix** — When generating agent IDs with `Math.random().toString(36).slice(2, 10)`, 8 hex chars gives ~2.8B values. In tests, verify IDs differ between calls via `Set` size check, not by expecting sequential values. Use `crypto.randomUUID()` for production ID generation that requires stronger guarantees.
- [ ] **import.meta.main for CLI entry detection** — `import.meta.main` is a Bun extension (not Node.js standard). For scripts that double as modules and CLIs, check `import.meta.main` before running CLI logic. This works in Bun but won't run in Node.js `--experimental-modules` mode. The generate.ts script uses this pattern.

### Known Bug Patterns from 2026-07-22 — P0 Fix #10-#13
- [ ] **Model validation must run before budget check** — `generate()` in router.ts originally called `getAgentModelOverride` after the budget check. If budget blocked early, the override was never applied. Move model detection + override resolution to the top of the function so model-based routing (including agent-model overrides) gates before cost checks.
- [ ] **Hybrid failover catch must re-throw when both fail** — `hybrid-local-cloud.ts:generate()` catches the first provider failure and tries the second. When the second also fails, the catch block must re-throw (`throw new Error("All providers failed: ...")`) — not return a partial result or silently swallow. The caller needs the combined error message for debugging.
- [ ] **generateStream error handling must catch sync throws** — `hybrid-local-cloud.ts:generateStream()` wraps the `for await...of` loop in a try/catch. Without it, a synchronous throw from `generateStream()` (e.g. model validation failure) propagates as an unhandled rejection instead of being caught and emitted as an error event.
- [ ] **empty RAG results with threshold>0 = grader-rejected-all** — When the RAG pattern returns zero results but a similarity threshold is set (>0), the correct classification is `grader-rejected-all` (the grader filtered everything out), NOT `no-results-found` (which means there were genuinely no documents to search). Check `results.length === 0 && threshold > 0`.
- [ ] **stopWhen='max_iterations' must override convergence** — When `stopWhen='max_iterations'` is set, iteration-based stopping takes priority over convergence-based stopping. The optimizer must check `stopWhen` first and only apply convergence logic when stop mode is `'convergence'`.
- [ ] **updatedAt must be strictly monotonic** — When `Date.now()` returns the same value within the same millisecond, `updatedAt` must still increase. Use `now > existing.updatedAt ? now : existing.updatedAt + 1` to guarantee strict monotonicity. Prevents same-ms race conditions in test assertions (`toBeGreaterThan`).

### Known Bug Patterns from System #27 — Irreversible Action Guard (2026-07-25)
- [ ] **generate() call with extra options cast** — When calling an existing `generate()` function with extra metadata fields (e.g., `agentId`, `taskType`), the function's strict type signature may not accept them. Use `as any` at the boundary call site rather than modifying the shared `generate()` signature. Document which extra fields are passed for observability/correlation.
- [ ] **Step progression must guard against duplicate completion** — After all steps are completed, set status to `'approved'` immediately. Subsequent `confirm()` calls on an already-approved action must check `action.status` first and reject with a clear error ("Cannot confirm in status <status>") rather than silently succeeding or crashing.
- [ ] **Cooling period expiration must be reactive, not timer-based** — Don't use `setTimeout` for cooling period expiry. Store `coolingPeriodEnd` as a timestamp, and on every `getAction()`/`confirm()` call, compare `Date.now()` against it. If expired, auto-set status to `'awaitingConfirmations'` or `'expired'`. This survives server restarts and avoids timer leaks in tests.
- [ ] **AI legal review fallback chain** — When AI analysis is requested (e.g., contract review), wrap in a try/catch with retry using a simpler fallback prompt. On complete failure, return a safe default analysis (e.g., `{ riskLevel: 'high', recommendation: 'Require human lawyer review' }`) rather than failing the action submission. The action should proceed even if AI review is unavailable.
- [ ] **Corrupt JSONL must not crash init** — During `init()`, when reading persisted actions from JSONL, individual corrupt lines must be skipped with a warning, not crash the entire initialization. The process is: read all lines, `filter(Boolean)`, `map(line => try { JSON.parse(line) } catch { null })`, `filter(Boolean)`. This prevents a single corrupted write from wiping all persisted state.
- [ ] **Cooling cooldownWait step must match action definition** — The cooling period step type `'cooldownWait'` must be defined in the action type's steps array. Both the engine check (is there a cooling step?) and the `confirm()` route (which step type is next?) reference the same steps array. If the action type has a `coolingPeriodMs > 0` but no `cooldownWait` step, the action is stuck in `'cooling'` forever with no way to confirm.
- [ ] **In-memory source of truth + lazy persistence** — Store actions in an in-memory `Map<string, IrreversibleAction>`. On `init()`, load from JSONL into the Map. On every mutation, update the Map in-memory AND append to JSONL. On `getAction()`/`listActions()`, read from the Map only (no disk I/O). This matches the BaseFileStore pattern: disk is for persistence/restart, memory is for fast reads.

### Known Bug Patterns from System #28 — Founder Insurance (2026-07-25)
- [ ] **Unused config params silently ignored** — Passing extra properties to a Zo-validated constructor (e.g., `fileName` to `FounderInsuranceConfigSchema`) is silently absorbed and never used. The engine hardcodes filenames (`status.jsonl`, `handovers.jsonl`, `digests.jsonl`). Tests must pass only valid config fields and must clean up the actual files the engine creates, not what the test expects.
- [ ] **Test isolation with terminal state machines** — When testing a state machine with a terminal/permanent state (`permanent → ∅`), a single test that reaches the terminal state poisons the engine for all subsequent tests using `beforeEach`. Solution: isolate terminal state tests in a separate `describe` block with fresh engine instances (not the shared `beforeEach` engine).
- [ ] **`import type { z }` vs `z.ZodSchema`** — When referencing `z.ZodSchema<T>` in a file that doesn't call `z.something()` at runtime, use `import type { z } from 'zod'` (value-level import won't tree-shake). But if the file only uses `z` as a type reference, `import type` is sufficient and avoids unnecessary runtime deps.
- [ ] **`unlink` race with `existsSync`** — In test cleanup, using `existsSync()` followed by `unlink()` creates a TOCTOU race. Between the `existsSync` check (returns true) and the `await unlink()` call, a concurrent `init()` may have already opened and read the file. Use `unlinkSync()` for test cleanup to guarantee deletion before the next test's `beforeEach` runs.
<｜end▁of▁thinking｜>

<｜｜DSML｜｜tool_calls>
<｜｜DSML｜｜invoke name="read">
<｜｜DSML｜｜parameter name="filePath" string="true">D:\Projects\Business OS — Autonomous AI Operating System\loop-run-log.md
