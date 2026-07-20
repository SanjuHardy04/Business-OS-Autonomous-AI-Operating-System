# S10 Shields/Security Sealing — Task List

## Phase A: Core Infrastructure (Tasks 1-3)

### Task 1: Shield Types + Constants
- **Description:** Create shield-types.ts with SealState, ShieldToken, ShieldPoint, and config constants for all 10 modules.
- **Acceptance:**
  - SealState: 'sealed' | 'unsealed' | 'broken'
  - ShieldToken: { hash: string, timestamp: number, sealedBy: string, modules: string[] }
  - ShieldPoint interface: module name, file path, mutation functions
  - All 10 shield points defined as constants
- **Verify:** compile check, test file
- **Files:** `server/shields/shield-types.ts`, `server/shields/index.ts`
- **Scope:** Small (2 files)

### Task 2: ShieldEngine — Singleton Seal Lifecycle
- **Description:** Build the core seal engine with init contract: eager singleton, no-op when never sealed.
- **Acceptance:**
  - `getInstance()` returns singleton; `resetForTest()` for test isolation
  - `computeHash(snapshots: ModuleSnapshot[])` returns deterministic SHA-256 hex string
  - `seal(snapshots, sealedBy)` captures snapshots, stores hash, sets state=sealed, returns ShieldToken
  - `verifySeal()` recomputes hash from stored snapshots, returns { intact: boolean, state: SealState }
  - `unseal(callerId)` clears seal state, logs to both audits, returns void
  - `checkSeal()` throws ShieldError if sealed; returns undefined if never sealed (no-op)
  - `isSealed()` returns boolean
  - `getSealState()` returns current SealState + ShieldToken if sealed
  - Broken seal: if any mutation occurred while sealed, next verifySeal() detects mismatch
- **Verify:** `bun test server/shields/__tests__/shield-engine.test.ts`
- **Files:** `server/shields/shield-engine.ts`, `server/shields/__tests__/shield-engine.test.ts`
- **Scope:** Medium (2 files)
- **Dependencies:** Task 1

### Task 3: Authority Middleware
- **Description:** Create shield-middleware.ts enforcing AuthorityLevel from governance/types.ts (L1-L6).
- **Acceptance:**
  - `requireAuthority(action: string, minLevel: AuthorityLevel)` — resolves caller's level, rejects if insufficient
  - `resolveCallerAuthority(callerId: string)` — looks up agent's role from PermissionManager, maps to authority level
  - Returns typed ShieldError on failure
  - All 6 levels respected (L6 > L5 > ... > L1)
- **Verify:** `bun test server/shields/__tests__/shield-middleware.test.ts`
- **Files:** `server/shields/shield-middleware.ts`, `server/shields/__tests__/shield-middleware.test.ts`
- **Scope:** Medium (2 files)
- **Dependencies:** Task 1

## Checkpoint A: Core Infrastructure
- [ ] All files compile
- [ ] ShieldEngine: seal, verify (match), verify (tamper), double-seal, unseal, no-op-when-uninitialized
- [ ] Authority middleware: all 6 levels, insufficient authority rejection

## Phase B: Module Integration (Tasks 4-10)

### Task 4: Wire Shield into MCP Permissions + Tool Access
- **Description:** Add checkSeal() at 5 mutation points in server/mcp/permissions.ts + 5 in server/agents/security/tool-access.ts.
- **Acceptance:**
  - `setPermissionsConfig()` throws when sealed
  - `setAgentPermission()`, `removeAgentPermission()` throw when sealed
  - `clearAuditLog()`, `resetRateLimitWindows()` throw when sealed
  - All 5 tool-access.ts functions throw when sealed
  - All operations work normally when unsealed
  - Existing tests pass (no-op when not sealed)
- **Verify:** `bun test server/mcp/__tests__/permissions.test.ts` `bun test server/mcp/__tests__/tool-access.test.ts`
- **Files:** `server/mcp/permissions.ts`, `server/agents/security/tool-access.ts`
- **Scope:** Medium (2 files)
- **Dependencies:** Task 2

### Task 5: Wire Shield into PermissionManager (agents/security/permissions.ts)
- **Description:** Add checkSeal() at 5 mutation points in agents/security/permissions.ts.
- **Acceptance:**
  - `defineRole()`, `assignRole()`, `removeRole()`, `removeAssignment()`, `clearCache()` throw when sealed
  - All operations work normally when unsealed
- **Verify:** `bun test server/agents/security/__tests__/permissions.test.ts`
- **Files:** `server/agents/security/permissions.ts`
- **Scope:** Small (1 file)
- **Dependencies:** Task 2

### Task 6: Wire Shield into Credential Manager
- **Description:** Add checkSeal() at 6 mutation points. Note: getCredential NOT shielded (read). Add prototype freeze on seal to block setRefreshCallback bypass.
- **Acceptance:**
  - `addCredential()`, `removeCredential()` throw when sealed
  - `setPoolStrategy()`, `rotateCredential()`, `markExpired()` throw when sealed
  - `setRefreshCallback()` throws when sealed (and prototype is frozen)
  - `getCredential()` works normally when sealed (read, not mutation)
  - All operations work normally when unsealed
- **Verify:** `bun test server/agents/security/__tests__/credential-manager.test.ts`
- **Files:** `server/agents/security/credential-manager.ts`
- **Scope:** Small (1 file)
- **Dependencies:** Task 2

### Task 7: Wire Shield into Dangerous Tool Guard
- **Description:** Add checkSeal() at 2 mutation points.
- **Acceptance:**
  - `setRules()` throws when sealed
  - `approve()` throws when sealed
  - All operations work normally when unsealed
