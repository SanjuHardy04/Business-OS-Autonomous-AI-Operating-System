# Spec: #30 — ACQUISITION READINESS PACKAGE

## Objective

Compile 8 structured sections of due diligence data from existing systems into a single downloadable readiness package for M&A scenarios. The business must be transferable in weeks — every buyer or successor needs clean financials, documented SOPs, security posture, dependency maps, audit trails, vendor contracts, and an infrastructure map without hunting through the system.

**User:** A successor, acquirer, or M&A advisor evaluating the business.

**Success:** One API call produces a complete readiness snapshot covering all 8 sections, with graceful degradation when source systems are unavailable.

## Tech Stack

- TypeScript 5, Bun 1.3.14
- Zod for runtime validation
- Hono for HTTP routes
- `bun:test` + `bun:test-mock` for testing
- No persistence layer (call-time collection from existing systems)
- No AI dependency (pure data aggregation)

## Commands

```
Build:     npx tsc --noEmit
Test:      bun test server/acquisition-readiness/__tests__/engine.test.ts
Test all:  bun test
Dev:       bun run server/index.ts
```

## Project Structure

```
server/acquisition-readiness/
├── types.ts         # Zod schemas for all 8 sections, package envelope, config, health
├── collectors.ts    # 8 collector functions — one per section, each returning typed data
├── engine.ts        # AcquisitionReadinessEngine class — orchestrates collection, formats output
├── routes.ts        # Hono endpoints — receives engine instance
├── index.ts         # Singleton lifecycle: init/getEngine/shutdown + barrel exports
└── __tests__/
    └── engine.test.ts  # 20+ tests
```

Wiring: `server/index.ts` — import `{ initAcquisitionReadiness, shutdownAcquisitionReadiness }`, mount at `/api/acquisition-readiness`.

**No clash:** Existing `server/acquisition/` is System #33 (Customer Acquisition Engine) — separate concern. Named `acquisition-readiness` everywhere.

## Architecture Pattern

Follows the established module pattern from #27/#28/#29:

```
index.ts              → singleton init/shutdown/getEngine + barrel exports
  ├── types.ts        → Zod schemas, enums, defaults, config, response types
  ├── collectors.ts   → 8 collector functions with try/catch graceful degradation
  │   └── types.ts    → (imports section types)
  ├── engine.ts       → class with DI (accepts optional generate/collectors override for tests)
  │   └── collectors.ts, types.ts
  └── routes.ts       → Hono routes, accepts engine instance
```

- **Engine DI:** Constructor accepts optional `{ collectors? }` for mockable collection in tests.
- **No JSONL persistence:** Snapshots are generated at call time from live system data.
- **Parallel collection:** All collectors run in parallel via `Promise.allSettled`.

## Section Collectors (8 total)

| # | Section | Source System | Data Collected | Graceful Degradation |
|---|---------|--------------|----------------|---------------------|
| 1 | **docs** | Generated (module scan) | System inventory: registered modules, versions, routes, barrel exports | Returns empty array |
| 2 | **sops** | `server/sop/store.ts` (getAllSops) | Total SOPs, enabled/disabled, categories, recent executions | Returns null, flags unavailable |
| 3 | **financials** | `server/unit-economics/` engine | Revenue, LTV/CAC, gross margin, profitability trends, cost breakdown | Returns null, flags unavailable |
| 4 | **dependencies** | `package.json` + server module scan | npm packages, internal dependency map, external service deps | Returns partial (package.json always available) |
| 5 | **security** | `server/backup.ts` health + policy store | Backup health, encryption status, policy compliance, audit integrity | Returns null, flags unavailable |
| 6 | **audit** | `server/agents/security/audit-trail.ts` | Total entries, types breakdown, integrity verification | Returns null, flags unavailable |
| 7 | **vendors** | `server/agents/routing/cost-tracker.ts` + `health-monitor.ts` | AI providers, pricing, uptime, total spend | Returns empty array |
| 8 | **infrastructure** | `server/observability/` health checks | System health, uptime, subsystems, circuit breaker states | Returns minimal health |

## Core Data Model

### ReadinessSection
```typescript
{
  name: string;           // section identifier
  label: string;          // human-readable name
  data: unknown;          // section-specific data (typed per section)
  available: boolean;     // true if source system was reachable
  collectedAt: string;    // ISO timestamp
  error: string | null;   // error message if unavailable
}
```

