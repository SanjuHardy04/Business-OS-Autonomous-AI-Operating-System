# Implementation Plan: M3 Multi-Provider Fusion Strategy

## Overview
Build a fusion engine that, for high-stakes prompts, dispatches the same prompt to N configured AI providers **in parallel**, scores each response with a transparent confidence heuristic, and merges them into one synthesized answer via a selectable strategy. Distinct from `debate.ts` (sequential rounds + judge picks winner): fusion = parallel generation + merge.

## Architecture Decisions
- Reuse `AIProvider` interface (`server/ai/provider.ts`) and `getRegisteredProviders`/`getActiveProvider` from `server/ai/router.ts` — no new provider abstraction.
- Confidence is a **transparent heuristic** (not ML): detects an optional `{"confidence": 0.x}` JSON marker in output, normalizes response length vs peers, and applies provider-health multiplier. Documented as approximation.
- Per-provider **timeout + error isolation**: one provider failing/timeout does not abort fusion; its result is marked `error` and excluded from the vote, but still reported.
- Fusion is **config-gated** (`enabled` flag, default OFF) and requires an explicit provider list. Never silently reroutes. AI-router hook `fuseIfEnabled()` mirrors M2's `compressPromptIfEnabled()`.
- 4 merge strategies: `weightedVote` (pick highest-confidence response, adjusted by length), `majority` (most common leading answer / longest shared), `longest` (most detailed), `llmSynthesize` (active provider condenses the set into one answer).

## Task List
### Phase A: Engine foundation
- [ ] Task 1: Zod schemas + types (FusionConfig, FusionProviderSpec, FusionResult, per-provider FusionContribution, confidence types)
- [ ] Task 2: Confidence scoring (`scoreConfidence`) — marker parse, length norm, health mult
- [ ] Task 3: Parallel dispatch (`dispatchToProviders`) — Promise.allSettled + per-provider timeout + error isolation
- [ ] Task 4: Merge strategies (`mergeResults`) — weightedVote / majority / longest / llmSynthesize
- [ ] Task 5: `FusionEngine` class — fuse(), config, stats, health, reset, export/import, singleton `fusionEngine` + `fuseIfEnabled`

### Phase B: Routes + integration
- [ ] Task 6: `server/routes/provider-fusion.ts` — 8 Hono endpoints at `/api/provider-fusion`
- [ ] Task 7: Barrel export in `server/agents/index.ts` + mount in `server/index.ts` + config-gated hook in `server/ai/router.ts`

### Phase C: Tests
- [ ] Task 8: Engine tests (parallel, confidence, all 4 strategies, edge cases: 0/1/all-fail/partial/timeout/llmSynthesize)
- [ ] Task 9: Route tests (8 endpoints, validation, import-state defensive)

## Risks & Mitigations
| Risk | Impact | Mitigation |
|------|--------|------------|
| Real network in tests | Flaky | Mock AIProvider objects only |
| llmSynthesize recursion/loop | Cost | Cap to active provider single call, no re-fusion |
| One slow provider blocks | Latency | Per-provider timeout (configurable, default 15s) |
| Confidence gaming | Wrong merge | Heuristic only; document; weightedVote falls back to longest on ties |

## Success Criteria
- `fuse()` returns `{ answer, strategy, contributions[], weights, stats }`
- All 4 strategies produce deterministic output on fixed inputs
- Partial failure → fusion still returns answer + records error contributions
- Routes 8 endpoints, Zod-validated, 400 on bad input
- 100% new tests pass, zero regressions
