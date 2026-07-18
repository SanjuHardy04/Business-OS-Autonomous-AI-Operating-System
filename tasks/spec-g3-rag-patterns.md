# G3 — Advanced RAG Patterns Registry

> **Status:** Draft Specification  
> **Target File:** `server/agents/advanced/rag-patterns.ts`  
> **Test File:** `server/agents/advanced/__tests__/rag-patterns.test.ts`  
> **Patterns:** 20  
> **Categories:** 6  

---

## 1. Objective

Define and specify a production-grade Advanced RAG Patterns Registry that implements 20+ retrieval-augmented generation strategies, all wrapping the existing `queryKnowledge()` pipeline at `server/knowledge/retrieval.ts`. Each pattern is a first-class module following the conventions established in `server/agents/advanced/`: typed class + Zod validation at all boundaries + named exports + singleton + `bun:test` coverage.

---

## 2. Background

The Business OS already has a working knowledge system:

| Module | Path | Purpose |
|--------|------|---------|
| `types.ts` | `server/knowledge/types.ts` | `KnowledgeEntry`, `KnowledgeQuery`, `KnowledgeResult` with Zod schemas |
| `embedding.ts` | `server/knowledge/embedding.ts` | OpenAI embedding (`text-embedding-3-small`) + local 384d fallback + BM25 |
| `vector.ts` | `server/knowledge/vector.ts` | Cosine similarity, `searchVectors()`, `calculateRelevanceScore()`, trust-level filtering |
| `retrieval.ts` | `server/knowledge/retrieval.ts` | `queryKnowledge()` — embed → vector search → BM25 fallback pipeline |
| `store.ts` | `server/knowledge/store.ts` | File-based JSON state with atomic writes |

The base `queryKnowledge()` call signature:

```ts
queryKnowledge(query: KnowledgeQuery): Promise<{
  results: KnowledgeResult[];
  totalResults: number;
  searchMethod: string;
  queryTimeMs: number;
}>
```

Where `KnowledgeQuery` is:

```ts
{
  query: string;                // 1-2000 chars
  category?: KnowledgeCategory;
  tags?: string[];
  minConfidence?: number;       // 0-1
  maxResults: number;           // 1-50, default 5
  agentTrustLevel: number;      // 1-5, default 1
  agentDepartment?: string;
}
```

And `KnowledgeResult` is:

```ts
{
  entry: KnowledgeEntry;
  relevanceScore: number;       // 0-1
  matchExplanation: string;
  searchMethod: 'vector' | 'bm25' | 'hybrid';
}
```

**Conventions (from `server/agents/advanced/`):**

- Single-file module with typed class + Zod schemas at the top
- Zod validation at all input boundaries
- Singleton instance exported alongside class (e.g., `export const ragPatternRegistry = new RagPatternRegistry()`)
- Tests in `__tests__/*.test.ts` using `bun:test` (`describe`/`it`/`expect`/`beforeEach`)
- Barrel export in `server/agents/index.ts`

---

## 3. Architecture Decision Records

### ADR-1: Pattern Interface Strategy

All patterns implement a common `RagPattern` interface:

```ts
interface RagPattern {
  readonly name: string;
  readonly description: string;
  readonly category: RagPatternCategory;
  apply(context: RagContext): Promise<RagResult>;
}
```

This ensures uniform invocation: any caller (agent, orchestrator, test) can call `apply()` without knowing the pattern's internals.

### ADR-2: Registry Pattern

A `RagPatternRegistry` class acts as the central registry. It:

- Owns a `Map<string, RagPattern>` of registered patterns
- Provides `register()`, `get()`, `list()`, `listByCategory()`, `selectBest()`
- Exposes a `RagEngine` interface with `select()` only (`chain()` and `compose()` deferred — see Phase 2 non-goals)
- Starts empty; patterns are registered explicitly (constructor does NOT auto-register)
- Is exported as a singleton: `export const ragPatternRegistry = new RagPatternRegistry()`

### ADR-3: Patterns Primarily Wrap `queryKnowledge()`

Patterns call the existing `queryKnowledge()` from `server/knowledge/retrieval.ts` as their primary retrieval mechanism. Patterns may:

- Transform the query before calling `queryKnowledge()` (e.g., HyDE generates a hypothetical document)
- Call `queryKnowledge()` multiple times (e.g., Multi-hop, Query Translation)
- Post-process results after calling `queryKnowledge()` (e.g., LLM-Grader, Contextual Compression)

**Recognized exceptions:**
- **HyDE (P1)** embeds hypothetical documents via `computeVector()` directly — this is a second embedding path alongside `queryKnowledge()`'s internal embedding, not a replacement
- **Ensemble (P9)** calls `bm25Search()` directly as a parallel retrieval path alongside `queryKnowledge()` — this is inherent to ensemble methods combining multiple distinct retrievers

### ADR-4: Singleton Export Matches Project Convention

The module follows the pattern established by every other advanced module:

```ts
export class RagPatternRegistry { ... }
export const ragPatternRegistry = new RagPatternRegistry();
```

### ADR-5: Framework Adapters Are Stubs

Patterns 18–20 (Cohere, LlamaIndex, LangChain adapters) define types and interfaces only. Their `apply()` throws a descriptive `NotImplementedError`:

```ts
class NotImplementedError extends Error {
  constructor(patternName: string) {
    super(`${patternName} is a framework adapter stub — implement with the ${patternName} SDK`);
  }
}
```

### ADR-6: Zod Validation at All Input Boundaries

Every pattern that accepts options defines a Zod schema for those options. The `RagPatternRegistry` validates `RagContext` on entry. The `selectBest()` heuristic uses validated inputs.

### ADR-7: `selectBest()` Uses Heuristic Scoring

`selectBest()` evaluates the incoming query and context to recommend the optimal pattern without an LLM call. The heuristic considers:

| Signal | Weight | Description |
|--------|--------|-------------|
| Query length | 0.25 | Short (< 10 words) → HyDE or Ensemble; long (> 50 words) → Multi-hop or Adaptive |
| Complexity keywords | 0.30 | Presence of "compare", "analyze", "why", "how", multi-sentence → agentic patterns |
| Freshness inference | 0.15 | Date keywords ("recent", "latest", "this year") → Time-Weighted; inferred from query text, no external signal needed |
| Specificity inference | 0.15 | Domain/technical terms ("SOC2", "revenue", "compliance") → Metadata Filtering; inferred from query text overlap with KnowledgeCategory values |
| Result count needed | 0.15 | High maxResults → Ensemble or Parent-Document |

