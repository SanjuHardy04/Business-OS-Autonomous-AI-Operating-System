# Spec: #25 — UNIT ECONOMICS ENGINE

## Objective
Track, compute, and surface 11 core unit economics metrics in a time-series store with Hono API. Provide profitability scoring, trend analysis, and optimization suggestions. The system lets a solo founder see at a glance: Are we profitable? Where is money leaking? What should I fix first?

## Tech Stack
- TypeScript 5, Hono, Zod, Bun runtime
- JSONL file persistence (same pattern as communications-hub and tasks modules)
- Rule-based optimization engine (no AI dependency)

## Commands
```
Build: npm run build
Test: bun test
TS check: npx tsc --noEmit
Lint: npm run lint
Serve: npm run dev
Module test: bun test server/unit-economics
```

## Project Structure
```
server/unit-economics/
  types.ts              — Zod schemas: MetricSnapshot, MetricType, filters, config
  engine.ts             — UnitEconomicsEngine: JSONL CRUD, derived fields, stats, trends, optimize
  routes.ts             — Hono endpoints at /api/unit-economics
  index.ts              — initUnitEconomics(), shutdownUnitEconomics(), exports
  __tests__/
    engine.test.ts      — Unit and integration tests
```

## Code Style
Follow established module patterns exactly:
- `types.ts`: Zod schemas with `Schema` suffix, exported `type` aliases, const arrays for enums, `DEFAULT_CONFIG`, `generateId()` helper
- `engine.ts`: Class with `Map<K,V>` store, `init()`/`shutdown()` lifecycles, periodic flush, per-key mutex pattern, `ensureInit()` guard, `load()` from JSONL
- `routes.ts`: Hono factory function `createUnitEconomicsRoutes(engine)`, Zod `safeParse` on all inputs, 400/404 patterns
- `index.ts`: Singleton pattern with `init*()`, `shutdown*()`, `get*()` exports

## Testing Strategy
- Framework: `bun:test` (describe/it/expect)
- Location: `server/unit-economics/__tests__/engine.test.ts`
- Coverage targets: engine 100%, routes 90%, types 100%
- Test patterns: create → read → update → delete lifecycle, empty state, invalid inputs, concurrent operations, persistence across init/shutdown/init cycle
- Per metric: verify derived field computation with known inputs

## Boundaries
- **Always:** Validate all inputs with Zod, compute derived fields on write, use per-key mutex for thread safety, flush every 5 seconds
- **Ask first:** Changing schema fields, adding AI-powered optimization, adding frontend dashboard, changing persistence format
- **Never:** Modify server/index.ts patterns, introduce financial rounding errors, use floats for currency (use cents integers), skip tests on derived computations

## Success Criteria
- All 11 metrics storable in a single snapshot
- All 5 derived fields (LTV, churn, gross margin, ad ROI, profitability score) computed automatically on write
- Trends endpoint returns period-over-period deltas
- Optimizer flags: LTV/CAC < 3, gross margin < 60%, churn > 5%, AI cost > 20% revenue, ad ROI < 2x
- ≥25 tests, zero regressions, TS compiles clean

## Metrics Schema

11 **input** metrics:
| Field | Type | Unit |
|-------|------|------|
| revenuePerUser | number | dollars (cents integer) |
| grossMargin | number | percentage 0-100 |
| cac | number | dollars (cents integer) |
| retentionRate | number | percentage 0-100 |
| aiCostPerCustomer | number | dollars (cents integer) |
| costPerInference | number | dollars (cents float) |
| supportCost | number | dollars (cents integer) |
| adSpend | number | dollars (cents integer) |
| adRevenue | number | dollars (cents integer) |
| cashFlow | number | dollars (cents integer) |
| totalCustomers | number | count |
| totalInferences | number | count |
| revenue | number | dollars (cents integer) |

5 **computed** fields:
| Field | Formula |
|-------|---------|
| ltv | revenuePerUser × (1 / (1 - retentionRate / 100)) when retentionRate > 0, else revenuePerUser |
| churnRate | 100 - retentionRate |
| adRoi | revenue > 0 ? ((adRevenue - adSpend) / adSpend) × 100 : 0 |
| profitabilityScore | weighted composite of LTV/CAC ratio, gross margin, churn, AI cost ratio, ad ROI |
| aiCostRatio | revenue > 0 ? (aiCostPerCustomer × totalCustomers) / revenue × 100 : 0 |
