# Spec: M7 — RAG Failure Diagnostics

## Objective

Monitoring layer over G3 Advanced RAG that detects when retrieval is failing and diagnoses why: dead chunks, low similarity, zero-recall queries, query drift, routing errors, high latency, convergence failure. Auto-switches retrieval strategy when failure is detected.

**Files:**
- `server/agents/advanced/rag-diagnostics.ts` — engine (singleton `ragDiagnostics`)
- `server/routes/rag-diagnostics.ts` — Hono routes at `/api/rag-diagnostics`
- `server/agents/index.ts` — barrel export + types
- `server/index.ts` — route mount
- `server/agents/advanced/__tests__/rag-diagnostics.test.ts` — tests

## Architecture Decisions

1. **Hook-based monitoring** — Engine provides a `monitor()` method that wraps a RAG execution: calls `ragPatternRegistry.apply()`, records diagnostics, and returns the result. No modification to `ragPatternRegistry` itself.
2. **Event-driven** — Each detection creates a `DiagnosticEvent` with severity (`critical | warning | info`), following the anomaly-detection pattern exactly.
3. **Config-gated** — `RagDiagnosticsConfig` has `enabled: false` default (P4 pattern). All `monitor()` calls are no-ops when disabled.
4. **7 failure modes** — Each is a dedicated detector method, all called from `check()` similar to `AnomalyEngine.check()`.
5. **Vertical slice** — Types → Engine → Routes → Tests, one complete layer at a time.

## Failure Mode Detectors

| Detector | Trigger | Severity |
|----------|---------|----------|
| Zero Recall | `result.totalResults === 0` | critical |
| Low Similarity | avg similarity < `lowScoreThreshold` (0.3) | warning |
| Quality Degradation | rolling avg score dropped > 40% vs baseline | critical |
| High Latency | `queryTimeMs` > `latencyThreshold` (5000ms) | warning |
| Routing Error | pattern returns 0 results where another pattern returns >0 | info |
| Convergence Failure | iterations >= expected but relevance < threshold | warning |
| Dead Chunks | chunk in KB never retrieved by any pattern | info |

## Routes

| Method | Path | Description |
|--------|------|-------------|
| GET | `/` | List diagnostic events (with `?patternName=`, `?severity=`, `?limit=`, `?since=` filters) |
| GET | `/stats` | Engine stats |
| GET | `/health` | Engine health |
| POST | `/export` | Export all events + configs |
| POST | `/import` | Import events + configs |
| POST | `/clear` | Clear acknowledged events |
| POST | `/monitor` | Run single RAG execution with diagnostics |
| POST | `/remediate` | Auto-select best alternative pattern |
| GET | `/pattern-stats` | Per-pattern diagnostic summary |
| GET | `/:id` | Get single event |
| POST | `/:id/acknowledge` | Acknowledge event |

## Task List

### Phase 1: Foundation (Types + Engine)
- [ ] **Task 1: Write Zod schemas and types** — `RagDiagnosticsConfig`, `DiagnosticEvent`, `DiagnosticsStats`, `DiagnosticsHealth`, `FailureType` enum, monitor input/output types
- [ ] **Task 2: Write engine class** — `RagDiagnosticsEngine` with all 7 detectors, CRUD for events/configs, `monitor()`, `check()`, `autoRemediate()`, stats/health, export/import
- [ ] **Task 3: Barrel exports** — Wire `ragDiagnostics` and all types into `server/agents/index.ts`

### Checkpoint: Engine
- [ ] `bun test` passes, `ragDiagnostics` exports cleanly

### Phase 2: Routes
- [ ] **Task 4: Write Hono routes** — All 11 endpoints in `server/routes/rag-diagnostics.ts`
- [ ] **Task 5: Mount routes** — Wire `app.route('/api/rag-diagnostics', ...)` in `server/index.ts`

### Checkpoint: Routes
- [ ] Server starts without errors

### Phase 3: Tests
- [ ] **Task 6: Write tests** — Schema tests, engine tests (all 7 detectors, CRUD, stats/health, export/import), route tests, edge cases

### Checkpoint: Complete
- [ ] All tests pass: `bun test`
- [ ] `git diff` reviewed

## Verification

- `bun test` — all existing + new tests pass
- `bun run dev` — server starts cleanly

## Risks

| Risk | Impact | Mitigation |
|------|--------|------------|
| `ragPatternRegistry` execution mutating internal state | Med | `monitor()` wraps via try/finally, snapshots stats before/after |
| Auto-remediation creating infinite loops | High | Cooldown + max-remediation-attempts per query |
| Event memory growth | Med | Hard `maxEvents` cap with circular buffer |