---

## 4. Types

### 4.1 RagPatternCategory

```ts
export const RagPatternCategoryEnum = z.enum([
  'query-transformation',
  'iterative-agentic',
  'retrieval-strategy',
  'post-retrieval',
  'adaptive',
  'framework-adapter',
]);
export type RagPatternCategory = z.infer<typeof RagPatternCategoryEnum>;

export const RAG_PATTERN_CATEGORY_LABELS: Record<RagPatternCategory, string> = {
  'query-transformation': 'Query Transformation',
  'iterative-agentic': 'Iterative / Agentic',
  'retrieval-strategy': 'Retrieval Strategy',
  'post-retrieval': 'Post-Retrieval',
  'adaptive': 'Adaptive',
  'framework-adapter': 'Framework Adapter',
};
```

### 4.2 RagContext

```ts
export const RagContextSchema = z.object({
  query: z.string().min(1).max(2000),
  baseQuery: KnowledgeQuerySchema.optional(),
  options: z.record(z.string(), z.unknown()).default({}),
  conversationHistory: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string(),
  })).optional(),
  availableCategories: z.array(KnowledgeCategoryEnum).optional(),
  maxResults: z.number().int().min(1).max(50).default(5),
  agentTrustLevel: z.number().int().min(1).max(5).default(1),
});
export type RagContext = z.infer<typeof RagContextSchema>;
```

### 4.3 RagResult

```ts
export const RagResultSchema = z.object({
  results: z.array(KnowledgeResultSchema),
  totalResults: z.number().int().nonnegative(),
  queryTimeMs: z.number().nonnegative(),
  patternName: z.string(),
  searchMethod: z.string(),
  metadata: z.record(z.string(), z.unknown()).default({}),
  iterations: z.number().int().nonnegative().default(1),
  subQueries: z.array(z.string()).default([]),
});
export type RagResult = z.infer<typeof RagResultSchema>;
```

### 4.4 PatternConfig (per-pattern union)

```ts
export const HydeOptionsSchema = z.object({
  hypotheticalDocTemplate: z.string().default('A document that answers the question: {query}'),
  numHypos: z.number().int().min(1).max(5).default(1),
});
export type HydeOptions = z.infer<typeof HydeOptionsSchema>;

export const QueryTranslationOptionsSchema = z.object({
  numVariations: z.number().int().min(2).max(10).default(3),
  mergeStrategy: z.enum(['union', 'intersection', 'rrf']).default('rrf'),
});
export type QueryTranslationOptions = z.infer<typeof QueryTranslationOptionsSchema>;

export const MultiHopOptionsSchema = z.object({
  maxHops: z.number().int().min(2).max(10).default(3),
  decompositionPrompt: z.string().default('Break this question into sub-questions: {query}'),
});
export type MultiHopOptions = z.infer<typeof MultiHopOptionsSchema>;

export const AgenticRagOptionsSchema = z.object({
  maxRetrievalRounds: z.number().int().min(1).max(10).default(5),
  relevanceThreshold: z.number().min(0).max(1).default(0.7),
  toolChoice: z.enum(['auto', 'retrieve', 'answer']).default('auto'),
});
export type AgenticRagOptions = z.infer<typeof AgenticRagOptionsSchema>;

export const SelfRagOptionsSchema = z.object({
  critiqueThreshold: z.number().min(0).max(1).default(0.6),
  maxCritiqueRounds: z.number().int().min(1).max(5).default(3),
});
export type SelfRagOptions = z.infer<typeof SelfRagOptionsSchema>;

export const CorrectiveRagOptionsSchema = z.object({
  qualityThreshold: z.number().min(0).max(1).default(0.5),
  maxRewriteAttempts: z.number().int().min(1).max(5).default(2),
});
export type CorrectiveRagOptions = z.infer<typeof CorrectiveRagOptionsSchema>;

export const FlareOptionsSchema = z.object({
  confidenceThreshold: z.number().min(0).max(1).default(0.6),
  sentenceWindowSize: z.number().int().min(1).max(10).default(3),
  maxRetrievals: z.number().int().min(1).max(20).default(10),
});
export type FlareOptions = z.infer<typeof FlareOptionsSchema>;

export const IterativeRagOptionsSchema = z.object({
  maxIterations: z.number().int().min(2).max(10).default(5),
  stopWhen: z.enum(['sufficient_results', 'convergence', 'max_iterations']).default('sufficient_results'),
  minNewResultsPerIteration: z.number().int().min(1).default(1),
});
export type IterativeRagOptions = z.infer<typeof IterativeRagOptionsSchema>;

export const EnsembleRetrieverOptionsSchema = z.object({
  methods: z.array(z.enum(['vector', 'bm25', 'hybrid'])).default(['vector', 'bm25']),
  weights: z.record(z.string(), z.number().min(0).max(1)).optional(),
  topK: z.number().int().min(1).max(50).default(10),
});
export type EnsembleRetrieverOptions = z.infer<typeof EnsembleRetrieverOptionsSchema>;

export const ParentDocumentOptionsSchema = z.object({
  childChunkSize: z.number().int().positive().default(200),
  childChunkOverlap: z.number().int().nonnegative().default(20),
  maxParents: z.number().int().min(1).max(20).default(5),
});
export type ParentDocumentOptions = z.infer<typeof ParentDocumentOptionsSchema>;

export const MultiRepresentationOptionsSchema = z.object({
  representations: z.array(z.enum(['summary', 'keywords', 'entities', 'questions'])).default(['summary', 'keywords']),
  maxRepresentations: z.number().int().min(2).max(10).default(5),
});
export type MultiRepresentationOptions = z.infer<typeof MultiRepresentationOptionsSchema>;

export const KnowledgeGraphRagOptionsSchema = z.object({
  maxEntityDepth: z.number().int().min(1).max(5).default(2),
  includeRelations: z.boolean().default(true),
  maxGraphResults: z.number().int().min(1).max(30).default(10),
});
export type KnowledgeGraphRagOptions = z.infer<typeof KnowledgeGraphRagOptionsSchema>;

export const TimeWeightedRagOptionsSchema = z.object({
  recencyWeight: z.number().min(0).max(1).default(0.3),
  halfLifeDays: z.number().positive().default(30),
  includeDecayCurve: z.boolean().default(false),
});
export type TimeWeightedRagOptions = z.infer<typeof TimeWeightedRagOptionsSchema>;

export const MetadataFilteringOptionsSchema = z.object({
  filters: z.array(z.object({
    field: z.enum(['category', 'tags', 'sourceAgent', 'confidence', 'accessLevel', 'createdAt']),
    operator: z.enum(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in', 'contains']),
    value: z.unknown(),
  })).min(1).max(20),
  strict: z.boolean().default(true),
});
export type MetadataFilteringOptions = z.infer<typeof MetadataFilteringOptionsSchema>;

export const ContextualCompressionOptionsSchema = z.object({
  maxTokens: z.number().int().positive().default(2000),
  deduplicate: z.boolean().default(true),
  extractRelevantOnly: z.boolean().default(true),
  compressionRatio: z.number().min(0.1).max(1.0).default(0.5),
});
export type ContextualCompressionOptions = z.infer<typeof ContextualCompressionOptionsSchema>;

export const LlmGraderOptionsSchema = z.object({
  gradeThreshold: z.number().min(0).max(1).default(0.5),
  gradingCriteria: z.array(z.enum(['relevance', 'factuality', 'recency', 'authority'])).default(['relevance']),
  maxGradedDocs: z.number().int().min(1).max(50).default(20),
});
export type LlmGraderOptions = z.infer<typeof LlmGraderOptionsSchema>;

export const AdaptiveRagOptionsSchema = z.object({
  fallbackPattern: z.string().default('ensemble'),
  strategySelector: z.enum(['heuristic', 'llm', 'hybrid']).default('heuristic'),
  minConfidenceToSwitch: z.number().min(0).max(1).default(0.4),
});
export type AdaptiveRagOptions = z.infer<typeof AdaptiveRagOptionsSchema>;

// Framework adapter stubs accept arbitrary options (deferred to SDK integration)
export const FrameworkAdapterOptionsSchema = z.record(z.string(), z.unknown()).default({});
export type FrameworkAdapterOptions = z.infer<typeof FrameworkAdapterOptionsSchema>;

export type PatternConfig =
  | HydeOptions
  | QueryTranslationOptions
  | MultiHopOptions
  | AgenticRagOptions
  | SelfRagOptions
  | CorrectiveRagOptions
  | FlareOptions
  | IterativeRagOptions
  | EnsembleRetrieverOptions
  | ParentDocumentOptions
  | MultiRepresentationOptions
  | KnowledgeGraphRagOptions
  | TimeWeightedRagOptions
  | MetadataFilteringOptions
  | ContextualCompressionOptions
  | LlmGraderOptions
  | AdaptiveRagOptions
  | FrameworkAdapterOptions;
```

