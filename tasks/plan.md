# Implementation Plan: #30 — Acquisition Readiness Package

## Overview

Build an Acquisition Readiness Engine that compiles 8 structured sections of due diligence data from existing systems into a single downloadable readiness package. Designed for M&A scenarios where the business must be transferable in weeks.

**Module:** `server/acquisition-readiness/` (6 files)
**Pattern:** Follows #28/#29 5-file flat structure + tests
**Prefix:** `arp_` (Acquisition Readiness Package)
**No clash:** existing `server/acquisition/` is System #33 (Customer Acquisition Engine) — separate concern.

## Architecture Decisions

- **Engine collects at call time** — no pre-computation or stale cache. The readiness snapshot must be current.
- **Each section has a dedicated collector function** — clean separation, easy to extend, graceful degradation when a source system is unavailable.
- **JSON output** with a markdown export convenience route. No PDF dependency added.
- **Named `acquisition-readiness`** everywhere to avoid collision with `server/acquisition/` (System #33).

## Section Collectors (8 total)

| Section | Source System | Data Collected |
|---------|--------------|----------------|
| **docs** | None (generated) | System inventory: list all registered modules, their versions, routes, barrel exports |
| **sops** | `server/sop/store.ts` (getAllSops) | Total SOPs, enabled/disabled counts, categories, recent execution history |
| **financials** | `server/unit-economics/` | Revenue, LTV/CAC, gross margin, profitability trends, cost breakdown |
| **dependencies** | `package.json` + `server/` scan | npm packages, internal module dependency map, external service dependencies |
| **security** | `server/backup.ts` (getBackupHealth) + policy store | Backup health, encryption status, policy compliance stats, audit integrity |
| **audit** | `server/agents/security/audit-trail.ts` | Total audit entries, entry types breakdown, integrity verification status |
| **vendors** | `server/agents/routing/cost-tracker.ts` + `health-monitor.ts` | AI providers, their pricing, uptime stats, total spend |
| **infrastructure** | `server/observability/` health check | System health status, uptime, subsystems list, circuit breaker states |

## Task List

### Task 1: Types & Schemas
- **Files:** `server/acquisition-readiness/types.ts`
- **Acceptance:** Zod schemas for all 8 sections, the full readiness package, collector config, health response
- **Verify:** `bun test server/acquisition-readiness/engine.test.ts`
- **Scope:** S (1 file)

### Task 2: Section Collectors
- **Files:** `server/acquisition-readiness/collectors.ts`
- **Acceptance:** 8 collector functions, each returning its typed section data, with graceful degradation (null/empty on missing source system)
- **Verify:** `bun test server/acquisition-readiness/engine.test.ts`
- **Scope:** M (1 file, ~300 lines)

### Task 3: Engine
- **Files:** `server/acquisition-readiness/engine.ts`
- **Acceptance:** `AcquisitionReadinessEngine` with `generateReadinessPackage()`, `getSection()`, `getHealth()`, `exportAsMarkdown()`, singleton factory
- **Verify:** `bun test server/acquisition-readiness/engine.test.ts`
- **Scope:** M (1 file, ~100 lines)

### Task 4: Routes
- **Files:** `server/acquisition-readiness/routes.ts`
- **Acceptance:** 5 Hono endpoints at `/api/acquisition-readiness`: GET `/package` (full), GET `/sections/:name`, POST `/export/markdown`, GET `/health`, POST `/seed`
- **Verify:** `bun test server/acquisition-readiness/engine.test.ts`
- **Scope:** M (1 file, ~120 lines)

### Task 5: Index + Wiring
- **Files:** `server/acquisition-readiness/index.ts` + `server/index.ts`
- **Acceptance:** Barrel exports, `initAcquisitionReadiness()` singleton, mounted at `/api/acquisition-readiness`, shutdown hook
- **Verify:** `bun test server/acquisition-readiness/engine.test.ts`
- **Scope:** S (1 file + 3-line edit)

### Checkpoint: All Tasks
- [ ] All tests pass (20+ tests, zero failures)
- [ ] Zero regressions in existing tests
- [ ] `bun test` runs clean

### Task 6: Tests
- **Files:** `server/acquisition-readiness/engine.test.ts`
- **Acceptance:** 20+ tests covering: full package generation, each section individually, worst-case (all collectors fail), partial failure (some collectors fail), edge cases (empty system, no data), markdown export formatting
- **Verify:** `bun test server/acquisition-readiness/engine.test.ts`
- **Scope:** M (1 file, ~350 lines)

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Source system not initialized | Empty section = misleading report | Graceful degradation: null section with "not available" flag |
| Slow collectors (N systems queried) | Slow response | Each collector has its own try/catch, parallel execution via Promise.all |
| `server/acquisition/` namespace clash | Confusion with System #33 | Use `acquisition-readiness` everywhere (folder, routes, prefix) |
| Corrupt source data from system under load | Incomplete snapshot | Each collector returns null on error, engine logs failures, report shows which sections succeeded |

## Open Questions
- None — spec is clear and pattern is established.
