# ADR-005: Multi-Provider Fusion Strategy for Agent Runtime

## Status
Accepted

## Date
2026-06-09

## Context
The Agent Runtime needs to combine answers from multiple LLM providers into a single higher-quality response — reducing single-provider hallucination, latency variance, and outage risk. The naive approach is a debate/judge pattern (pick a "winner"), but the broader need is parallel dispatch + merge with pluggable strategies.

Key constraints:
- Must be **config-gated and OFF by default** so existing single-provider routing is unchanged in production.
- Must **never block or crash** the primary generate path when fusion is disabled or misconfigured.
- Providers are resolved at runtime from the existing `server/ai/router.ts` registry, not hardcoded.
- Each provider call must be isolated: one slow/erroring provider must not sink the others (per-provider timeout + error isolation).

## Decision
Implement a `FusionEngine` (`server/agents/advanced/provider-fusion.ts`) with:
- **Parallel dispatch** via `Promise.all` over per-provider `Promise.race` with an individual timeout (`perProviderTimeoutMs`, default 15000, capped 120000).
- **Transparent heuristic confidence** (`scoreConfidence`): self-reported marker (JSON `{"confidence":0.x}` or inline `confidence: 0.x`), length normalization, and provider weight. No ML — auditable and deterministic.
- **Four merge strategies**: `weightedVote` (confidence×weight pick), `majority` (first-80-char bucket, falls back to weighted), `longest` (most substantive), `llmSynthesize` (active provider condenses; falls back to weighted on failure).
- **Runtime wiring** via a `configure({ resolveProvider, synthesize })` method called once at server startup in `server/index.ts`, pointing at `getProvider(name)` and the active provider's `generate`.
- **Router hook** `fuseAnswerIfEnabled({prompt, system, resolveProvider})` injected as an early short-circuit in `generate()` (mirrors `compressPromptIfEnabled`), returning `null` when disabled or no providers configured.
- **8 HTTP endpoints** at `/api/provider-fusion` (fuse, get/put config, stats, health, reset, export, import), all Zod-validated at the boundary, 400 on invalid input.

## Alternatives Considered

### Debate / Judge pattern (separate `debate.ts`)
- Pros: Produces a single "best" answer with explicit reasoning.
- Cons: Sequential, more latency, opinionated; does not satisfy the parallel-merge requirement. `debate.ts` already exists for that use case — fusion is complementary, not a replacement.
- Rejected for this system; kept as a distinct capability.

### Weighted voting library (e.g. `lynx` / external)
- Pros: Battle-tested ensemble logic.
- Cons: Adds a dependency for logic we can express transparently in ~250 lines; violates dependency discipline for a core runtime path.
- Rejected: prefer standard utilities + explicit heuristic.

### Synchronous sequential dispatch
- Pros: Simpler.
- Cons: Total latency = sum of provider latencies; one slow provider blocks all.
- Rejected: parallel dispatch with per-provider timeout is required for the latency SLO.

## Consequences
- New `FusionEngine` singleton + route module + barrel export + router hook — all additive, no change to default routing.
- Ops surface (`/api/.../config`, `/import`) can mutate engine state at runtime; **production hardening (auth + rate limit) is recommended but not a build blocker** — consistent with sibling `token-compression` routes.
- `llmSynthesize` treats provider outputs as untrusted data (passed to another LLM call, not eval/SQL/DOM) — LLM05 compliant.
- Healthcare: error rate computed over `totalContributions` (not `totalFusions`) so partial failures are visible.