### 4.5 RagPattern Interface

```ts
export interface RagPattern {
  readonly name: string;
  readonly description: string;
  readonly category: RagPatternCategory;
  apply(context: RagContext, signal?: AbortSignal): Promise<RagResult>;
}
```

### 4.6 RagPatternRegistry Class

```ts
export class RagPatternRegistry {
  private patterns = new Map<string, RagPattern>();
  private engine: RagEngine;
  /** Tracks currently-executing pattern names to detect circular calls (e.g., Adaptive RAG calling itself) */
  private callingStack: string[] = [];

  constructor();

  // Registration
  register(pattern: RagPattern): void;
  registerAll(patterns: RagPattern[]): void;
  unregister(name: string): boolean;

  // Lookup
  get(name: string): RagPattern | undefined;
  list(): RagPattern[];
  listByCategory(category: RagPatternCategory): RagPattern[];
  listNames(): string[];

  // Selection
  selectBest(context: RagContext): RagPattern;
  // query arg takes precedence over context.query if both are present
  selectBestForQuery(query: string, context?: Partial<RagContext>): RagPattern;

  // Stats (approximate — no locks; for Bun's single-threaded runtime this is
  // adequate for aggregate telemetry but not precise accounting under concurrent agents)
  getStats(): RagRegistryStats;
  health(): RagRegistryHealth;
}

export interface RagEngine {
  select(context: RagContext, patterns: RagPattern[]): RagPattern;
}
```

### 4.7 Support Types

```ts
export const RagRegistryStatsSchema = z.object({
  registeredPatterns: z.number().int().nonnegative(),
  byCategory: z.record(z.string(), z.number().int().nonnegative()),
  totalExecutions: z.number().int().nonnegative(),
  averageQueryTimeMs: z.number().nonnegative(),
});
export type RagRegistryStats = z.infer<typeof RagRegistryStatsSchema>;

export const RagRegistryHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'critical']),
  registeredCount: z.number().int().nonnegative(),
  categoriesCovered: z.number().int().nonnegative(),
});
export type RagRegistryHealth = z.infer<typeof RagRegistryHealthSchema>;
```

### 4.8 Defaults

```ts
// NOTE: DEFAULT_RAG_CONTEXT.query is intentionally empty — it MUST be
// overridden by the caller before passing to any pattern's apply().
// RagContextSchema.query requires z.string().min(1) so the default alone
// will fail Zod validation. This is deliberate: every execution requires
// an explicit query.
export const DEFAULT_RAG_CONTEXT: RagContext = {
  query: '',
  maxResults: 5,
  agentTrustLevel: 1,
  options: {},
};
```

---

## 5. Pattern Specifications

### Category A: Query Transformation

---

#### Pattern 1: HyDE (Hypothetical Document Embeddings)

| Field | Value |
|-------|-------|
| **Name** | `hyde` |
| **Category** | `query-transformation` |
| **Options** | `HydeOptions` |

**How it transforms the basic call:**

Instead of embedding the raw user query, HyDE:
1. Generates 1–5 hypothetical "ideal" documents that would answer the query (using a template or LLM prompt)
2. Embeds each hypothetical document via `computeVector()` (direct call, not through `queryKnowledge()` — HyDE needs to embed hypothetical content, not the original query; this is an intentional exception to ADR-3)
3. Runs `queryKnowledge()` with the original query
4. Reranks results by cosine similarity against the hypothetical document embeddings

