# Test Failures Report — `npm run test:ci`

**Date:** 2026-07-22
**Summary:** 7035 pass · 6 fail · 115937 expect() · 264 files · ~135s

---

### 1. ✅ FIXED — `server\ai\__tests__\engine.test.ts:375`
**Test:** Cost - agent model override integration > generate checks getAgentModelOverride when no model passed  
**Error (fixed):** Expected promise that rejects — Received promise that resolved (Promise { <resolved> })  
**Fix:** Removed `.rejects.toThrow()` — `generate()` falls through to routing when no model is given, which is correct behavior. Just await normally and verify the spy was called.  
**Line:** 375

### 2. ✅ FIXED — `server\ai\__tests__\engine.test.ts:383`
**Test:** Cost - agent model override integration > override model is used when getAgentModelOverride returns a value  
**Error (fixed):** Expected promise that rejects — Received promise that resolved (Promise { <resolved> })  
**Fix:** Changed prompt from `'hi'` to `'override test unique prompt'` — the first test's `generate('hi')` now resolves (after fix #1), seeding the response cache. The second test hit the cache before reaching the override logic. A unique prompt avoids collision.  
**Line:** 383

### 3. ✅ FIXED — `server\agents\routing\__tests__\hybrid-local-cloud.test.ts:99`
**Test:** HybridLocalCloud > generate > throws when both local and cloud fail  
**Error (fixed):** Expected promise that rejects — Received promise that resolved (Promise { <resolved> })  
**Fix:** Mocked `router.generate` to reject in `beforeEach` — cross-file module state (router.ts singletons) leaked into this test, causing `generate()` to resolve instead of throw. Isolating via `vi.spyOn(router, 'generate').mockRejectedValue(...)` with `vi.restoreAllMocks()` in `afterEach`.  
**Line:** 99

### 4. ✅ FIXED — `server\agents\routing\__tests__\hybrid-local-cloud.test.ts:107`
**Test:** HybridLocalCloud > generate > auto-escalation path throws when cloud unavailable  
**Error (fixed):** Expected promise that rejects — Received promise that resolved (Promise { <resolved> })  
**Fix:** Same as #3 — both tests in the same describe block share the mock setup.  
**Line:** 107

### 5. ✅ FIXED — `server\agents\routing\__tests__\provider-failover.test.ts:102`
**Test:** ProviderFailover > generate attempts all targets and returns result  
**Error (fixed):** `expect(received).toBeGreaterThanOrEqual(expected)` — Expected: >= 2, Received: 1  
**Fix:** Mocked `router.generate` to reject — same cross-file state issue. `ProviderFailover.generate` was resolving instead of failing through all targets.  
**Line:** 102

### 6. ✅ FIXED — `server\agents\routing\__tests__\provider-failover.test.ts:146`
**Test:** ProviderFailover > returns failed result when all targets fail  
**Error (fixed):** `expect(received).toBe(expected)` — Expected: false, Received: true  
**Fix:** Same mock covers this test. `result.succeeded` was `true` because `generate` resolved. With mock, all targets fail and `succeeded` is `false`.  
**Line:** 146
