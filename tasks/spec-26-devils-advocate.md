# Spec: #26 — DEVIL'S ADVOCATE SYSTEM (Co-founder Replacement)

## Objective
Before every significant decision, the AI argues AGAINST its own recommendation. Presents Option A (recommended) + Option B (alternative) + three strongest counter-arguments. Persists every decision to JSONL for audit. Replaces the missing co-founder who would challenge bad ideas.

## Tech Stack
- TypeScript 5, Hono, Zod, Bun runtime
- JSONL file persistence (same pattern as unit-economics and communications-hub)
- AI-powered via existing `generate()` from `server/ai/router.ts`
- No new AI dependencies — reuses existing provider/router infrastructure

## Commands
```
Build: npm run build
Test: bun test
TS check: npx tsc --noEmit
Lint: npm run lint
Serve: npm run dev
Module test: bun test server/devils-advocate
```

## Project Structure
```
server/devils-advocate/
  types.ts              — Zod schemas: DevilsAdvocateRequest, DevilsAdvocateResponse, DecisionRecord, enums
  engine.ts             — DevilsAdvocateEngine: AI debate orchestrator, JSONL persistence, stats
  routes.ts             — Hono endpoints at /api/devils-advocate
  index.ts              — initDevilsAdvocate(), shutdownDevilsAdvocate(), exports
  prompts.ts            — System prompts for the Devil's Advocate AI call
  __tests__/
    engine.test.ts      — Unit and integration tests
```

## Integration Points
The Devil's Advocate is BOTH:
1. **Standalone API** — `POST /api/devils-advocate` accepts any decision context, returns structured debate
2. **Agent Runtime Hook** — a `challenge()` export that can be called from `server/agents/agent-runtime.ts` post-`generate()` to enrich agent recommendations before delivery

## Code Style
Follow established module patterns exactly:
- `types.ts`: Zod schemas with `Schema` suffix, exported `type` aliases, const arrays for enums, `DEFAULT_CONFIG`, `generateId()` helper
- `engine.ts`: Class with `Map<K,V>` store, `init()`/`shutdown()` lifecycles, periodic flush, per-key mutex pattern, `ensureInit()` guard, `load()` from JSONL
- `routes.ts`: Hono factory function `createDevilsAdvocateRoutes(engine)`, Zod `safeParse` on all inputs, 400/404 patterns
- `index.ts`: Singleton pattern with `init*()`, `shutdown*()`, `get*()` exports
- `prompts.ts`: Exported system prompt strings for the DA AI call

## Data Flow
```
Input: { recommendation: string, context: string, forceAdvocate?: boolean }
  │
  ├─ If recommendation < 50 chars and !forceAdvocate → return as-is (trivial decision)
  │
  └─ Call generate() with DA system prompt:
       System: "You are the Devil's Advocate. Given a recommendation, produce: 
               1. Option A (the original recommendation, restated neutrally)
               2. Option B (a viable alternative that opposes or differs from Option A)
               3. Three strongest counter-arguments against Option A
               4. Risk level (low/medium/high/critical)
               5. Final recommendation (Option A or Option B with rationale)"
       Prompt: recommendation + context
       TaskType: 'normal'
       Parse JSON response
  │
  ├─ If JSON parse fails → retry once with stricter prompt
  ├─ If retry fails → return original recommendation with an error flag
  │
  └─ Store DecisionRecord in JSONL
      Return { optionA, optionB, counterArguments, riskLevel, finalRecommendation, wasChallenged }
```

## Core API

### POST /api/devils-advocate
```ts
Request:  { recommendation: string, context?: string, forceAdvocate?: boolean }
Response: {
  id: string,
  optionA: string,
  optionB: string,
  counterArguments: string[3],
  riskLevel: 'low' | 'medium' | 'high' | 'critical',
  finalRecommendation: string,
  wasChallenged: boolean,
  error?: string
}
```

### GET /api/devils-advocate/decisions
```ts
Response: DecisionRecord[]  (last 50 decisions)
```

### GET /api/devils-advocate/decisions/:id
```ts
Response: DecisionRecord | 404
```

### GET /api/devils-advocate/stats
```ts
Response: { totalDecisions, challengedCount, riskDistribution: Record<string, number> }
```

### Export: `challenge()` for Agent Runtime
```ts
async function challenge(
  recommendation: string,
  context?: string,
  options?: { forceAdvocate?: boolean; agentId?: string }
): Promise<DevilsAdvocateResponse>
```

## Types

```ts
interface DevilsAdvocateRequest {
  recommendation: string   // The AI's original recommendation
  context?: string          // Original prompt/context for the decision
  forceAdvocate?: boolean   // Skip trivial-decision bypass
}

interface DevilsAdvocateResponse {
  id: string
  optionA: string
  optionB: string
  counterArguments: [string, string, string]
  riskLevel: 'low' | 'medium' | 'high' | 'critical'
  finalRecommendation: string
  wasChallenged: boolean     // true if counterArguments were non-trivial
  error?: string
}

interface DecisionRecord {
  id: string
  timestamp: string          // ISO 8601
  recommendation: string     // original input
  context: string
  optionA: string
  optionB: string
  counterArguments: string[]
  riskLevel: string
  finalRecommendation: string
  wasChallenged: boolean
}

interface DevilsAdvocateStats {
  totalDecisions: number
  challengedCount: number
  riskDistribution: Record<string, number>
  recentDecisions: DecisionRecord[]
}
```

## Testing Strategy
- Framework: `bun:test` (describe/it/expect)
- Location: `server/devils-advocate/__tests__/engine.test.ts`
- Coverage targets: engine 95%, routes 90%, types 100%, prompts 100%
- Test patterns:
  - Mock `generate()` to return controlled counter-arguments
  - Short recommendation bypass (< 50 chars returns as-is)
  - JSON parse failure → retry → fallback behavior
  - Persistence across init/shutdown/init cycle (JSONL roundtrip)
  - Stats computation from stored records
  - Trivial vs non-trivial decisions

## Boundaries
- **Always:** Validate all inputs with Zod, store every decision in JSONL, bypass on short/trivial decisions unless `forceAdvocate`, handle JSON parse failures gracefully
- **Ask first:** Changing the counter-argument count from 3, modifying the AI system prompt structure, adding multi-round debate, integrating into LLM Council flow
- **Never:** Block the original recommendation (advisory only), modify server/index.ts patterns, introduce synchronous AI calls (always await), store credentials or secrets in decision records

## Success Criteria
- POST endpoint returns structured Option A/B + 3 counter-arguments for any non-trivial input
- Short recommendations bypassed automatically (configurable threshold)
- JSON parse failures handled with retry + graceful fallback
- All decisions persisted to JSONL and retrievable
- Stats endpoint returns accurate counts
- `challenge()` export usable from agent runtime in one `await` call
- ≥20 tests, zero regressions, TS compiles clean
