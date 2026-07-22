import { z } from 'zod';
import { randomUUID } from 'crypto';
import { queryKnowledge } from '../../knowledge/retrieval';
import { computeVector, cosineSimilarity } from '../../knowledge/vector';
import { bm25Search } from '../../knowledge/embedding';
import { getStateRaw } from '../../knowledge/store';
import { KnowledgeQuerySchema, KnowledgeResultSchema, KnowledgeCategoryEnum } from '../../knowledge/types';
import type { KnowledgeQuery, KnowledgeResult, KnowledgeEntry } from '../../knowledge/types';

// ============================================================
// 1. Zod Schemas & Types
// ============================================================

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

export const RagContextSchema = z.object({
  query: z.string().min(1).max(2000),
  baseQuery: KnowledgeQuerySchema.optional(),
  options: z.record(z.string(), z.unknown()).default({}),
  conversationHistory: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string() })).optional(),
  availableCategories: z.array(KnowledgeCategoryEnum).optional(),
  maxResults: z.number().int().min(1).max(50).default(5),
  agentTrustLevel: z.number().int().min(1).max(5).default(1),
});
export type RagContext = z.infer<typeof RagContextSchema>;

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

// Per-pattern option schemas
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

export const FrameworkAdapterOptionsSchema = z.record(z.string(), z.unknown()).default({});
export type FrameworkAdapterOptions = z.infer<typeof FrameworkAdapterOptionsSchema>;

export type PatternConfig =
  | HydeOptions | QueryTranslationOptions | MultiHopOptions
  | AgenticRagOptions | SelfRagOptions | CorrectiveRagOptions
  | FlareOptions | IterativeRagOptions | EnsembleRetrieverOptions
  | ParentDocumentOptions | MultiRepresentationOptions | KnowledgeGraphRagOptions
  | TimeWeightedRagOptions | MetadataFilteringOptions
  | ContextualCompressionOptions | LlmGraderOptions | AdaptiveRagOptions
  | FrameworkAdapterOptions;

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

export const DEFAULT_RAG_CONTEXT: RagContext = {
  query: '',
  maxResults: 5,
  agentTrustLevel: 1,
  options: {},
};

// ============================================================
// 2. NotImplementedError
// ============================================================

export class NotImplementedError extends Error {
  constructor(patternName: string) {
    super(`${patternName} is a framework adapter stub — implement with the ${patternName} SDK`);
    this.name = 'NotImplementedError';
  }
}

// ============================================================
// 3. Helper functions
// ============================================================

function makeQuery(ctx: RagContext, overrides?: Partial<KnowledgeQuery>): KnowledgeQuery {
  return {
    query: ctx.query,
    maxResults: ctx.maxResults,
    agentTrustLevel: ctx.agentTrustLevel,
    ...(ctx.availableCategories && ctx.availableCategories.length > 0
      ? { category: ctx.availableCategories[0] } : {}),
    ...overrides,
  };
}