**Input-specific options:**

- `hypotheticalDocTemplate`: Template string with `{query}` placeholder
- `numHypos`: How many hypothetical documents to generate (default: 1)

**Behavior:**

```
input: RagContext { query: "What are the Q3 revenue results?" }
  → generate hypothetical doc: "A document showing Q3 revenue of $X..."
  → embed hypothetical doc
  → queryKnowledge(original query)
  → rerank results by similarity to hypothetical embedding
  → return RagResult with reranked results
```

**Edge cases:**
- Empty knowledge base → returns empty result with `searchMethod: 'hyde-empty'`
- Single-word query → HyDE adds minimal value; still executes but logs a warning
- LLM unavailable for hypo generation → falls back to template-only expansion

---

#### Pattern 2: Query Translation

| Field | Value |
|-------|-------|
| **Name** | `query-translation` |
| **Category** | `query-transformation` |
| **Options** | `QueryTranslationOptions` |

**How it transforms the basic call:**

1. Rewrites the original query into N variations (synonym replacement, rephrasing, perspective shifts)
2. Runs `queryKnowledge()` for each variation in parallel
3. Merges all result sets using a strategy: `union` (all unique), `intersection` (common across variations), or `rrf` (Reciprocal Rank Fusion)

**Behavior:**

```
input: RagContext { query: "How to handle customer churn?" }
  → rewrite into variations:
    "How to reduce customer churn rate"
    "Customer retention strategies"
    "Methods to prevent customer attrition"
  → queryKnowledge for each variation (parallel)
  → merge via RRF scoring
  → return RagResult with merged, deduplicated results
```

**Edge cases:**
- All variations return same results → RRF naturally deprioritizes duplicates
- One variation returns empty → excluded from merge without error
- Trivial query (1-2 words) → translation adds little value; pattern should detect and log

---

#### Pattern 3: Multi-hop RAG

| Field | Value |
|-------|-------|
| **Name** | `multi-hop` |
| **Category** | `query-transformation` |
| **Options** | `MultiHopOptions` |

**How it transforms the basic call:**

1. Decomposes the complex query into a chain of dependency-ordered sub-questions
2. Answers sub-questions sequentially, accumulating context from previous hop results
3. Final hop uses all accumulated context to answer the original query

**Behavior:**

```
input: RagContext { query: "What security incidents affected our SOC2 compliance score?" }
  → hop 1: "What are our SOC2 compliance requirements?" → context += results
  → hop 2: "What security incidents have been recorded?" → context += results  
  → hop 3: "Which incidents affected SOC2 compliance?" → query with accumulated context
  → return RagResult from final hop
```

**Edge cases:**
- First hop returns empty → cannot proceed; return partial results with `iterations: 1`
- Circular dependencies → detect and break after maxHops
- Simple query better served by single hop → decomposition returns the original query as single sub-question

---

### Category B: Iterative / Agentic

---

#### Pattern 4: Agentic RAG

| Field | Value |
|-------|-------|
| **Name** | `agentic-rag` |
| **Category** | `iterative-agentic` |
| **Options** | `AgenticRagOptions` |

**How it transforms the basic call:**

Simulates an agent loop:
1. Agent decides: retrieve, reformulate query, or answer
2. If retrieve → calls `queryKnowledge()`, evaluates result relevance
3. If insufficient → reformulates query and retries (up to `maxRetrievalRounds`)
4. If sufficient → returns aggregated results

**Behavior:**

```
input: RagContext
  → round 1: agent decides "retrieve" → queryKnowledge("customer churn")
  → evaluate: relevance = 0.45 (< 0.7) → insufficient
  → round 2: agent decides "retrieve with reformulated query"
  → queryKnowledge("customer retention metrics churn rate")
  → evaluate: relevance = 0.82 (≥ 0.7) → sufficient
  → return aggregated results from both rounds
```

**Edge cases:**
- All rounds return low relevance → return best-effort results with metadata indicating low confidence
- Agent decides "answer" immediately → returns empty RagResult with patternName='agentic-rag' and searchMethod='agentic-skip' (no retrieval attempted; caller may interpret this as "agent determined it could answer without knowledge")
- LLM call for agent decision fails → fall back to direct `queryKnowledge()` without agent loop

---

#### Pattern 5: Self-RAG

| Field | Value |
|-------|-------|
| **Name** | `self-rag` |
| **Category** | `iterative-agentic` |
| **Options** | `SelfRagOptions` |

**How it transforms the basic call:**

1. Retrieves documents via `queryKnowledge()`
2. For each document, generates a self-critique (is this relevant? is it supported? is it useful?)
3. Filters documents below `critiqueThreshold`
4. If too few documents pass and `maxCritiqueRounds` not exceeded → re-retrieve with refined query

**Behavior:**

```
input: RagContext
  → queryKnowledge("Q3 revenue breakdown")
  → for each result, self-critique:
    doc A: relevance=0.9, support=0.8 → pass
    doc B: relevance=0.3, support=0.2 → fail
    doc C: relevance=0.7, support=0.5 → pass
  → 2/5 docs pass threshold → insufficient
  → round 2: queryKnowledge("Q3 2024 revenue by segment")
  → critique again → 4/5 pass
  → return filtered RagResult
```

**Edge cases:**
- All documents fail critique after max rounds → return empty result with `searchMethod: 'self-rag-rejected'`
- Single document returns high scores → acceptable; no need for additional rounds
- Critique LLM unavailable → skip critique, return raw results with warning in metadata

---

#### Pattern 6: Corrective RAG

| Field | Value |
|-------|-------|
| **Name** | `corrective-rag` |
| **Category** | `iterative-agentic` |
| **Options** | `CorrectiveRagOptions` |

**How it transforms the basic call:**

1. Retrieve documents, evaluate overall result quality (average relevance score)
2. If quality < `qualityThreshold` → rewrite the query and re-retrieve
3. Repeat up to `maxRewriteAttempts` times until quality is acceptable

**Behavior:**

```
input: RagContext { query: "tell me about stuff" }
  → queryKnowledge("tell me about stuff") → avg relevance: 0.15
  → quality < 0.5 → rewrite query: "What are the key business metrics?"
  → queryKnowledge(rewritten) → avg relevance: 0.62
  → quality ≥ 0.5 → return results
```

