# 📋 Bug Fixing Log

**Rule:** Every bug fix → append entry here. Keep it clean and scannable.

---

## Entry #001 | 2026-07-09 | Thu | 🔴 Task 1
**System:** trust, policy, approval, events, knowledge, accountability, priority, hallucination
**Files:** `server/trust/store.ts`, `server/policy/store.ts`, `server/approval/store.ts`, `server/events/store.ts`, `server/knowledge/store.ts`, `server/accountability/store.ts`, `server/priority/store.ts`, `server/hallucination/store.ts`
**Bug:** All 8 stores had custom race conditions, no mutexes, cache-before-write patterns, no file locking, missing fsync
**Fix:** Refactored all 8 to extend `BaseFileStore` — per-file mutex, atomic writes with fsync, read-time caching with `invalidateCache()`, proper file locking
**Tests:** 355/355 pass

---

## Entry #002 | 2026-07-09 | Thu | 🟠 Task 2
**System:** All 26 API route files
**Files:** `server/routes/agents.ts` + 25 other route files
**Bug:** ~40+ missing try/catch crash vectors (I/O error crashes server) + ~15+ missing input validation (`parseInt("abc")` = NaN)
**Fix:** Refactored 26 routes to `createHandler()` (global error catch → structured 5xx), `safeInt()` (NaN-safe default+clamp), `validateBody()` (Zod), `parseBody()` (safe JSON parse)
**Tests:** All route tests pass

---

## Entry #003 | 2026-07-09 | Thu | 🟡 Task 3
**System:** Server middleware stack
**Files:** `server/middleware/rate-limiter.ts`, `server/middleware/response-cache.ts`, `server/index.ts`
**Bug:** No rate limiting (DOS vulnerability) + no GET response caching (redundant compute)
**Fix:** Sliding-window rate limiter per IP/agentId (Retry-After + X-RateLimit-* headers) + GET response cache (5s TTL, X-Cache HIT/MISS, pattern invalidation) — plugged into middleware stack
**Tests:** 16/16 pass

---

## Entry #004 | 2026-07-09 | Thu | 🔵 Task 4
**System:** Business OS Bible (docs)
**Files:** `docs/THE_BUSINESS_OS_BIBLE.md`
**Bug:** Bible referenced 131 systems (15 built) — project now has 154 systems (22 built). Header, Appendix E table, closing tagline all stale
**Fix:** Updated header to v1.2 (154/22 built), Appendix E title + rows + counts, closing tagline
**Tests:** N/A (docs only)

---

## Entry Template

```
## Entry #N | YYYY-MM-DD | Day | 🔴/🟠/🟡/🔵 Task/Manual
**System:** system name
**Files:** `path/file.ts:line`
**Bug:** what the bug was
**Fix:** what was done to fix it
**Tests:** test results
```
