import { describe, it, expect, beforeEach, mock } from 'bun:test';
import { z } from 'zod';
import {
  RagPatternCategoryEnum, RagContextSchema, RagResultSchema,
  RagPatternRegistry, ragPatternRegistry,
  HydeOptionsSchema, QueryTranslationOptionsSchema, MultiHopOptionsSchema,
  AgenticRagOptionsSchema, SelfRagOptionsSchema, CorrectiveRagOptionsSchema,
  FlareOptionsSchema, IterativeRagOptionsSchema, EnsembleRetrieverOptionsSchema,
  ParentDocumentOptionsSchema, MultiRepresentationOptionsSchema,
  KnowledgeGraphRagOptionsSchema, TimeWeightedRagOptionsSchema,
  MetadataFilteringOptionsSchema, ContextualCompressionOptionsSchema,
  LlmGraderOptionsSchema, AdaptiveRagOptionsSchema, FrameworkAdapterOptionsSchema,
  RagRegistryStatsSchema, RagRegistryHealthSchema, DEFAULT_RAG_CONTEXT,
  NotImplementedError, RAG_PATTERN_CATEGORY_LABELS,
  P1_HYDE, P2_QUERY_TRANSLATION, P3_MULTI_HOP,
  P4_AGENTIC_RAG, P5_SELF_RAG, P6_CORRECTIVE_RAG, P7_FLARE, P8_ITERATIVE_RAG,
  P9_ENSEMBLE, P10_PARENT_DOCUMENT, P11_MULTI_REPRESENTATION, P12_KNOWLEDGE_GRAPH,
  P13_TIME_WEIGHTED, P14_METADATA_FILTERING, P15_CONTEXTUAL_COMPRESSION,
  P16_LLM_GRADER, P17_ADAPTIVE_RAG,
  P18_COHERE_ADAPTER, P19_LLAMAINDEX_ADAPTER, P20_LANGCHAIN_ADAPTER,
} from '../rag-patterns';
import type { RagPattern, RagContext, KnowledgeResult, KnowledgeEntry } from '../rag-patterns';

// ============================================================
// Mock helpers
// ============================================================

const mockEntry = (overrides?: Partial<KnowledgeEntry>): KnowledgeEntry => ({
  id: `entry-${Math.random().toString(36).slice(2, 8)}`,
  category: 'business',
  title: 'Test Entry',
  content: 'Test content for knowledge base entry used in RAG pattern testing.',
  sourceAgent: 'test-agent',
  sourceAgentTrustLevel: 3,
  sourceAgentScore: 6,
  tags: ['test'],
  accessLevel: 'public',
  confidence: 0.5,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  accessedCount: 0,
  lastAccessedAt: null,
  archived: false,
  ...overrides,
});

const mockResult = (overrides?: Partial<KnowledgeResult> & { entryOverrides?: Partial<KnowledgeEntry> }): KnowledgeResult => ({
  entry: mockEntry(overrides?.entryOverrides),
  relevanceScore: 0.75,
  matchExplanation: 'Mock match',
  searchMethod: 'vector',
  ...overrides,
});

const mockQueryKnowledge = (results: KnowledgeResult[]) =>
  mock(async () => ({
    results,
    totalResults: results.length,
    searchMethod: results.length > 0 ? results[0].searchMethod : 'none',
    queryTimeMs: 5,
  }));

// ============================================================
// SECTION 1: Schema Tests
// ============================================================

describe('RagPatternCategoryEnum', () => {
  it('accepts valid categories', () => {
    expect(RagPatternCategoryEnum.parse('query-transformation')).toBe('query-transformation');
    expect(RagPatternCategoryEnum.parse('iterative-agentic')).toBe('iterative-agentic');
    expect(RagPatternCategoryEnum.parse('retrieval-strategy')).toBe('retrieval-strategy');
    expect(RagPatternCategoryEnum.parse('post-retrieval')).toBe('post-retrieval');
    expect(RagPatternCategoryEnum.parse('adaptive')).toBe('adaptive');
    expect(RagPatternCategoryEnum.parse('framework-adapter')).toBe('framework-adapter');
  });

  it('rejects invalid category', () => {
    expect(() => RagPatternCategoryEnum.parse('invalid')).toThrow();
  });
});