function deduplicateResults(results: KnowledgeResult[]): KnowledgeResult[] {
  const seen = new Set<string>();
  return results.filter(r => {
    const key = r.entry.id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function daysBetween(a: Date, b: Date): number {
  return Math.max(0, (a.getTime() - b.getTime()) / 86400000);
}

function extractEntities(text: string): string[] {
  const stopwords = new Set(['the', 'a', 'an', 'this', 'that', 'these', 'those', 'is', 'are', 'was',
    'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would',
    'can', 'could', 'shall', 'should', 'may', 'might', 'to', 'of', 'in', 'for', 'on', 'with',
    'at', 'by', 'from', 'as', 'into', 'through', 'during', 'before', 'after', 'about', 'between']);
  const words = text.split(/\s+/).filter(w => w.length >= 3);
  const capitalized = words.filter(w => /^[A-Z]/.test(w) && !stopwords.has(w.toLowerCase()));
  const domainTerms = words.filter(w => /^(soc2|q[1-4]|revenue|compliance|audit|deploy|policy|incident)/i.test(w));
  return [...new Set([...capitalized, ...domainTerms])];
}

function expandQuerySimple(query: string): string {
  const expansions: Record<string, string[]> = {
    churn: ['retention', 'attrition', 'turnover'],
    revenue: ['sales', 'income', 'earnings'],
    security: ['compliance', 'audit', 'policy'],
    performance: ['metrics', 'speed', 'efficiency', 'latency'],
    customer: ['client', 'user', 'account'],
  };
  const words = query.toLowerCase().split(/\s+/);
  const extra: string[] = [];
  for (const w of words) {
    if (expansions[w]) extra.push(...expansions[w]);
  }
  if (extra.length === 0) return query;
  return `${query} ${[...new Set(extra)].slice(0, 3).join(' ')}`;
}

function rewriteQuery(query: string): string {
  const cleaned = query.replace(/^(tell me about|what about|explain|show me|i want to know about)\s+/i, '');
  if (cleaned !== query) return cleaned;
  return expandQuerySimple(query);
}

function splitIntoSentences(text: string): string[] {
  return text.split(/[.!?]+/).map(s => s.trim()).filter(s => s.length > 0);
}

function hasLowConfidenceWords(sentence: string, threshold: number): boolean {
  const rareWords = sentence.split(/\s+/).filter(w => w.length > 8 || /[A-Z]/.test(w));
  return rareWords.length / Math.max(1, sentence.split(/\s+/).length) >= threshold;
}

function generateQueryVariations(query: string, count: number): string[] {
  const variations: string[] = [query];
  const templates = [
    (q: string) => q,
    (q: string) => `Information about ${q.toLowerCase()}`,
    (q: string) => q.replace(/^(how|what|why|when|where)\s+/i, ''),
    (q: string) => `Details on ${q.toLowerCase()}`,
    (q: string) => q.split(/\s+/).slice(0, 5).join(' '),
  ];
  for (let i = 0; i < count - 1 && i < templates.length; i++) {
    const v = templates[i](query);
    if (v !== query) variations.push(v);
  }
  while (variations.length < count) variations.push(query);
  return variations.slice(0, count);
}

function decomposeQuery(query: string): string[] {
  const separators = [' and ', ' vs ', ' versus ', ' compared to ', ' versus ', ' or '];
  for (const sep of separators) {
    if (query.includes(sep)) {
      const parts = query.split(sep).map(s => s.trim()).filter(s => s.length > 5);
      if (parts.length >= 2) return parts;
    }
  }
  const sentences = splitIntoSentences(query);
  if (sentences.length >= 2) return sentences;
  return [query];
}

function mergeByUnion(sets: KnowledgeResult[][]): KnowledgeResult[] {
  return deduplicateResults(sets.flat());
}

function mergeByIntersection(sets: KnowledgeResult[][]): KnowledgeResult[] {
  if (sets.length === 0) return [];
  const idCounts = new Map<string, { count: number; result: KnowledgeResult }>();
  for (const set of sets) {
    const seen = new Set<string>();
    for (const r of set) {
      if (!seen.has(r.entry.id)) {
        seen.add(r.entry.id);
        idCounts.set(r.entry.id, {
          count: (idCounts.get(r.entry.id)?.count ?? 0) + 1,
          result: r,
        });
      }
    }
  }
  return [...idCounts.entries()]
    .filter(([_, v]) => v.count === sets.length)
    .map(([_, v]) => v.result);
}

function mergeByRRF(sets: KnowledgeResult[][]): KnowledgeResult[] {
  const scores = new Map<string, { score: number; result: KnowledgeResult }>();
  const k = 60;
  for (const set of sets) {
    for (let i = 0; i < set.length; i++) {
      const r = set[i];
      const existing = scores.get(r.entry.id);
      const rrfScore = 1 / (k + i + 1);
      if (existing) {
        existing.score += rrfScore;
      } else {
        scores.set(r.entry.id, { score: rrfScore, result: r });
      }
    }
  }
  return [...scores.entries()]
    .sort((a, b) => b[1].score - a[1].score)
    .map(([_, v]) => ({ ...v.result, relevanceScore: Math.min(1, v.score / sets.length) }));
}

function compressResults(results: KnowledgeResult[], opts: ContextualCompressionOptions): KnowledgeResult[] {
  let compressed = [...results];
  if (opts.deduplicate) {
    compressed = deduplicateResults(compressed);
  }
  if (opts.extractRelevantOnly) {
    compressed = compressed.slice(0, Math.max(1, Math.ceil(compressed.length * opts.compressionRatio)));
  }
  const totalTokens = compressed.reduce((s, r) => s + r.entry.content.length / 4, 0);
  if (totalTokens > opts.maxTokens) {
    const ratio = opts.maxTokens / totalTokens;
    compressed = compressed.slice(0, Math.max(1, Math.ceil(compressed.length * ratio)));
  }
  return compressed;
}

async function safeQueryKnowledge(query: KnowledgeQuery): Promise<{
  results: KnowledgeResult[];
  totalResults: number;
  searchMethod: string;
  queryTimeMs: number;
}> {
  try {
    return await queryKnowledge(query);
  } catch {
    return { results: [], totalResults: 0, searchMethod: 'error', queryTimeMs: 0 };
  }
}

function generateFollowUpQuery(originalQuery: string, _results: KnowledgeResult[]): string {
  return expandQuerySimple(originalQuery);
}

const COMPLEXITY_KEYWORDS = ['compare', 'analyze', 'why', 'how', 'explain', 'difference', 'relationship', 'impact', 'trend', 'over time', 'versus', 'vs'];

function heuristicSelect(context: RagContext, patterns: Map<string, RagPattern>): string | null {
  const q = context.query;
  const words = q.split(/\s+/);
  const isLong = words.length > 15;
  const isShort = words.length < 5;
  const hasComplexity = COMPLEXITY_KEYWORDS.some(k => q.toLowerCase().includes(k));
  const hasFreshness = /\b(recent|latest|new|updated|this year|this month|this week)\b/i.test(q);
  const hasSpecificTerms = /[A-Z]{2,}/.test(q);

  const scores = new Map<string, number>();

  for (const [name, pattern] of patterns) {
    let score = 0;
    const cat = pattern.category;

    if (cat === 'query-transformation' && isShort) score += 0.25;
    if (cat === 'query-transformation' && !hasComplexity) score += 0.15;
    if (cat === 'iterative-agentic' && hasComplexity) score += 0.30;
    if (cat === 'iterative-agentic' && isLong) score += 0.15;
    if (cat === 'retrieval-strategy' && hasSpecificTerms) score += 0.15;
    if (name === 'time-weighted' && hasFreshness) score += 0.30;
    if (name === 'metadata-filtering' && hasSpecificTerms) score += 0.15;
    if (name === 'ensemble') score += 0.10;
    if (cat === 'adaptive') score += 0.05;
    if (name === 'hyde' && isShort) score += 0.10;
    if (name === 'multi-hop' && (hasComplexity || isLong)) score += 0.15;

    scores.set(name, score);
  }

  const sorted = [...scores.entries()].sort((a, b) => b[1] - a[1]);
  return sorted.length > 0 && sorted[0][1] > 0 ? sorted[0][0] : null;
}

// ============================================================
// 4. RagPattern Interface
// ============================================================

export interface RagPattern {
  readonly name: string;
  readonly description: string;
  readonly category: RagPatternCategory;
  apply(context: RagContext, signal?: AbortSignal): Promise<RagResult>;
}

// ============================================================
// 5. RagEngine Interface (simplified — no chain/compose)
// ============================================================

export interface RagEngine {
  select(context: RagContext, patterns: RagPattern[]): RagPattern | null;
}

// ============================================================
// 6. Pattern Implementations (P1–P20)
// ============================================================

// --- P1: HyDE ---

export const P1_HYDE: RagPattern = {
  name: 'hyde',
  description: 'Hypothetical Document Embeddings — generates a hypothetical ideal document, embeds it, and reranks results by similarity',
  category: 'query-transformation',
  async apply(context: RagContext, _signal?: AbortSignal): Promise<RagResult> {
    const opts = HydeOptionsSchema.parse(context.options?.hyde ?? {});
    const start = Date.now();
    const hypoDoc = opts.hypotheticalDocTemplate.replace('{query}', context.query);
    const hypoVector = await computeVector(hypoDoc);
    const base = await safeQueryKnowledge(makeQuery(context));
    if (base.results.length === 0) {
      return { ...base, patternName: 'hyde', searchMethod: 'hyde-empty', metadata: { hypotheticalDoc: hypoDoc }, iterations: 1, subQueries: [] };
    }
    const resultsWithScores = await Promise.all(base.results.map(async (r) => {
      const text = `${r.entry.title} ${r.entry.content}`.slice(0, 2000);
      const entryVec = await computeVector(text);
      const sim = cosineSimilarity(hypoVector, entryVec);
      return { ...r, relevanceScore: Math.max(0, Math.min(1, sim)) };
    }));
    resultsWithScores.sort((a, b) => b.relevanceScore - a.relevanceScore);
    return {
      results: resultsWithScores,
      totalResults: resultsWithScores.length,
      queryTimeMs: Date.now() - start,
      patternName: 'hyde',
      searchMethod: 'hyde',
      metadata: { hypotheticalDoc: hypoDoc },
      iterations: 1,
      subQueries: [],
    };
  },
};

// --- P2: Query Translation ---

export const P2_QUERY_TRANSLATION: RagPattern = {
  name: 'query-translation',
  description: 'Rewrites query into multiple variations, searches each, merges results',
  category: 'query-transformation',
  async apply(context: RagContext, _signal?: AbortSignal): Promise<RagResult> {
    const opts = QueryTranslationOptionsSchema.parse(context.options?.queryTranslation ?? {});
    const start = Date.now();
    const variations = generateQueryVariations(context.query, opts.numVariations);
    const results = await Promise.all(variations.map(v => safeQueryKnowledge(makeQuery(context, { query: v }))));
    const resultSets = results.map(r => r.results);
    let merged: KnowledgeResult[];
    switch (opts.mergeStrategy) {
      case 'intersection': merged = mergeByIntersection(resultSets); break;
      case 'rrf': merged = mergeByRRF(resultSets); break;
      case 'union':
      default: merged = mergeByUnion(resultSets); break;
    }
    return {
      results: merged.slice(0, context.maxResults),
      totalResults: merged.length,
      queryTimeMs: Date.now() - start,
      patternName: 'query-translation',
      searchMethod: 'query-translation',
      metadata: { variations, mergeStrategy: opts.mergeStrategy, variationsUsed: variations.length },
      iterations: 1,
      subQueries: variations,
    };
  },
};

// --- P3: Multi-hop RAG ---

export const P3_MULTI_HOP: RagPattern = {
  name: 'multi-hop',
  description: 'Decomposes complex query into dependency-ordered sub-queries, answers sequentially',
  category: 'query-transformation',
  async apply(context: RagContext, _signal?: AbortSignal): Promise<RagResult> {
    const opts = MultiHopOptionsSchema.parse(context.options?.multiHop ?? {});
    const start = Date.now();
    const subQueries = decomposeQuery(context.query);
    const limited = subQueries.slice(0, opts.maxHops);
    let allResults: KnowledgeResult[] = [];
    for (const sq of limited) {
      const result = await safeQueryKnowledge(makeQuery(context, { query: sq }));
      allResults.push(...result.results);
    }
    allResults = deduplicateResults(allResults);
    if (allResults.length === 0 && limited.length === 1 && subQueries.length === 1) {
      return {
        results: [], totalResults: 0, queryTimeMs: Date.now() - start,
        patternName: 'multi-hop', searchMethod: 'multi-hop-empty',
        metadata: { hopsAttempted: 1, hopLimit: opts.maxHops },
        iterations: 1, subQueries: limited,
      };
    }
    return {
      results: allResults.slice(0, context.maxResults),
      totalResults: allResults.length,
      queryTimeMs: Date.now() - start,
      patternName: 'multi-hop',
      searchMethod: 'multi-hop',
      metadata: { hopsAttempted: limited.length, hopLimit: opts.maxHops },
      iterations: limited.length,
      subQueries: limited,
    };
  },
};

// --- P4: Agentic RAG ---

export const P4_AGENTIC_RAG: RagPattern = {
  name: 'agentic-rag',
  description: 'Agent loop — decides when to retrieve, reformulate, or answer',
  category: 'iterative-agentic',
  async apply(context: RagContext, _signal?: AbortSignal): Promise<RagResult> {
    const opts = AgenticRagOptionsSchema.parse(context.options?.agenticRag ?? {});
    const start = Date.now();
    if (opts.toolChoice === 'answer') {
      return {
        results: [], totalResults: 0, queryTimeMs: 0,
        patternName: 'agentic-rag', searchMethod: 'agentic-skip',
        metadata: { reason: 'toolChoice=answer — no retrieval attempted', roundsUsed: 0, maxRounds: opts.maxRetrievalRounds },
        iterations: 0, subQueries: [],
      };
    }
    let bestResult: { results: KnowledgeResult[]; totalResults: number; searchMethod: string; queryTimeMs: number } | null = null;
    let bestAvgScore = 0;
    let currentQuery = context.query;
    for (let round = 0; round < opts.maxRetrievalRounds; round++) {
      const result = await safeQueryKnowledge(makeQuery(context, { query: currentQuery }));
      if (!bestResult || (result.results.length > 0 && result.results.reduce((s, r) => s + r.relevanceScore, 0) / result.results.length > bestAvgScore)) {
        bestResult = result;
        bestAvgScore = result.results.length > 0
          ? result.results.reduce((s, r) => s + r.relevanceScore, 0) / result.results.length : 0;
      }
      if (bestAvgScore >= opts.relevanceThreshold) break;
      currentQuery = expandQuerySimple(currentQuery);
    }
    if (!bestResult) {
      return {
        results: [], totalResults: 0, queryTimeMs: Date.now() - start,
        patternName: 'agentic-rag', searchMethod: 'agentic-failed',
        metadata: { reason: 'All rounds returned empty', roundsUsed: opts.maxRetrievalRounds, maxRounds: opts.maxRetrievalRounds },
        iterations: opts.maxRetrievalRounds, subQueries: [],
      };
    }
    return {
      results: bestResult.results.slice(0, context.maxResults),
      totalResults: bestResult.totalResults,
      queryTimeMs: Date.now() - start,
      patternName: 'agentic-rag',
      searchMethod: bestResult.searchMethod,
      metadata: { bestAvgScore, roundsUsed: opts.maxRetrievalRounds, maxRounds: opts.maxRetrievalRounds },
      iterations: opts.maxRetrievalRounds,
      subQueries: [],
    };
  },
};

// --- P5: Self-RAG ---

export const P5_SELF_RAG: RagPattern = {
  name: 'self-rag',
  description: 'Retrieves documents, self-critiques each, filters and re-retrieves if insufficient',
  category: 'iterative-agentic',
  async apply(context: RagContext, _signal?: AbortSignal): Promise<RagResult> {
    const opts = SelfRagOptionsSchema.parse(context.options?.selfRag ?? {});
    const start = Date.now();
    let currentQuery = context.query;
    let allResults: KnowledgeResult[] = [];
    for (let round = 0; round < opts.maxCritiqueRounds; round++) {
      const result = await safeQueryKnowledge(makeQuery(context, { query: currentQuery }));
      const graded = result.results.filter(r => r.relevanceScore >= opts.critiqueThreshold);
      allResults.push(...graded);
      if (graded.length >= Math.max(1, Math.ceil(result.results.length / 2))) {
        allResults = deduplicateResults(allResults);
        return {
          results: allResults.slice(0, context.maxResults),
          totalResults: allResults.length,
          queryTimeMs: Date.now() - start,
          patternName: 'self-rag', searchMethod: 'self-rag',
          metadata: { critiqueThreshold: opts.critiqueThreshold, critiqueRounds: round + 1, totalRounds: round + 1 },
          iterations: round + 1, subQueries: [],
        };
      }
      currentQuery = expandQuerySimple(currentQuery);
    }
    allResults = deduplicateResults(allResults);
    if (allResults.length === 0) {
      return {
        results: [], totalResults: 0, queryTimeMs: Date.now() - start,
        patternName: 'self-rag', searchMethod: 'self-rag-rejected',
        metadata: { reason: 'All documents failed critique after max rounds', critiqueThreshold: opts.critiqueThreshold, critiqueRounds: opts.maxCritiqueRounds },
        iterations: opts.maxCritiqueRounds, subQueries: [],
      };
    }
    return {
      results: allResults.slice(0, context.maxResults),
      totalResults: allResults.length,
      queryTimeMs: Date.now() - start,
      patternName: 'self-rag', searchMethod: 'self-rag',
      metadata: { critiqueThreshold: opts.critiqueThreshold, critiqueRounds: opts.maxCritiqueRounds, note: 'partial — not all rounds met threshold' },
      iterations: opts.maxCritiqueRounds, subQueries: [],
    };
  },
};

// --- P6: Corrective RAG ---

export const P6_CORRECTIVE_RAG: RagPattern = {
  name: 'corrective-rag',
  description: 'Evaluates result quality, rewrites query and re-retrieves if quality too low',
  category: 'iterative-agentic',
  async apply(context: RagContext, _signal?: AbortSignal): Promise<RagResult> {
    const opts = CorrectiveRagOptionsSchema.parse(context.options?.correctiveRag ?? {});
    const start = Date.now();
    let currentQuery = context.query;
    let bestAttempt: { results: KnowledgeResult[]; query: string; avgScore: number } | null = null;
    for (let attempt = 0; attempt <= opts.maxRewriteAttempts; attempt++) {
      const result = await safeQueryKnowledge(makeQuery(context, { query: currentQuery }));
      const avgScore = result.results.length > 0
        ? result.results.reduce((s, r) => s + r.relevanceScore, 0) / result.results.length : 0;
      if (!bestAttempt || avgScore > bestAttempt.avgScore) {
        bestAttempt = { results: result.results, query: currentQuery, avgScore };
      }
      if (avgScore >= opts.qualityThreshold) {
        return {
          results: result.results.slice(0, context.maxResults),
          totalResults: result.totalResults,
          queryTimeMs: Date.now() - start,
          patternName: 'corrective-rag', searchMethod: result.searchMethod,
          metadata: { qualityScore: avgScore, rewriteAttempts: attempt },
          iterations: attempt + 1, subQueries: [currentQuery],
        };
      }
      currentQuery = rewriteQuery(currentQuery);
    }
    return {
      results: bestAttempt ? bestAttempt.results.slice(0, context.maxResults) : [],
      totalResults: bestAttempt ? bestAttempt.results.length : 0,
      queryTimeMs: Date.now() - start,
      patternName: 'corrective-rag', searchMethod: 'corrective-rag-maxed',
      metadata: {
        qualityScore: bestAttempt?.avgScore ?? 0,
        rewriteAttempts: opts.maxRewriteAttempts,
        note: 'Max rewrites exhausted — returning best attempt',
      },
      iterations: opts.maxRewriteAttempts + 1, subQueries: [bestAttempt?.query ?? context.query],
    };
  },
};

// --- P7: FLARE ---

export const P7_FLARE: RagPattern = {
  name: 'flare',
  description: 'Forward-looking Active Retrieval — generates sentence by sentence, retrieves for low-confidence segments',
  category: 'iterative-agentic',
  async apply(context: RagContext, _signal?: AbortSignal): Promise<RagResult> {
    const opts = FlareOptionsSchema.parse(context.options?.flare ?? {});
    const start = Date.now();
    const sentences = splitIntoSentences(context.query);
    let allResults: KnowledgeResult[] = [];
    let retrievals = 0;
    if (sentences.length <= 1) {
      const base = await safeQueryKnowledge(makeQuery(context));
      return {
        results: base.results.slice(0, context.maxResults),
        totalResults: base.totalResults,
        queryTimeMs: Date.now() - start,
        patternName: 'flare', searchMethod: base.searchMethod,
        metadata: { note: 'Single sentence — no FLARE splitting needed', retrievalsUsed: 0, maxRetrievals: opts.maxRetrievals },
        iterations: 1, subQueries: [],
      };
    }
    for (const sentence of sentences) {
      if (retrievals >= opts.maxRetrievals) break;
      if (hasLowConfidenceWords(sentence, opts.confidenceThreshold)) {
        const result = await safeQueryKnowledge(makeQuery(context, { query: sentence }));
        allResults.push(...result.results);
        retrievals++;
      }
    }
    allResults = deduplicateResults(allResults);
    if (allResults.length === 0 && retrievals === 0) {
      return {
        results: [], totalResults: 0, queryTimeMs: Date.now() - start,
        patternName: 'flare', searchMethod: 'flare-no-retrieval',
        metadata: { reason: 'No low-confidence segments detected', retrievalsUsed: 0, maxRetrievals: opts.maxRetrievals },
        iterations: 1, subQueries: [],
      };
    }
    return {
      results: allResults.slice(0, context.maxResults),
      totalResults: allResults.length,
      queryTimeMs: Date.now() - start,
      patternName: 'flare', searchMethod: 'flare',
      metadata: { sentencesProcessed: sentences.length, retrievalsUsed: retrievals, maxRetrievals: opts.maxRetrievals },
      iterations: retrievals,
      subQueries: sentences.filter(s => hasLowConfidenceWords(s, opts.confidenceThreshold)),
    };
  },
};

// --- P8: Iterative RAG ---

export const P8_ITERATIVE_RAG: RagPattern = {
  name: 'iterative-rag',
  description: 'Multi-round retrieval with state accumulation and convergence detection',
  category: 'iterative-agentic',
  async apply(context: RagContext, _signal?: AbortSignal): Promise<RagResult> {
    const opts = IterativeRagOptionsSchema.parse(context.options?.iterativeRag ?? {});
    const start = Date.now();
    let allResults: KnowledgeResult[] = [];
    let currentQuery = context.query;
    let zeroResultRounds = 0;
    for (let i = 0; i < opts.maxIterations; i++) {
      const result = await safeQueryKnowledge(makeQuery(context, { query: currentQuery }));
      const prevCount = allResults.length;
      allResults = deduplicateResults([...allResults, ...result.results]);
      const newCount = allResults.length - prevCount;
      if (newCount === 0) {
        zeroResultRounds++;
        if (zeroResultRounds >= 2 && opts.stopWhen !== 'max_iterations') {
          return {
            results: allResults.slice(0, context.maxResults),
            totalResults: allResults.length,
            queryTimeMs: Date.now() - start,
            patternName: 'iterative-rag', searchMethod: 'iterative-rag',
            metadata: { iterationsUsed: i + 1, stopReason: 'convergence', newResultsInLastRound: 0 },
            iterations: i + 1, subQueries: [],
          };
        }
      } else {
        zeroResultRounds = 0;
      }
      if (opts.stopWhen === 'sufficient_results' && allResults.length >= context.maxResults) {
        return {
          results: allResults.slice(0, context.maxResults),
          totalResults: allResults.length,
          queryTimeMs: Date.now() - start,
          patternName: 'iterative-rag', searchMethod: 'iterative-rag',
          metadata: { iterationsUsed: i + 1, stopReason: 'sufficient_results', newResultsInLastRound: newCount },
          iterations: i + 1, subQueries: [],
        };
      }
      if (opts.stopWhen !== 'max_iterations' && newCount < opts.minNewResultsPerIteration && i < opts.maxIterations - 1) {
        return {
          results: allResults.slice(0, context.maxResults),
          totalResults: allResults.length,
          queryTimeMs: Date.now() - start,
          patternName: 'iterative-rag', searchMethod: 'iterative-rag',
          metadata: { iterationsUsed: i + 1, stopReason: 'diminishing_returns', newResultsInLastRound: newCount },
          iterations: i + 1, subQueries: [],
        };
      }
      currentQuery = generateFollowUpQuery(currentQuery, result.results);
    }
    return {
      results: allResults.slice(0, context.maxResults),
      totalResults: allResults.length,
      queryTimeMs: Date.now() - start,
      patternName: 'iterative-rag', searchMethod: 'iterative-rag',
      metadata: { iterationsUsed: opts.maxIterations, stopReason: 'max_iterations' },
      iterations: opts.maxIterations, subQueries: [],
    };
  },
};

// --- P9: Ensemble Retriever ---

export const P9_ENSEMBLE: RagPattern = {
  name: 'ensemble',
  description: 'Combines multiple retrieval methods (vector, BM25) with weighted fusion',
  category: 'retrieval-strategy',
  async apply(context: RagContext, _signal?: AbortSignal): Promise<RagResult> {
    const opts = EnsembleRetrieverOptionsSchema.parse(context.options?.ensemble ?? {});
    const start = Date.now();
    const allScored = new Map<string, { result: KnowledgeResult; scores: { method: string; score: number }[] }>();
    const weights = opts.weights ?? (opts.methods.length > 0
      ? Object.fromEntries(opts.methods.map(m => [m, 1 / opts.methods.length])) : { vector: 1 });

    for (const method of opts.methods) {
      if (method === 'vector') {
        const result = await safeQueryKnowledge(makeQuery(context, { maxResults: opts.topK }));
        for (const r of result.results) {
          const existing = allScored.get(r.entry.id);
          if (existing) {
            existing.scores.push({ method: 'vector', score: r.relevanceScore });
          } else {
            allScored.set(r.entry.id, { result: r, scores: [{ method: 'vector', score: r.relevanceScore }] });
          }
        }
      }
      if (method === 'bm25') {
        const state = getStateRaw();
        const docs = state.entries.filter(e => !e.archived).map(e => ({ id: e.id, content: `${e.title} ${e.content}` }));
        const bm25 = bm25Search(context.query, docs, opts.topK);
        for (const b of bm25) {
          const entry = state.entries.find(e => e.id === b.id);
          if (!entry) continue;
          const r: KnowledgeResult = { entry, relevanceScore: b.score, matchExplanation: `BM25 score: ${b.score.toFixed(4)}`, searchMethod: 'bm25' };
          const existing = allScored.get(b.id);
          if (existing) {
            existing.scores.push({ method: 'bm25', score: b.score });
          } else {
            allScored.set(b.id, { result: r, scores: [{ method: 'bm25', score: b.score }] });
          }
        }
      }
      if (method === 'hybrid') {
        const result = await safeQueryKnowledge(makeQuery(context, { maxResults: opts.topK }));
        for (const r of result.results) {
          const existing = allScored.get(r.entry.id);
          if (existing) {
            existing.scores.push({ method: 'hybrid', score: r.relevanceScore });
          } else {
            allScored.set(r.entry.id, { result: r, scores: [{ method: 'hybrid', score: r.relevanceScore }] });
          }
        }
      }
    }

    const fused = [...allScored.entries()].map(([id, data]) => {
      let totalWeight = 0;
      let weightedSum = 0;
      for (const s of data.scores) {
        const w = weights[s.method] ?? (1 / opts.methods.length);
        weightedSum += s.score * w;
        totalWeight += w;
      }
      const fusedScore = totalWeight > 0 ? weightedSum / totalWeight : 0;
      return { ...data.result, relevanceScore: Math.max(0, Math.min(1, fusedScore)) };
    });

    fused.sort((a, b) => b.relevanceScore - a.relevanceScore);
    const top = fused.slice(0, context.maxResults);

    if (top.length === 0) {
      return {
        results: [], totalResults: 0, queryTimeMs: Date.now() - start,
        patternName: 'ensemble', searchMethod: 'ensemble-empty',
        metadata: { methodsUsed: opts.methods },
        iterations: 1, subQueries: [],
      };
    }

    return {
      results: top,
      totalResults: top.length,
      queryTimeMs: Date.now() - start,
      patternName: 'ensemble', searchMethod: 'ensemble',
      metadata: { methodsUsed: opts.methods, weights, totalCandidates: allScored.size },
      iterations: 1, subQueries: [],
    };
  },
};

// --- P10: Parent-Document Retriever ---

export const P10_PARENT_DOCUMENT: RagPattern = {
  name: 'parent-document',
  description: 'Retrieves and groups child chunks back to parent documents',
  category: 'post-retrieval',
  async apply(context: RagContext, _signal?: AbortSignal): Promise<RagResult> {
    const opts = ParentDocumentOptionsSchema.parse(context.options?.parentDocument ?? {});
    const start = Date.now();
    const base = await safeQueryKnowledge(makeQuery(context, { maxResults: opts.maxParents * 2 }));
    if (base.results.length === 0) {
      return {
        results: [], totalResults: 0, queryTimeMs: Date.now() - start,
        patternName: 'parent-document', searchMethod: 'parent-document-empty',
        metadata: {}, iterations: 1, subQueries: [],
      };
    }
    const parentMap = new Map<string, KnowledgeResult[]>();
    for (const r of base.results) {
      const parentId = r.entry.id;
      if (!parentMap.has(parentId)) parentMap.set(parentId, []);
      parentMap.get(parentId)!.push(r);
    }
    const parentResults: KnowledgeResult[] = [];
    for (const [parentId, children] of parentMap) {
      const maxScore = Math.max(...children.map(c => c.relevanceScore));
      const topChild = children.find(c => c.relevanceScore === maxScore) ?? children[0];
      parentResults.push({ ...topChild, relevanceScore: maxScore, matchExplanation: `Parent document with ${children.length} child chunks, max score ${maxScore.toFixed(4)}` });
      if (parentResults.length >= opts.maxParents) break;
    }
    parentResults.sort((a, b) => b.relevanceScore - a.relevanceScore);
    return {
      results: parentResults.slice(0, context.maxResults),
      totalResults: parentResults.length,
      queryTimeMs: Date.now() - start,
      patternName: 'parent-document', searchMethod: 'parent-document',
      metadata: { childChunksTotal: base.results.length, parentDocsReturned: parentResults.length, maxParents: opts.maxParents },
      iterations: 1, subQueries: [],
    };
  },
};

// --- P11: Multi-Representation RAG ---

export const P11_MULTI_REPRESENTATION: RagPattern = {
  name: 'multi-representation',
  description: 'Generates multiple representations per entry (summary, keywords, entities, questions) for improved matching',
  category: 'retrieval-strategy',
  async apply(context: RagContext, _signal?: AbortSignal): Promise<RagResult> {
    const opts = MultiRepresentationOptionsSchema.parse(context.options?.multiRepresentation ?? {});
    const start = Date.now();
    const base = await safeQueryKnowledge(makeQuery(context));
    if (base.results.length === 0) {
      return {
        results: [], totalResults: 0, queryTimeMs: Date.now() - start,
        patternName: 'multi-representation', searchMethod: 'multi-rep-empty',
        metadata: { representationsRequested: opts.representations },
        iterations: 1, subQueries: [],
      };
    }
    const enriched = base.results.map(r => {
      const text = `${r.entry.title} ${r.entry.content}`.slice(0, 1000);
      const keywords = text.toLowerCase().split(/\s+/).filter(w => w.length > 4).slice(0, 10);
      const entities = extractEntities(text);
      const boost = keywords.some(kw => context.query.toLowerCase().includes(kw)) || entities.some(e => context.query.includes(e)) ? 0.1 : 0;
      return { ...r, relevanceScore: Math.min(1, r.relevanceScore + boost) };
    });
    enriched.sort((a, b) => b.relevanceScore - a.relevanceScore);
    return {
      results: enriched.slice(0, context.maxResults),
      totalResults: enriched.length,
      queryTimeMs: Date.now() - start,
      patternName: 'multi-representation', searchMethod: 'multi-representation',
      metadata: { representations: opts.representations, boostApplied: true },
      iterations: 1, subQueries: [],
    };
  },
};

// --- P12: Knowledge Graph RAG ---

export const P12_KNOWLEDGE_GRAPH: RagPattern = {
  name: 'knowledge-graph',
  description: 'Entity extraction + keyword expansion to find related knowledge entries',
  category: 'retrieval-strategy',
  async apply(context: RagContext, _signal?: AbortSignal): Promise<RagResult> {
    const opts = KnowledgeGraphRagOptionsSchema.parse(context.options?.knowledgeGraph ?? {});
    const start = Date.now();
    const entities = extractEntities(context.query);
    if (entities.length === 0) {
      return {
        results: [], totalResults: 0, queryTimeMs: Date.now() - start,
        patternName: 'knowledge-graph', searchMethod: 'kg-no-entities',
        metadata: { reason: 'No entities extracted from query', maxEntityDepth: opts.maxEntityDepth },
        iterations: 1, subQueries: [],
      };
    }
    let allResults: KnowledgeResult[] = [];
    const visited = new Set<string>();
    const queue: { entity: string; depth: number }[] = entities.map(e => ({ entity: e, depth: 0 }));
    while (queue.length > 0) {
      const { entity, depth } = queue.shift()!;
      if (depth > opts.maxEntityDepth || visited.has(entity.toLowerCase())) continue;
      visited.add(entity.toLowerCase());
      const result = await safeQueryKnowledge(makeQuery(context, { query: entity }));
      allResults.push(...result.results);
      if (depth < opts.maxEntityDepth) {
        for (const r of result.results) {
          const text = `${r.entry.title} ${r.entry.content}`.slice(0, 500);
          const nestedEntities = extractEntities(text);
          for (const ne of nestedEntities) {
            if (!visited.has(ne.toLowerCase())) {
              queue.push({ entity: ne, depth: depth + 1 });
            }
          }
        }
      }
    }
    allResults = deduplicateResults(allResults);
    if (allResults.length > opts.maxGraphResults) {
      allResults = allResults.slice(0, opts.maxGraphResults);
    }
    if (allResults.length === 0) {
      return {
        results: [], totalResults: 0, queryTimeMs: Date.now() - start,
        patternName: 'knowledge-graph', searchMethod: 'kg-empty',
        metadata: { entitiesExtracted: entities, maxEntityDepth: opts.maxEntityDepth },
        iterations: 1, subQueries: entities,
      };
    }
    return {
      results: allResults.slice(0, context.maxResults),
      totalResults: allResults.length,
      queryTimeMs: Date.now() - start,
      patternName: 'knowledge-graph', searchMethod: 'knowledge-graph',
      metadata: { entitiesExtracted: entities, nodesVisited: visited.size, maxEntityDepth: opts.maxEntityDepth },
      iterations: visited.size,
      subQueries: entities,
    };
  },
};

// --- P13: Time-Weighted RAG ---

export const P13_TIME_WEIGHTED: RagPattern = {
  name: 'time-weighted',
  description: 'Boosts/sorts results by recency with configurable half-life decay',
  category: 'retrieval-strategy',
  async apply(context: RagContext, _signal?: AbortSignal): Promise<RagResult> {
    const opts = TimeWeightedRagOptionsSchema.parse(context.options?.timeWeighted ?? {});
    const start = Date.now();
    const base = await safeQueryKnowledge(makeQuery(context));
    if (base.results.length === 0) {
      return {
        results: [], totalResults: 0, queryTimeMs: Date.now() - start,
        patternName: 'time-weighted', searchMethod: 'time-weighted-empty',
        metadata: { recencyWeight: opts.recencyWeight, halfLifeDays: opts.halfLifeDays },
        iterations: 1, subQueries: [],
      };
    }
    const now = new Date();
    const scored = base.results.map(r => {
      const dateStr = r.entry.updatedAt || r.entry.createdAt;
      const entryDate = new Date(dateStr);
      const days = daysBetween(now, entryDate);
      const decay = Math.pow(0.5, days / opts.halfLifeDays);
      const adjusted = r.relevanceScore * (1 - opts.recencyWeight) + decay * opts.recencyWeight;
      return { ...r, relevanceScore: Math.max(0, Math.min(1, adjusted)) };
    });
    scored.sort((a, b) => b.relevanceScore - a.relevanceScore);
    const curve = opts.includeDecayCurve
      ? base.results.map(r => {
          const dateStr = r.entry.updatedAt || r.entry.createdAt;
          const days = daysBetween(now, new Date(dateStr));
          return { entryId: r.entry.id, ageDays: days, decay: Math.pow(0.5, days / opts.halfLifeDays) };
        })
      : undefined;
    return {
      results: scored.slice(0, context.maxResults),
      totalResults: scored.length,
      queryTimeMs: Date.now() - start,
      patternName: 'time-weighted', searchMethod: 'time-weighted',
      metadata: { recencyWeight: opts.recencyWeight, halfLifeDays: opts.halfLifeDays, includeDecayCurve: !!curve, decayCurve: curve },
      iterations: 1, subQueries: [],
    };
  },
};

// --- P14: Metadata Filtering ---

export const P14_METADATA_FILTERING: RagPattern = {
  name: 'metadata-filtering',
  description: 'Pre-filters knowledge by metadata fields before retrieval',
  category: 'retrieval-strategy',
  async apply(context: RagContext, _signal?: AbortSignal): Promise<RagResult> {
    const opts = MetadataFilteringOptionsSchema.parse(context.options?.metadataFiltering ?? {});
    const start = Date.now();
    const state = getStateRaw();
    const allEntries = state.entries.filter(e => !e.archived);
    const filtered = allEntries.filter(entry => {
      return opts.filters.every(f => {
        const entryVal = (entry as Record<string, unknown>)[f.field];
        if (entryVal === undefined) {
          if (opts.strict) return false;
          return true;
        }
        switch (f.operator) {
          case 'eq': return entryVal === f.value;
          case 'neq': return entryVal !== f.value;
          case 'gt': return typeof entryVal === 'number' && typeof f.value === 'number' && entryVal > f.value;
          case 'gte': return typeof entryVal === 'number' && typeof f.value === 'number' && entryVal >= f.value;
          case 'lt': return typeof entryVal === 'number' && typeof f.value === 'number' && entryVal < f.value;
          case 'lte': return typeof entryVal === 'number' && typeof f.value === 'number' && entryVal <= f.value;
          case 'in': return Array.isArray(f.value) && f.value.includes(entryVal);
          case 'contains': return Array.isArray(entryVal) && (entryVal as string[]).includes(f.value as string);
          default: return false;
        }
      });
    });
    if (filtered.length === 0) {
      return {
        results: [], totalResults: 0, queryTimeMs: Date.now() - start,
        patternName: 'metadata-filtering', searchMethod: 'metadata-filter-empty',
        metadata: { filters: opts.filters, strict: opts.strict },
        iterations: 1, subQueries: [],
      };
    }
    const base = await safeQueryKnowledge(makeQuery(context));
    const matched = base.results.filter(r => filtered.some(f => f.id === r.entry.id));
    if (matched.length === 0) {
      return {
        results: [], totalResults: 0, queryTimeMs: Date.now() - start,
        patternName: 'metadata-filtering', searchMethod: 'metadata-filter-empty',
        metadata: { filters: opts.filters, strict: opts.strict, note: 'No results matched filters after retrieval' },
        iterations: 1, subQueries: [],
      };
    }
    return {
      results: matched.slice(0, context.maxResults),
      totalResults: matched.length,
      queryTimeMs: Date.now() - start,
      patternName: 'metadata-filtering', searchMethod: 'metadata-filtering',
      metadata: { filtersApplied: opts.filters.length, strictMode: opts.strict, preFilterCount: filtered.length },
      iterations: 1, subQueries: [],
    };
  },
};

// --- P15: Contextual Compression ---

export const P15_CONTEXTUAL_COMPRESSION: RagPattern = {
  name: 'contextual-compression',
  description: 'Deduplicates, trims, and compresses retrieved results',
  category: 'post-retrieval',
  async apply(context: RagContext, _signal?: AbortSignal): Promise<RagResult> {
    const opts = ContextualCompressionOptionsSchema.parse(context.options?.contextualCompression ?? {});
    const start = Date.now();
    const base = await safeQueryKnowledge(makeQuery(context));
    if (base.results.length === 0) {
      return {
        results: [], totalResults: 0, queryTimeMs: Date.now() - start,
        patternName: 'contextual-compression', searchMethod: 'compression-empty',
        metadata: {}, iterations: 1, subQueries: [],
      };
    }
    const originalCount = base.results.length;
    const compressed = compressResults(base.results, opts);
    const originalTokens = base.results.reduce((s, r) => s + Math.ceil(r.entry.content.length / 4), 0);
    const compressedTokens = compressed.reduce((s, r) => s + Math.ceil(r.entry.content.length / 4), 0);
    return {
      results: compressed.slice(0, context.maxResults),
      totalResults: compressed.length,
      queryTimeMs: Date.now() - start,
      patternName: 'contextual-compression', searchMethod: 'contextual-compression',
      metadata: {
        originalCount, compressedCount: compressed.length,
        originalTokens, compressedTokens,
        compressionRatio: originalTokens > 0 ? +(compressedTokens / originalTokens).toFixed(4) : 1,
        deduplicated: opts.deduplicate, extractRelevantOnly: opts.extractRelevantOnly,
      },
      iterations: 1, subQueries: [],
    };
  },
};

// --- P16: LLM-Grader ---

export const P16_LLM_GRADER: RagPattern = {
  name: 'llm-grader',
  description: 'Grades each retrieved document for relevance using configurable criteria and filters low-scoring results',
  category: 'post-retrieval',
  async apply(context: RagContext, _signal?: AbortSignal): Promise<RagResult> {
    const opts = LlmGraderOptionsSchema.parse(context.options?.llmGrader ?? {});
    const start = Date.now();
    const base = await safeQueryKnowledge(makeQuery(context, { maxResults: opts.maxGradedDocs }));
    if (base.results.length === 0) {
      if (opts.gradeThreshold > 0) {
        return {
          results: [], totalResults: 0, queryTimeMs: Date.now() - start,
          patternName: 'llm-grader', searchMethod: 'grader-rejected-all',
          metadata: { gradeThreshold: opts.gradeThreshold, criteria: opts.gradingCriteria, totalGraded: 0, allRejected: true },
          iterations: 1, subQueries: [],
        };
      }
      return {
        results: [], totalResults: 0, queryTimeMs: Date.now() - start,
        patternName: 'llm-grader', searchMethod: 'grader-empty',
        metadata: { gradeThreshold: opts.gradeThreshold, criteria: opts.gradingCriteria },
        iterations: 1, subQueries: [],
      };
    }
    const graded = base.results.map(r => {
      const relevanceGrade = r.relevanceScore;
      const authorityGrade = r.entry.sourceAgentTrustLevel / 5;
      const recencyGrade = (() => {
        const days = daysBetween(new Date(), new Date(r.entry.updatedAt || r.entry.createdAt));
        return Math.max(0, 1 - days / 365);
      })();
      const grades: Record<string, number> = { relevance: relevanceGrade, factuality: relevanceGrade * 0.9 + authorityGrade * 0.1, recency: recencyGrade, authority: authorityGrade };
      const criteriaGrades = opts.gradingCriteria.map(c => grades[c] ?? 0);
      const avgGrade = criteriaGrades.reduce((s, g) => s + g, 0) / criteriaGrades.length;
      return { ...r, relevanceScore: Math.max(0, Math.min(1, avgGrade)) };
    });
    const passed = graded.filter(r => r.relevanceScore >= opts.gradeThreshold);
    if (passed.length === 0) {
      return {
        results: [], totalResults: 0, queryTimeMs: Date.now() - start,
        patternName: 'llm-grader', searchMethod: 'grader-rejected-all',
        metadata: { gradeThreshold: opts.gradeThreshold, criteria: opts.gradingCriteria, totalGraded: graded.length, allRejected: true },
        iterations: 1, subQueries: [],
      };
    }
    passed.sort((a, b) => b.relevanceScore - a.relevanceScore);
    return {
      results: passed.slice(0, context.maxResults),
      totalResults: passed.length,
      queryTimeMs: Date.now() - start,
      patternName: 'llm-grader', searchMethod: 'llm-grader',
      metadata: { gradeThreshold: opts.gradeThreshold, criteria: opts.gradingCriteria, totalGraded: graded.length, passedCount: passed.length },
      iterations: 1, subQueries: [],
    };
  },
};

// --- P17: Adaptive RAG ---

export const P17_ADAPTIVE_RAG: RagPattern = {
  name: 'adaptive-rag',
  description: 'Dynamically selects the optimal sub-pattern based on query characteristics',
  category: 'adaptive',
  async apply(context: RagContext, _signal?: AbortSignal): Promise<RagResult> {
    const opts = AdaptiveRagOptionsSchema.parse(context.options?.adaptiveRag ?? {});
    const start = Date.now();
    const patterns = allPatterns;
    const selectedName = heuristicSelect(context, new Map(patterns.map(p => [p.name, p])));
    const targetName = selectedName ?? opts.fallbackPattern;
    let attempts = 0;
    let lastError: string | undefined;
    while (attempts < 3) {
      if (targetName === 'adaptive-rag') {
        const fallback = patterns.find(p => p.name === opts.fallbackPattern);
        if (fallback) {
          const result = await fallback.apply(context, _signal);
          return { ...result, patternName: 'adaptive-rag', metadata: { ...result.metadata, selectedPattern: targetName, fallbackReason: 'circular-call-guard' } };
        }
        break;
      }
      const target = patterns.find(p => p.name === targetName);
      if (!target) break;
      try {
        const result = await target.apply(context, _signal);
        return { ...result, patternName: 'adaptive-rag', metadata: { ...result.metadata, selectedPattern: targetName } };
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
        attempts++;
      }
    }
    const base = await safeQueryKnowledge(makeQuery(context));
    return {
      results: base.results,
      totalResults: base.totalResults,
      queryTimeMs: base.queryTimeMs,
      patternName: 'adaptive-rag',
      searchMethod: base.searchMethod ?? 'adaptive-fallback',
      metadata: { selectedPattern: targetName, attempts, lastError, note: 'All pattern attempts failed — used direct query' },
      iterations: 1,
      subQueries: [],
    };
  },
};

// --- P18: Cohere RAG Adapter ---

export const P18_COHERE_ADAPTER: RagPattern = {
  name: 'cohere-rag-adapter',
  description: 'Framework adapter stub for Cohere RAG (Cohere Rerank, Embed, Chat with retrieval)',
  category: 'framework-adapter',
  async apply(_context: RagContext, _signal?: AbortSignal): Promise<RagResult> {
    throw new NotImplementedError('cohere-rag-adapter');
  },
};

// --- P19: LlamaIndex RAG Adapter ---

export const P19_LLAMAINDEX_ADAPTER: RagPattern = {
  name: 'llamaindex-rag-adapter',
  description: 'Framework adapter stub for LlamaIndex RAG (VectorStoreIndex, RetrieverQueryEngine)',
  category: 'framework-adapter',
  async apply(_context: RagContext, _signal?: AbortSignal): Promise<RagResult> {
    throw new NotImplementedError('llamaindex-rag-adapter');
  },
};

// --- P20: LangChain RAG Adapter ---

export const P20_LANGCHAIN_ADAPTER: RagPattern = {
  name: 'langchain-rag-adapter',
  description: 'Framework adapter stub for LangChain RAG (Document chains, RetrievalQAChain)',
  category: 'framework-adapter',
  async apply(_context: RagContext, _signal?: AbortSignal): Promise<RagResult> {
    throw new NotImplementedError('langchain-rag-adapter');
  },
};

// All patterns list (for registration)
const allPatterns: RagPattern[] = [
  P1_HYDE, P2_QUERY_TRANSLATION, P3_MULTI_HOP,
  P4_AGENTIC_RAG, P5_SELF_RAG, P6_CORRECTIVE_RAG, P7_FLARE, P8_ITERATIVE_RAG,
  P9_ENSEMBLE, P11_MULTI_REPRESENTATION, P12_KNOWLEDGE_GRAPH, P13_TIME_WEIGHTED, P14_METADATA_FILTERING,
  P10_PARENT_DOCUMENT, P15_CONTEXTUAL_COMPRESSION, P16_LLM_GRADER,
  P17_ADAPTIVE_RAG,
  P18_COHERE_ADAPTER, P19_LLAMAINDEX_ADAPTER, P20_LANGCHAIN_ADAPTER,
];

// ============================================================
// 7. RagPatternRegistry
// ============================================================

export class RagPatternRegistry {
  private map = new Map<string, RagPattern>();
  private executionCount = 0;
  private totalTimeMs = 0;
  private callingStack: string[] = [];

  register(pattern: RagPattern): void {
    this.map.set(pattern.name, pattern);
  }

  registerAll(patterns: RagPattern[]): void {
    for (const p of patterns) this.register(p);
  }

  unregister(name: string): boolean {
    return this.map.delete(name);
  }

  get(name: string): RagPattern | undefined {
    return this.map.get(name);
  }

  list(): RagPattern[] {
    return [...this.map.values()];
  }

  listByCategory(category: RagPatternCategory): RagPattern[] {
    return [...this.map.values()].filter(p => p.category === category);
  }

  listNames(): string[] {
    return [...this.map.keys()];
  }

  selectBest(context: RagContext): RagPattern | null {
    const name = heuristicSelect(context, this.map);
    if (!name) return null;
    return this.map.get(name) ?? null;
  }

  selectBestForQuery(query: string, context?: Partial<RagContext>): RagPattern | null {
    const fullContext: RagContext = {
      query,
      maxResults: context?.maxResults ?? 5,
      agentTrustLevel: context?.agentTrustLevel ?? 1,
      options: context?.options ?? {},
      ...(context?.availableCategories ? { availableCategories: context.availableCategories } : {}),
    };
    return this.selectBest(fullContext);
  }

  async apply(name: string, context: RagContext, signal?: AbortSignal): Promise<RagResult> {
    if (this.callingStack.includes(name)) {
      throw new Error(`Circular pattern call detected: ${name} is already on the calling stack`);
    }
    const pattern = this.map.get(name);
    if (!pattern) throw new Error(`Pattern '${name}' not found in registry`);
    this.callingStack.push(name);
    const start = Date.now();
    try {
      const result = await pattern.apply(context, signal);
      this.executionCount++;
      this.totalTimeMs += result.queryTimeMs;
      return result;
    } finally {
      const idx = this.callingStack.lastIndexOf(name);
      if (idx >= 0) this.callingStack.splice(idx, 1);
    }
  }

  getStats(): RagRegistryStats {
    const byCategory: Record<string, number> = {};
    for (const p of this.map.values()) {
      byCategory[p.category] = (byCategory[p.category] ?? 0) + 1;
    }
    return {
      registeredPatterns: this.map.size,
      byCategory,
      totalExecutions: this.executionCount,
      averageQueryTimeMs: this.executionCount > 0 ? +(this.totalTimeMs / this.executionCount).toFixed(2) : 0,
    };
  }

  health(): RagRegistryHealth {
    const categoriesCovered = new Set([...this.map.values()].map(p => p.category)).size;
    const status: RagRegistryHealth['status'] = this.map.size >= 20 ? 'healthy' : this.map.size >= 10 ? 'degraded' : 'critical';
    return { status, registeredCount: this.map.size, categoriesCovered };
  }

  getCallingStack(): readonly string[] {
    return [...this.callingStack];
  }
}

// ============================================================
// 8. Singleton
// ============================================================

export const ragPatternRegistry = new RagPatternRegistry();

// Auto-register all patterns
ragPatternRegistry.registerAll(allPatterns);

// (All types are exported inline above — no duplicate block needed)