**Edge cases:**
- Max rewrites exhausted → return best attempt with metadata warning
- Rewrite degrades quality (lower score than previous attempt) → return previous attempt's results
- Original query is already high quality → no rewrite needed, single round
- Empty results after any attempt → continue to next rewrite instead of aborting

---

#### Pattern 7: FLARE (Forward-looking Active Retrieval)

| Field | Value |
|-------|-------|
| **Name** | `flare` |
| **Category** | `iterative-agentic` |
| **Options** | `FlareOptions` |

**How it transforms the basic call:**

1. Generate text incrementally (sentence by sentence or window by window)
2. For each generated segment, evaluate token-level confidence
3. If confidence < `confidenceThreshold` → retrieve relevant context for that segment
4. Use retrieved context to regenerate or continue the low-confidence segment

**Behavior:**

```
input: RagContext { query: "Explain our SOC2 compliance status" }
  → generate sentence 1: "Our SOC2 compliance is maintained through..." (confidence: 0.85) → ok
  → generate sentence 2: "The latest audit showed..." (confidence: 0.40) → LOW
  → retrieve: queryKnowledge("SOC2 latest audit results")
  → use retrieved context to complete sentence 2
  → generate sentence 3... (check confidence)
  → return final generated text + all retrieved results
```

**Edge cases:**
- All tokens high-confidence → no retrievals needed; returns with `iterations: 1`
- Retrieval fails for a low-confidence sentence → note in metadata, proceed with best-effort generation
- Query is single-word → FLARE degenerates to a single window; log warning
- `maxRetrievals` reached → stop retrieving, return partial result

---

#### Pattern 8: Iterative RAG

| Field | Value |
|-------|-------|
| **Name** | `iterative-rag` |
| **Category** | `iterative-agentic` |
| **Options** | `IterativeRagOptions` |

**How it transforms the basic call:**

1. Run `queryKnowledge()` with initial query
2. Analyze results for knowledge gaps or missing dimensions
3. Generate a follow-up query targeting gaps
4. Repeat up to `maxIterations`, accumulating state across iterations
5. Stop early if `sufficient_results` or `convergence` criteria are met

**Behavior:**

```
input: RagContext { query: "What do we know about competitor pricing?" }
  → iter 1: queryKnowledge → 2 results about pricing
  → iter 2: gap analysis → "missing: feature comparison data"
    → queryKnowledge("competitor feature comparison") → 3 new results
  → iter 3: gap analysis → "converging" (only 0 new unique results)
  → stop (convergence), return accumulated results
```

**Edge cases:**
- Each iteration returns 0 new results → stop with `convergence` after 2 zero-result rounds
- `minNewResultsPerIteration` not met → still accumulate, but log warning
- All results retrieved in first iteration → single iteration is sufficient
- Infinite loop guard: hard cap at `maxIterations`

---

### Category C: Retrieval Strategies

---

#### Pattern 9: Ensemble Retriever

| Field | Value |
|-------|-------|
| **Name** | `ensemble` |
| **Category** | `retrieval-strategy` |
| **Options** | `EnsembleRetrieverOptions` |

**How it transforms the basic call:**

1. Run multiple retrievers simultaneously (vector, BM25, hybrid)
2. Collect results from each
3. Apply weighted fusion (RRF or weighted average) using configured weights
4. Return fused, deduplicated, reranked results

**Behavior:**

```
Parallel:
  vector  → queryKnowledge (vector search) → 5 results
  bm25    → bm25Search() → 5 results (different set)

Fusion (weights: vector=0.6, bm25=0.4):
  doc A: 0.9*0.6 + 0.7*0.4 = 0.82
  doc B: 0.8*0.6 + 0.0*0.4 = 0.48
  doc C: 0.0*0.6 + 0.9*0.4 = 0.36
  ...
  → sort by fused score, return topK
```

**Edge cases:**
- One retriever returns empty → fuse with only the non-empty results
- All retrievers return empty → return empty result
- Duplicate documents across retrievers → deduplicate, keep max score
- `weights` not provided → equal weighting (defaults to `{vector: 0.5, bm25: 0.5}`)

---

#### Pattern 10: Parent-Document Retriever

| Field | Value |
|-------|-------|
| **Name** | `parent-document` |
| **Category** | `post-retrieval` |
| **Options** | `ParentDocumentOptions` |

**How it transforms the basic call:**

1. When indexing, documents are split into child chunks with parent references
2. At query time, search over child chunks (finer granularity → higher recall)
3. Map matching child chunks back to their parent documents
4. Return unique parent documents as results

**Behavior:**

```
Note: This pattern requires pre-indexed chunk-parent relationships.
For the initial implementation, chunking is done at query time:

1. Retrieve via queryKnowledge (operates on full entries)
2. Split matching entries into child chunks of `childChunkSize`
3. Score child chunks individually
4. Return parent documents with aggregated child scores
```

**Edge cases:**
- No parent-document relationships defined → treat each entry as both child and parent
- Single huge document → chunking may produce many children; cap at `maxParents`
- Multiple children from same parent score highly → deduplicate parent, propagate max child score

---

#### Pattern 11: Multi-Representation RAG

| Field | Value |
|-------|-------|
| **Name** | `multi-representation` |
| **Category** | `retrieval-strategy` |
| **Options** | `MultiRepresentationOptions` |

**How it transforms the basic call:**

1. For each knowledge entry, generate multiple representations: summary, keywords, entity list, potential questions
2. Store each representation with a pointer to the original entry
3. At query time, match against all representations simultaneously
4. Aggregate results from matching representations

**Behavior:**

```
Index time (per entry):
  original: "Our Q3 revenue was $1.2M driven by enterprise sales..."
  summary:   "Q3 revenue: $1.2M from enterprise"
  keywords:  ["Q3", "revenue", "$1.2M", "enterprise", "sales"]
  questions: ["What was Q3 revenue?", "How much did enterprise contribute?"]

Query time:
  query: "How much did we make in Q3?"
  → match against all representations
  → find match in "questions" representation → return entry
```

**Edge cases:**
- Entry too short to generate multiple representations → replicate single representation
- LLM unavailable for representation generation → fall back to content-only representation
- No representations pre-generated → generate on-the-fly for each query