- **Verify:** `bun test server/agents/security/__tests__/dangerous-tools.test.ts`
- **Files:** `server/agents/security/dangerous-tools.ts`
- **Scope:** Small (1 file)
- **Dependencies:** Task 2

### Task 8: Wire Shield into Agent Config Store
- **Description:** Add checkSeal() in save() for shielded fields. Add checkSeal() for delete/clear/reset.
- **Acceptance:**
  - `save()` throws when sealed AND config changes autonomyLevel, systemPrompt, apiKey, or toolNames
  - `save()` succeeds when sealed AND only non-shielded fields change
  - `delete()`, `clear()`, `reset()` throw when sealed
  - All operations work normally when unsealed
- **Verify:** `bun test server/agents/__tests__/agent-config-store.test.ts`
- **Files:** `server/agents/agent-config-store.ts`
- **Scope:** Small (1 file)
- **Dependencies:** Task 2

### Task 9: Wire Shield into Audit Trails
- **Description:** seal-check clear/importChain in audit-trail.ts + L5 additive gate. seal-check clearAuditLog in governance/audit.ts + L5 additive.
- **Acceptance:**
  - `auditTrail.clear()` seal-checked AND L5-gated
  - `auditTrail.importChain()` seal-checked AND L5-gated
  - `governanceAudit.clearAuditLog()` seal-checked AND L5-gated
  - `append()` works without restriction (append-only is the point)
  - Test setup: use `setDataDirOverride()` for governance audit tests per existing convention
- **Verify:** `bun test server/agents/security/__tests__/audit-trail.test.ts` `bun test server/governance/__tests__/audit.test.ts`
- **Files:** `server/agents/security/audit-trail.ts`, `server/governance/audit.ts`
- **Scope:** Small (2 files)
- **Dependencies:** Task 2, Task 3

### Task 10: Wire Shield into Bridge + Sandbox
- **Description:** Add checkSeal() at 3 bridge mutation points + 2 sandbox mutation points. Preserve circuit breaker state on bridge reset.
- **Acceptance:**
  - `resetCircuitBreaker()` throws when sealed
  - `setManifestStore()` throws when sealed
  - `resetBridgeObservability()` throws when sealed (preserve circuit breaker state)
  - `setSandboxConfig()`, `resetStore()` throw when sealed
  - All operations work normally when unsealed
- **Verify:** `bun test server/mcp/__tests__/bridge.test.ts` `bun test server/agents/security/__tests__/sandbox-store.test.ts`
- **Files:** `server/mcp/bridge.ts`, `server/agents/security/sandbox-store.ts`
- **Scope:** Small (2 files)
- **Dependencies:** Task 2

## Checkpoint B: Module Integration
- [ ] All 10 modules reject mutations when sealed
- [ ] Broken seal detected and audit-logged on any mutation attempt
- [ ] All existing tests pass (zero regressions)

## Phase C: Routes, Tests, Final Verify (Tasks 11-13)

### Task 11: Shield Routes
- **Description:** Create shield-routes.ts with seal, unseal, status, integrity. Mount in server/index.ts.
- **Acceptance:**
  - `POST /api/shields/seal` — seals all 10 module configs, returns ShieldToken (requires L6 / fortress founderKey)
  - `POST /api/shields/unseal` — unseals, logs audit (requires L6 / fortress founderKey)
  - `GET /api/shields/status` — returns seal state + last sealed timestamp + sealedBy
  - `GET /api/shields/integrity` — returns verifySeal result + per-module hash status
  - Route mounted at `app.route('/api/shields', shieldRoutes)` in server/index.ts
  - All endpoints return proper error responses
- **Verify:** `bun test server/shields/__tests__/shield-routes.test.ts`
- **Files:** `server/shields/shield-routes.ts`, `server/shields/__tests__/shield-routes.test.ts`, `server/index.ts`
- **Scope:** Medium (3 files)
- **Dependencies:** Task 2, Task 3

### Task 12: Full Shield Test Suite
- **Description:** Complete test coverage for all shield behaviors across all 10 modules.
- **Acceptance:**
  - ShieldEngine: seal, unseal, verify (match), verify (tamper), double-seal, unseal-while-unsealed, no-op-when-uninitialized, resetForTest
  - ShieldMiddleware: all 6 authority levels, missing caller, invalid action
  - ShieldRoutes: seal success, unseal success, status, integrity, seal-while-sealed, unseal-while-unsealed, insufficient authority
  - Module integration: each module works sealed + unsealed, broken seal detection per module
- **Verify:** `bun test server/shields/__tests__/` `bun test server/mcp/__tests__/` `bun test server/agents/`
- **Files:** All test files
- **Scope:** Medium (5+ test files)
- **Dependencies:** Tasks 4-11

### Task 13: Full Regression
- **Description:** Capture test count baseline pre-implementation. Run ALL tests. Verify zero regressions.
- **Acceptance:**
  - `bun test --reporter=json` baseline captured before any changes
  - Post-implementation: `bun test` passes 100%
  - Zero regressions from baseline
  - If any test fails → debugging-and-error-recovery
- **Verify:** `bun test`
- **Scope:** Verification only
- **Dependencies:** Tasks 1-12

## Checkpoint C: Complete
- [ ] 50+ new shield tests pass
- [ ] All existing tests pass (zero regressions)
- [ ] STATE.md updated (S10: built [x])
- [ ] loop-run-log.md appended