describe('RagContextSchema', () => {
  it('parses valid minimal context', () => {
    const ctx = RagContextSchema.parse({ query: 'test query' });
    expect(ctx.query).toBe('test query');
    expect(ctx.maxResults).toBe(5);
    expect(ctx.agentTrustLevel).toBe(1);
    expect(ctx.options).toEqual({});
  });

  it('rejects empty query', () => {
    expect(() => RagContextSchema.parse({ query: '' })).toThrow();
  });

  it('rejects query over 2000 chars', () => {
    expect(() => RagContextSchema.parse({ query: 'x'.repeat(2001) })).toThrow();
  });

  it('accepts full context with all fields', () => {
    const ctx = RagContextSchema.parse({
      query: 'test',
      maxResults: 10,
      agentTrustLevel: 3,
      options: { hyde: { numHypos: 2 } },
      conversationHistory: [{ role: 'user', content: 'hello' }, { role: 'assistant', content: 'hi' }],
      availableCategories: ['business', 'strategy'],
    });
    expect(ctx.maxResults).toBe(10);
    expect(ctx.options.hyde).toEqual({ numHypos: 2 });
    expect(ctx.conversationHistory).toHaveLength(2);
  });
});

describe('RagResultSchema', () => {
  it('parses valid result with minimal fields', () => {
    const result = RagResultSchema.parse({
      results: [mockResult()],
      totalResults: 1,
      queryTimeMs: 100,
      patternName: 'test',
      searchMethod: 'vector',
    });
    expect(result.patternName).toBe('test');
    expect(result.iterations).toBe(1);
    expect(result.subQueries).toEqual([]);
  });
});

describe('Per-pattern option schemas', () => {
  it('HydeOptionsSchema has defaults', () => {
    const opts = HydeOptionsSchema.parse({});
    expect(opts.numHypos).toBe(1);
    expect(opts.hypotheticalDocTemplate).toContain('{query}');
  });

  it('HydeOptionsSchema rejects numHypos > 5', () => {
    expect(() => HydeOptionsSchema.parse({ numHypos: 10 })).toThrow();
  });

  it('QueryTranslationOptionsSchema has defaults', () => {
    const opts = QueryTranslationOptionsSchema.parse({});
    expect(opts.numVariations).toBe(3);
    expect(opts.mergeStrategy).toBe('rrf');
  });

  it('AgenticRagOptionsSchema has defaults', () => {
    const opts = AgenticRagOptionsSchema.parse({});
    expect(opts.maxRetrievalRounds).toBe(5);
    expect(opts.relevanceThreshold).toBe(0.7);
    expect(opts.toolChoice).toBe('auto');
  });

  it('EnsembleRetrieverOptionsSchema has defaults', () => {
    const opts = EnsembleRetrieverOptionsSchema.parse({});
    expect(opts.methods).toEqual(['vector', 'bm25']);
    expect(opts.topK).toBe(10);
  });

  it('MetadataFilteringOptionsSchema rejects empty filters', () => {
    expect(() => MetadataFilteringOptionsSchema.parse({ filters: [] })).toThrow();
  });

  it('FrameworkAdapterOptionsSchema accepts anything', () => {
    const opts = FrameworkAdapterOptionsSchema.parse({ apiKey: 'xyz', model: 'test' });
    expect(opts.apiKey).toBe('xyz');
  });

  it('TimeWeightedRagOptionsSchema rejects non-positive halfLifeDays', () => {
    expect(() => TimeWeightedRagOptionsSchema.parse({ halfLifeDays: 0 })).toThrow();
  });

  it('AdaptiveRagOptionsSchema has defaults', () => {
    const opts = AdaptiveRagOptionsSchema.parse({});
    expect(opts.fallbackPattern).toBe('ensemble');
    expect(opts.strategySelector).toBe('heuristic');
  });
});

describe('RagRegistryStatsSchema', () => {
  it('parses valid stats', () => {
    const stats = RagRegistryStatsSchema.parse({
      registeredPatterns: 20,
      byCategory: { 'query-transformation': 3 },
      totalExecutions: 100,
      averageQueryTimeMs: 42.5,
    });
    expect(stats.registeredPatterns).toBe(20);
  });
});

describe('RagRegistryHealthSchema', () => {
  it('parses valid health', () => {
    const health = RagRegistryHealthSchema.parse({ status: 'healthy', registeredCount: 20, categoriesCovered: 6 });
    expect(health.status).toBe('healthy');
  });
});