### ReadinessPackage
```typescript
{
  id: string;             // UUID
  generatedAt: string;    // ISO timestamp
  totalSections: number;  // 8
  availableSections: number;
  sections: Record<string, ReadinessSection>;
  summary: {
    totalSops: number;
    monthlyRevenue: number;
    totalVendors: number;
    totalDependencies: number;
    auditEntries: number;
    systemUptime: number;
  };
}
```

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/acquisition-readiness/package` | Full readiness snapshot (all 8 sections) |
| GET | `/api/acquisition-readiness/sections/:name` | Single section by name |
| POST | `/api/acquisition-readiness/export/markdown` | Export readiness package as markdown |
| GET | `/api/acquisition-readiness/health` | Engine health + last generation timestamp |
| GET | `/api/acquisition-readiness/sections` | List available sections |

## Collection Lifecycle

```
Request → Promise.allSettled([
  collectDocs(), collectSops(), collectFinancials(),
  collectDependencies(), collectSecurity(), collectAudit(),
  collectVendors(), collectInfrastructure()
]) → Package with per-section available/error flags → Response
```

- All 8 collectors fire in parallel
- Each collector is wrapped in try/catch — failure of one never blocks others
- Result has `availableSections` count and per-section `available`/`error` fields

## Section Data Shapes

### DocsSection
```typescript
{
  modules: Array<{ name: string; version: string; routes: string[]; exports: string[] }>;
}
```

### SopsSection
```typescript
{
  total: number;
  enabled: number;
  disabled: number;
  categories: string[];
  recentExecutions: number;
}
```

### FinancialsSection
```typescript
{
  monthlyRevenue: number;
  ltvCac: number;
  grossMargin: number;
  profitabilityScore: number;
  trend: 'up' | 'down' | 'stable';
  costBreakdown: { category: string; amount: number }[];
}
```

### DependenciesSection
```typescript
{
  npmPackages: Array<{ name: string; version: string; type: 'dependencies' | 'devDependencies' }>;
  internalModules: string[];
  externalServices: string[];
}
```

### SecuritySection
```typescript
{
  backupHealth: { status: string; lastBackup: string | null };
  encryptionEnabled: boolean;
  policyCompliance: number;
  auditIntegrity: boolean;
}
```

### AuditSection
```typescript
{
  totalEntries: number;
  entryTypes: Record<string, number>;
  integrityVerified: boolean;
}
```

### VendorsSection
```typescript
{
  providers: Array<{ name: string; pricingModel: string; uptimePct: number; totalSpend: number }>;
}
```

### InfrastructureSection
```typescript
{
  status: 'healthy' | 'degraded' | 'unhealthy';
  uptime: number;
  subsystems: Array<{ name: string; status: string }>;
  circuitBreakers: Array<{ name: string; state: string }>;
}
```

## Testing Strategy

- Framework: `bun:test` with `mock` module
- Test file: `server/acquisition-readiness/__tests__/engine.test.ts`
- Coverage targets: engine core 100%, collectors via mock, routes via engine integration

### Test Scenarios
- Full package generation — all 8 collectors succeed
- Each section individually — verify correct data shape
- Worst-case — all collectors fail, empty package with errors
- Partial failure — some collectors fail, others return data
- Single section retrieval — `getSection('financials')`
- Markdown export — verify markdown format output
- Engine health — verify health endpoint response
- Collector graceful degradation — mock throw, verify null + error flag
- Dependencies section — verify package.json parsing
- Edge cases: empty system, no SOPs, zero financials

## Boundaries

- **Always:** Validate all inputs with Zod. Wrap each collector in try/catch. Run parallel collection. Run full test suite before marking done.
- **Ask first:** Adding new sections to the package. Changing the collection strategy from parallel to sequential. Adding persistence (caching).
- **Never:** Block the full package because one collector failed. Modify data in source systems during collection. Return stale data without a fresh collection.

## Success Criteria

- [ ] 8 collector functions defined with correct data shapes
- [ ] Full package generation in parallel — worst-case ~500ms
- [ ] Graceful degradation: any collector failure returns null with error flag
- [ ] Markdown export endpoint produces readable output
- [ ] All tests pass (20+), zero regressions
- [ ] TS compiles with zero errors
- [ ] Wired into `server/index.ts` at `/api/acquisition-readiness`