---

#### Pattern 12: Knowledge Graph RAG

| Field | Value |
|-------|-------|
| **Name** | `knowledge-graph` |
| **Category** | `retrieval-strategy` |
| **Options** | `KnowledgeGraphRagOptions` |

**How it transforms the basic call:**

**Note:** The existing knowledge store is file-based JSON with no graph database or adjacency model. This pattern implements *entity-keyword matching* as a lightweight approximation:

1. Extract named entities from the query (capitalized words, known domain terms)
2. Search entries whose title/content mention extracted entities (via keyword matching on entry text)
3. Expand to "related" entries that share extracted entity keywords with initial results (up to `maxEntityDepth` hops)
4. Collect all matched entries (entity-level "hops" through shared keywords)

**Behavior:**

```
Query: "What security policies affect our AWS deployment?"
  → extract entities: ["security", "policies", "AWS", "deployment"]
  → keyword match: "security" → finds "SOC2 Policy", "Access Control Policy"
  → keyword match: "AWS" → finds "AWS Infrastructure Guide"  
  → hop 2: "SOC2 Policy" contains "encryption" → search "encryption" → finds "Encryption Standards"
  → hop 2: "Access Control Policy" contains "IAM" → search "IAM" → finds "IAM Roles"
  → return all collected entries (deduplicated)
```

**Edge cases:**
- Zero entities extracted → fall back to raw query
- Broad entities (e.g., "the", "policy") → filter stopwords before matching
- `maxEntityDepth` limits expansion to prevent drift; stops when all depth levels exhausted
- No shared entities between entries → return only initially matched entries

---

#### Pattern 13: Time-Weighted RAG

| Field | Value |
|-------|-------|
| **Name** | `time-weighted` |
| **Category** | `retrieval-strategy` |
| **Options** | `TimeWeightedRagOptions` |

**How it transforms the basic call:**

1. Retrieve via `queryKnowledge()` (standard vector + relevance scoring)
2. Apply an additional recency boost to the relevance score
3. Decay boost over time using a configurable half-life

**Behavior:**

```
score_adjustment = recencyWeight * e^(-ln(2) * daysSinceUpdate / halfLifeDays)
final_score = original_score * (1 - recencyWeight) + score_adjustment

Example:
  entry A: 10 days old, original relevance 0.80
    → adjustment = 0.3 * e^(-ln(2) * 10/30) = 0.3 * 0.794 = 0.238
    → final = 0.80 * 0.7 + 0.238 = 0.798

  entry B: 90 days old, original relevance 0.85
    → adjustment = 0.3 * e^(-ln(2) * 90/30) = 0.3 * 0.125 = 0.0375
    → final = 0.85 * 0.7 + 0.0375 = 0.6325
```

**Edge cases:**
- `halfLifeDays` extremely large → decay approaches 1 (effectively no time penalty)
- `recencyWeight` = 0 → no effect; standard retrieval
- Entry has no `updatedAt` → use `createdAt` instead
- All entries same age → no ranking change from time weighting

---

#### Pattern 14: Metadata Filtering

| Field | Value |
|-------|-------|
| **Name** | `metadata-filtering` |
| **Category** | `retrieval-strategy` |
| **Options** | `MetadataFilteringOptions` |

**How it transforms the basic call:**

1. Apply metadata pre-filters to the knowledge base before retrieval
2. Only search over entries that match all filter conditions
3. If `strict: true`, reject queries with fields that don't exist
4. If `strict: false`, silently skip invalid field filters

**Behavior:**

```
input: { filters: [
  { field: 'category', operator: 'eq', value: 'security' },
  { field: 'confidence', operator: 'gte', value: 0.7 },
  { field: 'tags', operator: 'contains', value: 'SOC2' },
]}

→ pre-filter entries: 
  entry.category === 'security'
  && entry.confidence >= 0.7
  && entry.tags.includes('SOC2')
→ queryKnowledge over filtered subset
```

**Edge cases:**
- No entries match all filters → return empty with `searchMethod: 'metadata-filter-empty'`
- Filter field doesn't exist → strict mode throws; non-strict mode skips the filter
- `operator: 'in'` with empty array → no entries match (logical: no value matches empty set)
- Conflicting filters (e.g., `gte: 0.9` and `lte: 0.1`) → possible but produces empty set

---

### Category D: Post-Retrieval

---

#### Pattern 15: Contextual Compression

| Field | Value |
|-------|-------|
| **Name** | `contextual-compression` |
| **Category** | `post-retrieval` |
| **Options** | `ContextualCompressionOptions` |

**How it transforms the basic call:**

1. Retrieve results via `queryKnowledge()`
2. Apply compression pipeline:
   - Deduplicate near-identical content passages
   - Trim to `maxTokens` total
   - Optionally extract only passages most relevant to the query
3. Return compressed results

**Behavior:**

```
input: queryKnowledge returns 5 docs (total: 3500 tokens)
→ deduplicate: remove 1 doc that's 95% similar to another → 4 docs
→ trim: truncate long content fields to fit 2000 tokens
→ extract relevant passages (extractRelevantOnly=true):
  for each doc, keep only sentences containing query keywords
→ return compressed RagResult with metadata { originalTokens, compressedTokens, compressionRatio }
```

**Edge cases:**
- Results already under `maxTokens` → no compression applied, returns raw results
- Deduplication removes all but one doc → acceptable, single high-quality result
- `deduplicate` with cosine similarity > 0.95 on embeddings → flag as duplicate
- `extractRelevantOnly` produces empty passages → keep first 100 chars of each doc as fallback

---

#### Pattern 16: LLM-Grader

| Field | Value |
|-------|-------|
| **Name** | `llm-grader` |
| **Category** | `post-retrieval` |
| **Options** | `LlmGraderOptions` |

**How it transforms the basic call:**

1. Retrieve results via `queryKnowledge()`
2. For each result, use an LLM call to grade it against specified criteria
3. Filter out results with grade below `gradeThreshold`
4. Rerank remaining results by grade

**Behavior:**