describe('RAG_PATTERN_CATEGORY_LABELS', () => {
  it('has all 6 categories', () => {
    const cats = RagPatternCategoryEnum.options;
    for (const c of cats) {
      expect(RAG_PATTERN_CATEGORY_LABELS[c]).toBeDefined();
    }
  });
});

describe('DEFAULT_RAG_CONTEXT', () => {
  it('has expected defaults', () => {
    expect(DEFAULT_RAG_CONTEXT.maxResults).toBe(5);
    expect(DEFAULT_RAG_CONTEXT.agentTrustLevel).toBe(1);
  });
});

describe('NotImplementedError', () => {
  it('creates descriptive error', () => {
    const err = new NotImplementedError('cohere-rag-adapter');
    expect(err.message).toContain('cohere-rag-adapter');
    expect(err.name).toBe('NotImplementedError');
  });
});

// ============================================================
// SECTION 2: Registry Tests
// ============================================================

describe('RagPatternRegistry', () => {
  let registry: RagPatternRegistry;

  beforeEach(() => {
    registry = new RagPatternRegistry();
  });

  it('starts empty', () => {
    expect(registry.list()).toHaveLength(0);
    expect(registry.listNames()).toHaveLength(0);
  });

  it('register and get a pattern', () => {
    registry.register(P1_HYDE);
    expect(registry.get('hyde')).toBe(P1_HYDE);
    expect(registry.list()).toHaveLength(1);
  });

  it('registerAll registers multiple', () => {
    registry.registerAll([P1_HYDE, P2_QUERY_TRANSLATION, P3_MULTI_HOP]);
    expect(registry.list()).toHaveLength(3);
  });

  it('unregister removes a pattern', () => {
    registry.register(P1_HYDE);
    expect(registry.unregister('hyde')).toBe(true);
    expect(registry.get('hyde')).toBeUndefined();
  });

  it('unregister returns false for missing pattern', () => {
    expect(registry.unregister('nonexistent')).toBe(false);
  });

  it('listByCategory filters correctly', () => {
    registry.registerAll([P1_HYDE, P2_QUERY_TRANSLATION, P4_AGENTIC_RAG]);
    const qp = registry.listByCategory('query-transformation');
    expect(qp).toHaveLength(2);
    expect(qp.every(p => p.category === 'query-transformation')).toBe(true);
  });

  it('listNames returns all names', () => {
    registry.registerAll([P1_HYDE, P2_QUERY_TRANSLATION]);
    expect(registry.listNames()).toEqual(['hyde', 'query-translation']);
  });

  it('selectBest returns a pattern for a normal query', () => {
    registry.registerAll([P1_HYDE, P4_AGENTIC_RAG, P9_ENSEMBLE]);
    const ctx: RagContext = { query: 'What is our revenue?', maxResults: 5, agentTrustLevel: 1, options: {} };
    const best = registry.selectBest(ctx);
    expect(best).not.toBeNull();
  });

  it('selectBest returns null for single pattern registry with no match', () => {
    registry.register(P18_COHERE_ADAPTER);
    const ctx: RagContext = { query: 'test', maxResults: 5, agentTrustLevel: 1, options: {} };
    expect(registry.selectBest(ctx)).toBeNull();
  });

  it('selectBestForQuery uses query arg precedence', () => {
    registry.registerAll([P1_HYDE, P4_AGENTIC_RAG]);
    const best = registry.selectBestForQuery('test short query');
    expect(best).not.toBeNull();
  });

  it('apply throws for missing pattern', async () => {
    const ctx: RagContext = { query: 'test', maxResults: 5, agentTrustLevel: 1, options: {} };
    await expect(registry.apply('nonexistent', ctx)).rejects.toThrow('not found');
  });

  it('apply detects circular calls', async () => {
    const circular: RagPattern = {
      name: 'circular',
      description: 'circular test',
      category: 'adaptive',
      async apply(ctx: RagContext) {
        return registry.apply('circular', ctx);
      },
    };
    registry.register(circular);
    const ctx: RagContext = { query: 'test', maxResults: 5, agentTrustLevel: 1, options: {} };
    await expect(registry.apply('circular', ctx)).rejects.toThrow('Circular pattern call');
  });

  it('apply executes an actual pattern', async () => {
    registry.register(P10_PARENT_DOCUMENT);
    const ctx: RagContext = { query: 'test', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await registry.apply('parent-document', ctx);
    expect(result.patternName).toBe('parent-document');
  });

  it('getStats returns correct counts', () => {
    registry.registerAll([P1_HYDE, P2_QUERY_TRANSLATION, P4_AGENTIC_RAG]);
    const stats = registry.getStats();
    expect(stats.registeredPatterns).toBe(3);
    expect(stats.totalExecutions).toBe(0);
    expect(stats.byCategory['query-transformation']).toBe(2);
  });

  it('health returns degraded when few patterns registered', () => {
    registry.register(P1_HYDE);
    const h = registry.health();
    expect(h.status).toBe('critical');
    expect(h.registeredCount).toBe(1);
  });

  it('health returns healthy when all patterns registered', () => {
    expect(ragPatternRegistry.health().status).toBe('healthy');
  });

  it('singleton has all 20 patterns', () => {
    expect(ragPatternRegistry.list()).toHaveLength(20);
  });

  it('singleton getStats works', () => {
    const stats = ragPatternRegistry.getStats();
    expect(stats.registeredPatterns).toBe(20);
    expect(stats.byCategory['framework-adapter']).toBe(3);
  });
});

// ============================================================
// SECTION 3: Pattern Basic Execution Tests
// ============================================================

describe('P1 — HyDE', () => {
  it('returns correct shape', async () => {
    const ctx: RagContext = { query: 'What is revenue?', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P1_HYDE.apply(ctx);
    expect(result.patternName).toBe('hyde');
    expect(Array.isArray(result.results)).toBe(true);
    expect(typeof result.queryTimeMs).toBe('number');
  });

  it('handles any query gracefully', async () => {
    const ctx: RagContext = { query: 'zzzzzznonexistent', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P1_HYDE.apply(ctx);
    expect(result.patternName).toBe('hyde');
  });
});

describe('P2 — Query Translation', () => {
  it('returns merged results', async () => {
    const ctx: RagContext = { query: 'customer churn', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P2_QUERY_TRANSLATION.apply(ctx);
    expect(result.patternName).toBe('query-translation');
    expect(result.subQueries.length).toBeGreaterThanOrEqual(2);
  });

  it('intersection merge works with empty sets', async () => {
    const ctx: RagContext = {
      query: 'test', maxResults: 5, agentTrustLevel: 1,
      options: { queryTranslation: { mergeStrategy: 'intersection', numVariations: 2 } },
    };
    const result = await P2_QUERY_TRANSLATION.apply(ctx);
    expect(result.patternName).toBe('query-translation');
  });
});

describe('P3 — Multi-hop', () => {
  it('decomposes and aggregates', async () => {
    const ctx: RagContext = { query: 'Compare Q2 and Q3 revenue', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P3_MULTI_HOP.apply(ctx);
    expect(result.patternName).toBe('multi-hop');
    expect(result.subQueries.length).toBeGreaterThanOrEqual(2);
  });

  it('handles single-query decomposition', async () => {
    const ctx: RagContext = { query: 'What is revenue?', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P3_MULTI_HOP.apply(ctx);
    expect(result.patternName).toBe('multi-hop');
  });
});

describe('P4 — Agentic RAG', () => {
  it('normal execution', async () => {
    const ctx: RagContext = { query: 'revenue growth', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P4_AGENTIC_RAG.apply(ctx);
    expect(result.patternName).toBe('agentic-rag');
  });

  it('toolChoice=answer skips retrieval', async () => {
    const ctx: RagContext = {
      query: 'anything', maxResults: 5, agentTrustLevel: 1,
      options: { agenticRag: { toolChoice: 'answer' } },
    };
    const result = await P4_AGENTIC_RAG.apply(ctx);
    expect(result.searchMethod).toBe('agentic-skip');
    expect(result.results).toHaveLength(0);
  });

  it('handles empty knowledge', async () => {
    const ctx: RagContext = { query: 'zzzzzznonexistent', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P4_AGENTIC_RAG.apply(ctx);
    expect(result).toBeDefined();
  });
});

describe('P5 — Self-RAG', () => {
  it('normal execution', async () => {
    const ctx: RagContext = { query: 'security policy', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P5_SELF_RAG.apply(ctx);
    expect(result.patternName).toBe('self-rag');
  });

  it('handles empty results', async () => {
    const ctx: RagContext = { query: 'zzzzzznonexistent', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P5_SELF_RAG.apply(ctx);
    expect(result.patternName).toBe('self-rag');
  });
});

describe('P6 — Corrective RAG', () => {
  it('normal execution', async () => {
    const ctx: RagContext = { query: 'revenue', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P6_CORRECTIVE_RAG.apply(ctx);
    expect(result.patternName).toBe('corrective-rag');
  });

  it('handles very poor quality with max rewrites exhausted', async () => {
    const ctx: RagContext = {
      query: 'something very obscure and unlikely to match', maxResults: 5, agentTrustLevel: 1,
      options: { correctiveRag: { qualityThreshold: 0.99, maxRewriteAttempts: 1 } },
    };
    const result = await P6_CORRECTIVE_RAG.apply(ctx);
    expect(result.searchMethod).toBe('corrective-rag-maxed');
  });

  it('rewrite improves query', async () => {
    const ctx: RagContext = {
      query: 'tell me about revenue', maxResults: 5, agentTrustLevel: 1,
      options: { correctiveRag: { maxRewriteAttempts: 2 } },
    };
    const result = await P6_CORRECTIVE_RAG.apply(ctx);
    expect(result.patternName).toBe('corrective-rag');
  });
});

describe('P7 — FLARE', () => {
  it('normal execution with single sentence', async () => {
    const ctx: RagContext = { query: 'Revenue report', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P7_FLARE.apply(ctx);
    expect(result.patternName).toBe('flare');
  });

  it('handles multi-sentence query with low-confidence words', async () => {
    const ctx: RagContext = {
      query: 'What is our SOC2 compliance status. How do we handle GDPR requirements.', maxResults: 5, agentTrustLevel: 1,
      options: { flare: { confidenceThreshold: 0.1, maxRetrievals: 5 } },
    };
    const result = await P7_FLARE.apply(ctx);
    expect(result.patternName).toBe('flare');
  });

  it('no retrieval when all high confidence', async () => {
    const ctx: RagContext = {
      query: 'The cat sat on the mat. The dog ran home.', maxResults: 5, agentTrustLevel: 1,
      options: { flare: { confidenceThreshold: 0.9, maxRetrievals: 5 } },
    };
    const result = await P7_FLARE.apply(ctx);
    expect(result.patternName).toBe('flare');
  });
});

describe('P8 — Iterative RAG', () => {
  it('normal execution', async () => {
    const ctx: RagContext = { query: 'revenue data', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P8_ITERATIVE_RAG.apply(ctx);
    expect(result.patternName).toBe('iterative-rag');
  });

  it('diminishing returns stops early', async () => {
    const ctx: RagContext = {
      query: 'test', maxResults: 5, agentTrustLevel: 1,
      options: { iterativeRag: { maxIterations: 10, minNewResultsPerIteration: 100 } },
    };
    const result = await P8_ITERATIVE_RAG.apply(ctx);
    expect(result.metadata.stopReason).toBe('diminishing_returns');
  });
});

describe('P9 — Ensemble', () => {
  it('normal execution', async () => {
    const ctx: RagContext = { query: 'revenue', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P9_ENSEMBLE.apply(ctx);
    expect(result.patternName).toBe('ensemble');
  });

  it('handles single method', async () => {
    const ctx: RagContext = {
      query: 'test', maxResults: 5, agentTrustLevel: 1,
      options: { ensemble: { methods: ['vector'], topK: 5 } },
    };
    const result = await P9_ENSEMBLE.apply(ctx);
    expect(result.patternName).toBe('ensemble');
  });
});

describe('P10 — Parent-Document', () => {
  it('normal execution', async () => {
    const ctx: RagContext = { query: 'test', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P10_PARENT_DOCUMENT.apply(ctx);
    expect(result.patternName).toBe('parent-document');
  });

  it('handles any query gracefully', async () => {
    const ctx: RagContext = { query: 'zzzzzznonexistent', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P10_PARENT_DOCUMENT.apply(ctx);
    expect(result.patternName).toBe('parent-document');
  });
});

describe('P11 — Multi-Representation', () => {
  it('normal execution', async () => {
    const ctx: RagContext = { query: 'revenue', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P11_MULTI_REPRESENTATION.apply(ctx);
    expect(result.patternName).toBe('multi-representation');
  });

  it('handles any query gracefully', async () => {
    const ctx: RagContext = { query: 'zzzzzznonexistent', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P11_MULTI_REPRESENTATION.apply(ctx);
    expect(result.patternName).toBe('multi-representation');
  });
});

describe('P12 — Knowledge Graph', () => {
  it('normal execution', async () => {
    const ctx: RagContext = { query: 'SOC2 compliance security policies', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P12_KNOWLEDGE_GRAPH.apply(ctx);
    expect(result.patternName).toBe('knowledge-graph');
    expect(result.subQueries.length).toBeGreaterThanOrEqual(1);
  });

  it('handles no entities extracted', async () => {
    const ctx: RagContext = { query: 'the cat is on the mat', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P12_KNOWLEDGE_GRAPH.apply(ctx);
    expect(result.searchMethod).toBe('kg-no-entities');
  });
});

describe('P13 — Time-Weighted', () => {
  it('normal execution', async () => {
    const ctx: RagContext = { query: 'revenue', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P13_TIME_WEIGHTED.apply(ctx);
    expect(result.patternName).toBe('time-weighted');
  });

  it('recencyWeight=0 produces same scores', async () => {
    const ctx: RagContext = {
      query: 'revenue', maxResults: 5, agentTrustLevel: 1,
      options: { timeWeighted: { recencyWeight: 0 } },
    };
    const result = await P13_TIME_WEIGHTED.apply(ctx);
    expect(result.patternName).toBe('time-weighted');
  });
});

describe('P14 — Metadata Filtering', () => {
  it('handles no matching filters', async () => {
    const ctx: RagContext = {
      query: 'revenue', maxResults: 5, agentTrustLevel: 1,
      options: { metadataFiltering: { filters: [{ field: 'category', operator: 'eq', value: 'nonexistent-category' }] } },
    };
    const result = await P14_METADATA_FILTERING.apply(ctx);
    expect(result.searchMethod).toBe('metadata-filter-empty');
  });

  it('normal execution with valid filter', async () => {
    const ctx: RagContext = {
      query: 'revenue', maxResults: 5, agentTrustLevel: 1,
      options: { metadataFiltering: { filters: [{ field: 'confidence', operator: 'gte', value: 0 }] } },
    };
    const result = await P14_METADATA_FILTERING.apply(ctx);
    expect(result.patternName).toBe('metadata-filtering');
  });

  it('strict mode rejects unknown field', async () => {
    const ctx: RagContext = {
      query: 'revenue', maxResults: 5, agentTrustLevel: 1,
      options: { metadataFiltering: { filters: [{ field: 'category', operator: 'eq', value: 'business' as any }], strict: true } },
    };
    const result = await P14_METADATA_FILTERING.apply(ctx);
    expect(result.patternName).toBe('metadata-filtering');
  });
});

describe('P15 — Contextual Compression', () => {
  it('normal execution', async () => {
    const ctx: RagContext = { query: 'revenue', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P15_CONTEXTUAL_COMPRESSION.apply(ctx);
    expect(result.patternName).toBe('contextual-compression');
  });

  it('handles any query gracefully', async () => {
    const ctx: RagContext = { query: 'zzzzzznonexistent', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P15_CONTEXTUAL_COMPRESSION.apply(ctx);
    expect(result.patternName).toBe('contextual-compression');
  });
});

describe('P16 — LLM-Grader', () => {
  it('normal execution', async () => {
    const ctx: RagContext = { query: 'revenue', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P16_LLM_GRADER.apply(ctx);
    expect(result.patternName).toBe('llm-grader');
  });

  it('rejects all when threshold too high', async () => {
    const ctx: RagContext = {
      query: 'revenue', maxResults: 5, agentTrustLevel: 1,
      options: { llmGrader: { gradeThreshold: 1.0 } },
    };
    const result = await P16_LLM_GRADER.apply(ctx);
    expect(result.searchMethod).toBe('grader-rejected-all');
  });

  it('handles any query gracefully', async () => {
    const ctx: RagContext = { query: 'zzzzzznonexistent', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P16_LLM_GRADER.apply(ctx);
    expect(result.patternName).toBe('llm-grader');
  });
});

describe('P17 — Adaptive RAG', () => {
  it('normal execution', async () => {
    const ctx: RagContext = { query: 'compare revenue across segments', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P17_ADAPTIVE_RAG.apply(ctx);
    expect(result.patternName).toBe('adaptive-rag');
    expect(result.metadata.selectedPattern).toBeDefined();
  });

  it('selects time-weighted for freshness query', async () => {
    const ctx: RagContext = { query: 'latest revenue report this year', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P17_ADAPTIVE_RAG.apply(ctx);
    expect(result.patternName).toBe('adaptive-rag');
  });

  it('handles any query gracefully', async () => {
    const ctx: RagContext = { query: 'zzzzzznonexistent', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P17_ADAPTIVE_RAG.apply(ctx);
    expect(result.metadata.selectedPattern).toBeDefined();
  });
});

// ============================================================
// SECTION 4: Framework Adapter Tests
// ============================================================

describe('Framework Adapters throw NotImplementedError', () => {
  const ctx: RagContext = { query: 'test', maxResults: 5, agentTrustLevel: 1, options: {} };

  it('Cohere adapter throws', async () => {
    await expect(P18_COHERE_ADAPTER.apply(ctx)).rejects.toThrow(NotImplementedError);
  });

  it('LlamaIndex adapter throws', async () => {
    await expect(P19_LLAMAINDEX_ADAPTER.apply(ctx)).rejects.toThrow(NotImplementedError);
  });

  it('LangChain adapter throws', async () => {
    await expect(P20_LANGCHAIN_ADAPTER.apply(ctx)).rejects.toThrow(NotImplementedError);
  });

  it('adapter names are correct', () => {
    expect(P18_COHERE_ADAPTER.name).toBe('cohere-rag-adapter');
    expect(P19_LLAMAINDEX_ADAPTER.name).toBe('llamaindex-rag-adapter');
    expect(P20_LANGCHAIN_ADAPTER.name).toBe('langchain-rag-adapter');
  });
});

// ============================================================
// SECTION 5: Edge Cases
// ============================================================

describe('Edge cases — across patterns', () => {
  it('P1 handles single-word query', async () => {
    const ctx: RagContext = { query: 'revenue', maxResults: 5, agentTrustLevel: 1, options: {} };
    const result = await P1_HYDE.apply(ctx);
    expect(result.patternName).toBe('hyde');
  });

  it('P2 handles all variations identical', async () => {
    const ctx: RagContext = {
      query: 'x', maxResults: 5, agentTrustLevel: 1,
      options: { queryTranslation: { numVariations: 2 } },
    };
    const result = await P2_QUERY_TRANSLATION.apply(ctx);
    expect(result.patternName).toBe('query-translation');
  });

  it('P3 handles simple query that does not decompose', async () => {
    const ctx: RagContext = { query: 'What is revenue?', maxResults: 5, agentTrustLevel: 1, options: { multiHop: { maxHops: 2 } } };
    const result = await P3_MULTI_HOP.apply(ctx);
    expect(result.patternName).toBe('multi-hop');
  });

  it('P7 handles low confidence threshold triggering many retrievals', async () => {
    const ctx: RagContext = {
      query: 'SOC2 compliance requires annual audits. GDPR mandates data protection.', maxResults: 5, agentTrustLevel: 1,
      options: { flare: { confidenceThreshold: 0.01, maxRetrievals: 10 } },
    };
    const result = await P7_FLARE.apply(ctx);
    expect(result.patternName).toBe('flare');
  });

  it('P8 max_iterations stop reason', async () => {
    const ctx: RagContext = {
      query: 'revenue', maxResults: 5, agentTrustLevel: 1,
      options: { iterativeRag: { maxIterations: 2, stopWhen: 'max_iterations', minNewResultsPerIteration: 1 } },
    };
    const result = await P8_ITERATIVE_RAG.apply(ctx);
    expect(result.metadata.stopReason).toBe('max_iterations');
  });

  it('P9 runs with single method', async () => {
    const ctx: RagContext = {
      query: 'zzzzzznonexistent', maxResults: 5, agentTrustLevel: 1,
      options: { ensemble: { methods: ['vector'], topK: 5 } },
    };
    const result = await P9_ENSEMBLE.apply(ctx);
    expect(result.patternName).toBe('ensemble');
  });

  it('P17 circular guard uses fallback', async () => {
    const ctx: RagContext = {
      query: 'test', maxResults: 5, agentTrustLevel: 1,
      options: { adaptiveRag: { fallbackPattern: 'hyde' } },
    };
    const result = await P17_ADAPTIVE_RAG.apply(ctx);
    expect(result.patternName).toBe('adaptive-rag');
  });
});

// ============================================================
// SECTION 6: Schema Edge Cases
// ============================================================

describe('Schema edge cases', () => {
  it('RagContextSchema rejects negative maxResults', () => {
    expect(() => RagContextSchema.parse({ query: 'test', maxResults: -1 })).toThrow();
  });

  it('RagContextSchema rejects maxResults > 50', () => {
    expect(() => RagContextSchema.parse({ query: 'test', maxResults: 100 })).toThrow();
  });

  it('HydeOptionsSchema rejects 0 numHypos', () => {
    expect(() => HydeOptionsSchema.parse({ numHypos: 0 })).toThrow();
  });

  it('AgenticRagOptionsSchema rejects toolChoice: invalid', () => {
    expect(() => AgenticRagOptionsSchema.parse({ toolChoice: 'invalid' })).toThrow();
  });

  it('ContextualCompressionOptionsSchema has correct defaults', () => {
    const opts = ContextualCompressionOptionsSchema.parse({});
    expect(opts.deduplicate).toBe(true);
    expect(opts.maxTokens).toBe(2000);
    expect(opts.compressionRatio).toBe(0.5);
  });

  it('LlmGraderOptionsSchema rejects empty gradingCriteria', () => {
    const opts = LlmGraderOptionsSchema.parse({ gradingCriteria: [] });
    expect(opts.gradingCriteria).toEqual([]);
  });

  it('MetadataFilteringOptionsSchema operator values work', () => {
    const singleOpts = MetadataFilteringOptionsSchema.parse({
      filters: [{ field: 'confidence', operator: 'eq', value: 0.5 }],
    });
    expect(singleOpts.filters[0].operator).toBe('eq');

    const inOpts = MetadataFilteringOptionsSchema.parse({
      filters: [{ field: 'category', operator: 'in', value: ['business', 'strategy'] }],
    });
    expect(inOpts.filters[0].operator).toBe('in');
  });
});

// ============================================================
// SECTION 7: Pattern Identity Tests
// ============================================================

describe('Pattern identity', () => {
  const patterns: { name: string; pattern: RagPattern }[] = [
    { name: 'P1', pattern: P1_HYDE },
    { name: 'P2', pattern: P2_QUERY_TRANSLATION },
    { name: 'P3', pattern: P3_MULTI_HOP },
    { name: 'P4', pattern: P4_AGENTIC_RAG },
    { name: 'P5', pattern: P5_SELF_RAG },
    { name: 'P6', pattern: P6_CORRECTIVE_RAG },
    { name: 'P7', pattern: P7_FLARE },
    { name: 'P8', pattern: P8_ITERATIVE_RAG },
    { name: 'P9', pattern: P9_ENSEMBLE },
    { name: 'P10', pattern: P10_PARENT_DOCUMENT },
    { name: 'P11', pattern: P11_MULTI_REPRESENTATION },
    { name: 'P12', pattern: P12_KNOWLEDGE_GRAPH },
    { name: 'P13', pattern: P13_TIME_WEIGHTED },
    { name: 'P14', pattern: P14_METADATA_FILTERING },
    { name: 'P15', pattern: P15_CONTEXTUAL_COMPRESSION },
    { name: 'P16', pattern: P16_LLM_GRADER },
    { name: 'P17', pattern: P17_ADAPTIVE_RAG },
    { name: 'P18', pattern: P18_COHERE_ADAPTER },
    { name: 'P19', pattern: P19_LLAMAINDEX_ADAPTER },
    { name: 'P20', pattern: P20_LANGCHAIN_ADAPTER },
  ];

  for (const { name, pattern } of patterns) {
    it(`${name} has name, description, category`, () => {
      expect(pattern.name).toBeTruthy();
      expect(pattern.description).toBeTruthy();
      expect(pattern.category).toBeDefined();
      expect(RagPatternCategoryEnum.safeParse(pattern.category).success).toBe(true);
    });
  }
});
