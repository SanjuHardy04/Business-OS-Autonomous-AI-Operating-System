# G3 — Advanced RAG Patterns: Build Plan

## Phase Layout (4 Phases, 8 Tasks)

### Phase 1: Foundation (Tasks 1–2)
Goal: Types, registry, base infrastructure, test harness

| Task | Name | Files | ~Tests | Dependencies |
|------|------|-------|--------|-------------|
| 1 | Core types + Zod schemas + RagPattern interface + NotImplementedError | `rag-patterns.ts` | 12 schema tests | None |
| 2 | RagPatternRegistry class + `ragPatternRegistry` singleton + RagEngine | `rag-patterns.ts` | 15 registry tests | Task 1 |

### Phase 2: Query + Iterative Patterns (Tasks 3–4)
Goal: 8 patterns that transform queries or iterate

| Task | Name | Files | ~Tests | Dependencies |
|------|------|-------|--------|-------------|
| 3 | Query Transformation patterns (HyDE, Query Translation, Multi-hop) | `rag-patterns.ts` | 9 pattern tests | Task 2 |
| 4 | Iterative patterns (Agentic RAG, Self-RAG, Corrective RAG, FLARE, Iterative RAG) | `rag-patterns.ts` | 12 pattern tests | Task 2 |

### Phase 3: Retrieval + Post-Retrieval + Adaptive (Tasks 5–7)
Goal: 5 retrieval strategies + 3 post-retrieval + 1 adaptive

| Task | Name | Files | ~Tests | Dependencies |
|------|------|-------|--------|-------------|
| 5 | Retrieval strategy patterns (Ensemble, Multi-Rep, KG, Time-Weighted, Metadata) | `rag-patterns.ts` | 15 pattern tests | Task 2 |
| 6 | Post-retrieval + Adaptive (Parent-Doc, Contextual Compression, LLM-Grader, Adaptive RAG) | `rag-patterns.ts` | 12 pattern tests | Task 2 |
| 7 | Framework adapter stubs (Cohere, LlamaIndex, LangChain) + registry wiring | `rag-patterns.ts` | 6 adapter tests | Task 2 |

### Phase 4: Integration (Task 8)
Goal: Wire into barrel, BUILD_TODO, verify all pass

| Task | Name | Files | ~Tests | Dependencies |
|------|------|-------|--------|-------------|
| 8 | Barrel exports + BUILD_TODO update + final `bun test` run | `server/agents/index.ts`, `memory/plans/AGENT_RUNTIME_BUILD_TODO.md` | Full suite verification | Tasks 1–7 |

## Architecture Summary

### Singleton & Interface
```typescript
export class RagPatternRegistry {
  private patterns = new Map<string, RagPattern>();
  private callingStack: string[] = [];

  register(pattern: RagPattern): void
  get(name: string): RagPattern | undefined
  list(): RagPattern[]
  listByCategory(category: RagPatternCategory): RagPattern[]
  selectBest(context: RagContext): RagPattern
  selectBestForQuery(query: string, context?: Partial<RagContext>): RagPattern
  getStats(): RagRegistryStats
  health(): RagRegistryHealth
}
export const ragPatternRegistry = new RagPatternRegistry();
```

### Pattern Interface
```typescript
interface RagPattern {
  readonly name: string;
  readonly description: string;
  readonly category: RagPatternCategory;
  apply(context: RagContext, signal?: AbortSignal): Promise<RagResult>;
}
```

### Key Design Decisions
1. **Registry starts empty** — patterns must be registered explicitly (constructor does NOT auto-register)
2. **All patterns call `queryKnowledge()`** — with documented exceptions for HyDE (direct `computeVector`) and Ensemble (direct `bm25Search`)
3. **Framework adapters are stubs** — type-only, throw `NotImplementedError` on `apply()`
4. **`selectBest()` uses heuristic scoring** (query length, complexity keywords, freshness/specificity inference from text)
5. **No `chain()`/`compose()`** — deferred to future phase
6. **Adaptive RAG guards circular calls** via `callingStack` tracking
7. **AbortSignal** on `apply()` for timeout/cancellation
8. **Stats are approximate** — no locks (acceptable for single-threaded Bun)
9. **Patterns split from main file** if it exceeds 2,000 lines

### Categories (6)

| Category | Count | Patterns |
|----------|-------|----------|
| query-transformation | 3 | HyDE, Query Translation, Multi-hop |
| iterative-agentic | 5 | Agentic RAG, Self-RAG, Corrective RAG, FLARE, Iterative RAG |
| retrieval-strategy | 5 | Ensemble, Multi-Rep, KG, Time-Weighted, Metadata Filtering |
| post-retrieval | 3 | Parent-Document, Contextual Compression, LLM-Grader |
| adaptive | 1 | Adaptive RAG |
| framework-adapter | 3 | Cohere, LlamaIndex, LangChain |