```
input: queryKnowledge returns 5 docs
→ grade each:
  doc A: relevance=0.92, factuality=0.88 → avg 0.90 → pass
  doc B: relevance=0.30, factuality=0.25 → avg 0.27 → fail
  doc C: relevance=0.85, factuality=0.90 → avg 0.87 → pass
  doc D: relevance=0.45, factuality=0.50 → avg 0.47 → fail
  doc E: relevance=0.95, factuality=0.92 → avg 0.93 → pass
→ filter: keep docs A, C, E
→ rerank: E (0.93), A (0.90), C (0.87)
```

**Edge cases:**
- All docs fail threshold → return empty with `searchMethod: 'grader-rejected-all'`
- LLM grading call fails → skip grading, return raw results with warning in metadata
- Single criterion (`['relevance']`) → simpler, single-score grading
- `maxGradedDocs` exceeds available results → grade all available

---

### Category E: Adaptive

---

#### Pattern 17: Adaptive RAG

| Field | Value |
|-------|-------|
| **Name** | `adaptive-rag` |
| **Category** | `adaptive` |
| **Options** | `AdaptiveRagOptions` |

**How it transforms the basic call:**

Adaptive RAG is a meta-pattern that selects the optimal sub-pattern based on query characteristics:

1. Analyze the query (length, complexity, specificity, domain, freshness needs)
2. Use `strategySelector` to pick the best sub-pattern:
   - `heuristic`: uses the same scoring as `selectBest()` (no LLM call)
   - `llm`: asks an LLM to choose the best pattern
   - `hybrid`: heuristic first, confirm/adjust with LLM if confidence < `minConfidenceToSwitch`
3. Delegate to the selected pattern's `apply()`
4. If selected pattern fails or performs poorly → fall back to `fallbackPattern`

**Behavior:**

```
input: RagContext { query: "Compare Q2 and Q3 revenue trends across segments" }
→ analyze: length=7 words, complexity=high (compare, trends, across segments), 
           requires specificity=high
→ heuristic score: query-transformation=0.72, iterative-agentic=0.68, 
                   retrieval-strategy=0.45
→ strategySelector='heuristic' → pick 'multi-hop'
→ delegate to multi-hop.apply(context)
→ return multi-hop result
```

**Edge cases:**
- Heuristic confidence < `minConfidenceToSwitch` and LLM unavailable → use heuristic anyway
- All patterns score below 0.3 → fall back to `fallbackPattern` directly
- Selected pattern returns empty → fallback pattern automatically
- Circular selection (adaptive calls itself) → guard: registry.trackCaller('adaptive-rag') + check against callingStack before delegating; if already on stack, use fallback immediately

---

### Category F: Framework Adapters (Stubs)

---

#### Pattern 18: Cohere RAG Adapter

| Field | Value |
|-------|-------|
| **Name** | `cohere-rag-adapter` |
| **Category** | `framework-adapter` |
| **Options** | `Record<string, unknown>` |

**Specification:**

Stub that defines the contract for integrating Cohere's RAG capabilities (Cohere Rerank, Cohere Embed, Cohere Chat with retrieval). The `apply()` method throws `NotImplementedError` with guidance on integration steps:

```
NotImplementedError: Pattern 'cohere-rag-adapter' requires the Cohere SDK.
  1. Install: npm install cohere-ai
  2. Implement rerank step: cohere.rerank(query, results)
  3. Replace computeVector() with cohere.embed()
  4. Update queryKnowledge() to use cohere.chat() with documents
```

**Edge cases:**
- All calls to `apply()` throw — this is expected behavior for stubs
- `get()` from registry still works (returns pattern metadata)

---

#### Pattern 19: LlamaIndex RAG Adapter

| Field | Value |
|-------|-------|
| **Name** | `llamaindex-rag-adapter` |
| **Category** | `framework-adapter` |
| **Options** | `Record<string, unknown>` |

**Specification:**

Stub that defines the contract for integrating LlamaIndex's RAG pipeline:

```
NotImplementedError: Pattern 'llamaindex-rag-adapter' requires LlamaIndex.
  1. Install: npm install llamaindex
  2. Create LlamaIndex VectorStoreIndex from KnowledgeEntry[]
  3. Implement query engine with LlamaIndex's RetrieverQueryEngine
  4. Map results back to KnowledgeResult format
```

---

#### Pattern 20: LangChain RAG Adapter

| Field | Value |
|-------|-------|
| **Name** | `langchain-rag-adapter` |
| **Category** | `framework-adapter` |
| **Options** | `Record<string, unknown>` |

**Specification:**

Stub that defines the contract for integrating LangChain's RAG capabilities:

```
NotImplementedError: Pattern 'langchain-rag-adapter' requires LangChain.
  1. Install: npm install @langchain/core @langchain/community
  2. Create LangChain Document[] from KnowledgeEntry[]
  3. Implement chain: context → stuff → loadQAChain or RetrievalQAChain
  4. Map chain result back to RagResult format
```

---

## 6. Non-Goals

The following are explicitly **out of scope** for this specification:

1. **LLM integration**: This spec defines the pattern architecture and retrieval logic only. The LLM calls for HyDE generation, self-critique, grading, agentic decisions, etc. are abstracted — the implementation should call whatever LLM the Business OS runtime provides (callers provide context; the pattern does not import an LLM client directly).

2. **Persistent storage**: Patterns operate on the existing `getStateRaw()` / `queryKnowledge()` file-based store. No new storage or database migrations.

3. **Real-time streaming**: All patterns return complete `RagResult` objects. Streaming partial results is not covered.

4. **Monitoring/telemetry**: Individual patterns do not emit metrics. The `RagPatternRegistry` may track aggregate stats (`totalExecutions`, `averageQueryTimeMs`), but detailed per-pattern observability is handled by the existing observability layer.

5. **Chunking/Indexing**: Parent-Document and Multi-Representation patterns assume chunking is handled internally. A separate indexing service is out of scope.

6. **Security/Access Control**: Patterns inherit the existing `agentTrustLevel` and `accessLevel` filtering from `queryKnowledge()`. No additional auth is added.

7. **The actual framework SDKs**: Patterns 18–20 provide type stubs only. Actual SDK integration is deferred.

---

## 7. Test Plan

All tests use `bun:test` with `describe`/`it`/`expect`/`beforeEach`.

### 7.1 Registry Tests (`rag-patterns.test.ts`)

