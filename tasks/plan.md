# Implementation Plan: S10 Shields/Security Sealing

## Overview
Seal 10 mutable security modules against runtime tampering by agents. A cryptographic seal hash captures all security-sensitive state; any mutation while sealed breaks the seal → immediate audit alert. Unsealing requires L6 founder authority.

## Architecture Decisions
- **Hash-based seal (not Object.freeze):** Allows controlled unseal → mutate → reseal for legitimate operations (config rollout, hot-reload). Single global seal for v1 (all modules sealed/unsealed together).
- **Authority levels from governance/types.ts:** L1-L6 already defined; S10 makes them real enforcement gates. Fortress middleware (X-Founder-Key) composes with shield middleware for route-level auth.
- **Selective field shielding:** AgentConfig only shields `autonomyLevel`, `systemPrompt`, `apiKey`, `toolNames` — not name, role, icon.
- **Audit on every transition:** Seal/unseal/broken-seal → logged to both audit trails.
- **ShieldEngine init contract:** Eager singleton that auto-initializes on first import. `checkSeal()` is no-op if seal was never created (returns undefined). Modules call `checkSeal()` unconditionally.
- **Hash computation coupling:** The route handler collects all 10 module snapshots and passes them to `ShieldEngine.seal(snapshots)`. ShieldEngine does NOT import the 10 modules — explicit coupling at the route layer, owned by `shield-routes.ts`.

## 10 Shield Points

| # | Module | File | Mutation Points |
|---|--------|------|----------------|
| 1 | Permissions Config | `server/mcp/permissions.ts` | `setPermissionsConfig`, `setAgentPermission`, `removeAgentPermission`, `clearAuditLog`, `resetRateLimitWindows` |
| 2 | Tool Access | `server/agents/security/tool-access.ts` | `setToolAccessConfig`, `updateToolAccessConfig`, `setToolAccessPolicy`, `removeToolAccessPolicy`, `resetRateCounters` |
| 3 | Permission Manager | `server/agents/security/permissions.ts` | `defineRole`, `assignRole`, `removeRole`, `removeAssignment`, `clearCache` |
| 4 | Credential Manager | `server/agents/security/credential-manager.ts` | `addCredential`, `removeCredential`, `setPoolStrategy`, `rotateCredential`, `markExpired`, `setRefreshCallback` (prototype-bypass noted: also freeze prototype after seal) |
| 5 | Dangerous Tool Guard | `server/agents/security/dangerous-tools.ts` | `setRules`, `approve` |
| 6 | Agent Config Store | `server/agents/agent-config-store.ts` | `save()` (shielded fields), `delete()`, `clear()`, `reset()` |
| 7 | Audit Trail | `server/agents/security/audit-trail.ts` | `clear`, `importChain` (seal-checked + L5 additive) |
| 8 | Governance Audit | `server/governance/audit.ts` | `clearAuditLog` (note: file-persisted, filesystem-level protection out of scope) |
| 9 | Bridge | `server/mcp/bridge.ts` | `resetCircuitBreaker`, `setManifestStore`, `resetBridgeObservability` (preserve circuit breaker state) |
| 10 | Sandbox Config | `server/agents/security/sandbox-store.ts` | `setSandboxConfig`, `resetStore` |

## Task List

### Phase A — Core Shield Infrastructure
- [ ] Task 1: Shield types + constants (`shield-types.ts`) — SealState, ShieldToken, ShieldPoint constants for 10 modules
- [ ] Task 2: ShieldEngine — singleton, seal(moduleSnapshots), unseal(callerId), verifySeal(), computeHash(snapshots), checkSeal() (no-op if never sealed)
- [ ] Task 3: Authority middleware from governance/types.ts (`shield-middleware.ts`) — requireAuthority(action, minLevel)

### Checkpoint: Core Infrastructure
- [ ] All 3 files compile
- [ ] ShieldEngine tests pass (seal, verify (match), verify (tamper), double-seal, unseal)
- [ ] Authority middleware tests pass (all 6 levels, insufficient authority)

### Phase B — Module Integration
- [ ] Task 4: Wire shield into server/mcp/permissions.ts + agents/security/tool-access.ts (5+5 mutation points)
- [ ] Task 5: Wire shield into agents/security/permissions.ts (PermissionManager — 5 mutation points)
- [ ] Task 6: Wire shield into credential-manager.ts (6 mutation points — remove getCredential, freeze prototype on seal)
- [ ] Task 7: Wire shield into dangerous-tools.ts (2 mutation points)
- [ ] Task 8: Wire shield into agent-config-store.ts (save shielded fields + delete/clear/reset)
- [ ] Task 9: Wire shield into audit-trail.ts + governance/audit.ts (clear/importChain seal-checked, L5 additive)
- [ ] Task 10: Wire shield into bridge.ts + sandbox-store.ts (3+2 mutation points, preserve circuit breaker on bridge reset)

### Checkpoint: Module Integration
- [ ] All 10 modules reject mutations when sealed
- [ ] Broken seal detected and audit-logged on any mutation attempt
- [ ] Existing tests pass (zero regressions)

### Phase C — Routes, Tests, Final Verify
- [ ] Task 11: Shield routes (seal, unseal, status, integrity) + mount in server/index.ts
- [ ] Task 12: Full test suite (50+ tests covering all 10 modules + seal lifecycle)
- [ ] Task 13: Full regression — capture test count baseline pre-implementation, all tests pass

### Checkpoint: Complete
- [ ] 50+ new shield tests pass
- [ ] All existing tests pass (zero regressions)
- [ ] STATE.md updated
- [ ] loop-run-log.md appended

## Risks and Mitigations
| Risk | Impact | Mitigation |
|------|--------|------------|
| Breaking existing tests by modifying 10 modules | High | Shield check must be no-op when no seal is active (checkSeal returns undefined if never sealed) |
| Performance overhead of hash verification on every mutation | Low | Hash computed once at seal time; verification is simple string comparison |
| Circular dependency (shield imports from modules, modules import from shield) | Medium | Shield types are standalone; engine imports no modules; modules import only shield-types + call checkSeal() |
| L6 authority check needs a way to determine caller's level | Medium | Start with explicit `requiredLevel` parameter in shield middleware; compose with fortress X-Founder-Key at route level |
| Global seal: unseal opens ALL modules during mutation window | Low | Acceptable for v1. Attack window = milliseconds to minutes. Logged to both audits. |
| getCredential not shielded (read, not mutation) | Low | Credential reads are allowed while sealed. Contract is seal against tampering, not seal against reading. Can be added in v2. |
| File-persisted governance audit can be tampered at filesystem level | Low | Filesystem-level protection out of scope for S10. Shield blocks the clearAuditLog API path. |
| setRefreshCallback bypasses method-level guard via prototype mutation | Medium | ShieldEngine.freezePrototypes() called on seal to Object.freeze all shielded class prototypes |

## Open Questions
- (none — reviewed with doubt-driven-development)