| Test | Description |
|------|-------------|
| Fresh registry is empty | `new RagPatternRegistry().list()` returns `[]` |
| Register a pattern | `register(pattern)` → `get('hyde')` returns the pattern |
| Register all | `registerAll([...])` → count matches |
| Unregister | `unregister('hyde')` → `get('hyde')` returns `undefined` |
| List by category | `listByCategory('query-transformation')` returns correct patterns |
| `selectBest()` with short query | Returns a `query-transformation` pattern |
| `selectBest()` with high-complexity query | Returns an `iterative-agentic` pattern |
| `selectBest()` with empty query | Throws or returns default |
| Stats | `getStats()` returns correct counts |
| Health | `health()` shows status based on registration |

### 7.2 Per-Pattern Tests

Each pattern needs these test categories:

| Category | Test Cases |
|----------|------------|
| **Basic execution** | Pattern accepts `RagContext` and returns `RagResult` with correct shape |
| **Empty knowledge** | Pattern handles empty knowledge store gracefully |
| **Edge: trivial query** | Single-word or very short query |
| **Edge: missing params** | Required options missing → Zod throws |
| **Boundary: maxResults** | Pattern respects maxResults cap |
| **Singleton identity** | Singleton export matches `new RagPatternRegistry()` |
| **Framework adapters** | Calling `apply()` on patterns 18–20 throws `NotImplementedError` with descriptive message |

### 7.3 Integration Tests

| Test | Description |
|------|-------------|
| Pattern → `queryKnowledge()` | Mock `queryKnowledge`, verify the pattern calls it with expected inputs |
| Full registry → selection → execution | `selectBest()` picks a pattern → `apply()` returns valid results |

### 7.4 Specific Pattern Edge Cases

| Pattern | Edge Cases |
|---------|------------|
| HyDE | LLM unavailable for hypo gen, single-word query, empty template |
| Query Translation | All variations identical, one variation returns empty |
| Multi-hop | First hop empty, circular dependency, simple query |
| Agentic RAG | Agent decision fails, all rounds low relevance |
| Self-RAG | All docs fail critique, critique LLM unavailable |
| Corrective RAG | Rewrite degrades quality, max rewrites exhausted |
| FLARE | All tokens high-confidence, retrieval fails mid-generation |
| Iterative RAG | Zero new results per iteration, convergence detection |
| Ensemble | One retriever returns empty, all empty |
| Parent-Document | No parent-child relationships, single huge doc |
| Multi-Representation | Short entries, LLM unavailable |
| Knowledge Graph | Zero entities extracted, circular graph references |
| Time-Weighted | `recencyWeight=0`, all entries same age |
| Metadata Filtering | No entries match filters, strict vs non-strict mode |
| Contextual Compression | Results under maxTokens, dedup removes everything |
| LLM-Grader | All docs fail threshold, grading LLM fails |
| Adaptive | Heuristic confidence below threshold, fallback activation |

---

## 8. Implementation Notes

### 8.1 File Structure

```
server/agents/advanced/
  └── rag-patterns.ts          # Types, registry, engine, singleton, all pattern implementations

server/agents/advanced/__tests__/
  └── rag-patterns.test.ts     # All tests
```

**Guardrail:** If the single-file implementation exceeds 2,000 lines, split into a directory:
```
server/agents/advanced/rag-patterns/
  ├── types.ts                 # Zod schemas + type exports
  ├── registry.ts              # RagPatternRegistry + RagEngine + singleton
  ├── patterns/
  │   ├── query-transforms.ts  # P1-P3 (HyDE, Query Translation, Multi-hop)
  │   ├── iterative.ts         # P4-P8 (Agentic, Self, Corrective, FLARE, Iterative)
  │   ├── retrieval.ts         # P9, P11-P14 (Ensemble, Multi-Rep, KG, Time, Metadata)
  │   ├── post-retrieval.ts    # P10, P15-P16 (Parent-Doc, Compression, Grader)
  │   ├── adaptive.ts          # P17 (Adaptive RAG)
  │   └── adapters.ts          # P18-P20 (Cohere, LlamaIndex, LangChain stubs)
  └── index.ts                 # Barrel + auto-register all patterns into singleton
```

The split is deferred until file size demands it.

### 8.2 Module Structure (within `rag-patterns.ts`)

```
1. Imports
2. Zod schemas (all types in order of dependency)
3. Type exports (inferred from Zod)
4. Default constants
5. NotImplementedError class
6. Internal helpers (heuristic scoring, merge strategies, relevance grading)
7. RagPattern interface
8. RagEngine class
9. Pattern implementations (1–20), each as a class implementing RagPattern
10. RagPatternRegistry class
11. Singleton export
```

### 8.3 Unsupported imports

The pattern module must not import:
- Any LLM client directly (receives responses via callbacks or direct function references in options)
- External framework SDKs (patterns 18–20 are stubs)
- Express or HTTP-layer types

### 8.4 Supported imports

```ts
import { z } from 'zod';
import { randomUUID } from 'crypto';
import { queryKnowledge } from '../../knowledge/retrieval';
import { computeVector, cosineSimilarity } from '../../knowledge/vector';
import { bm25Search } from '../../knowledge/embedding';
import { getStateRaw } from '../../knowledge/store';
import type { KnowledgeQuery, KnowledgeResult, KnowledgeEntry, KnowledgeCategory } from '../../knowledge/types';
```

### 8.5 Barrel Export (in `server/agents/index.ts`)

```ts
export { RagPatternRegistry, ragPatternRegistry, NotImplementedError } from './advanced/rag-patterns';
export type {
  RagPatternCategory, RagContext, RagResult, RagPattern,
  RagRegistryStats, RagRegistryHealth,
  HydeOptions, QueryTranslationOptions, MultiHopOptions,
  AgenticRagOptions, SelfRagOptions, CorrectiveRagOptions,
  FlareOptions, IterativeRagOptions, EnsembleRetrieverOptions,
  ParentDocumentOptions, MultiRepresentationOptions, KnowledgeGraphRagOptions,
  TimeWeightedRagOptions, MetadataFilteringOptions,
  ContextualCompressionOptions, LlmGraderOptions, AdaptiveRagOptions,
  FrameworkAdapterOptions, PatternConfig,
  RagPatternCategoryEnum, RAG_PATTERN_CATEGORY_LABELS,
} from './advanced/rag-patterns';
```

---

*End of specification.*
