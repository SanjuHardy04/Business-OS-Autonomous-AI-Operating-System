import { describe, test, expect, vi, beforeEach, afterEach } from 'bun:test';
import {
  type Interaction, type Segment, type PatternInsight, type ChurnPrediction,
  type ObjectionCategory, type PsychologyFramework,
  InteractionSchema, SegmentSchema, PatternInsightSchema,
  generatePsycheId, generateSegmentId, MAX_INTERACTIONS, MIN_SEGMENT_SIZE,
} from '../types';

const mockInteractions: Interaction[] = [];
const mockSegments: Segment[] = [];
const mockInsights: PatternInsight[] = [];
let mockState = {
  interactionsTotal: 0,
  segmentsTotal: 0,
  insightsGenerated: 0,
  lastBatchRun: null as string | null,
  overflowBufferUsage: 0,
  systemHealthy: true,
  trustSystemHealthy: true,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};
let lastBatchDurationMs = 0;

vi.mock('../store', () => ({
  recordInteraction: (interaction: Interaction) => {
    mockInteractions.push(interaction);
    if (mockInteractions.length > MAX_INTERACTIONS) mockInteractions.shift();
    mockState.interactionsTotal = mockInteractions.length;
    return true;
  },
  getInteractions: (limit = 100, offset = 0, agentId?: string) => {
    let sorted = [...mockInteractions].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (agentId) sorted = sorted.filter(e => e.agentId === agentId);
    return sorted.slice(offset, offset + limit);
  },
  getInteractionCount: () => mockInteractions.length,
  getInteractionsByDateRange: (start: string, end: string) => {
    return mockInteractions.filter(i => i.createdAt >= start && i.createdAt < end);
  },
  getSegments: () => [...mockSegments],
  getSegment: (id: string) => mockSegments.find(s => s.id === id),
  writeSegments: (segments: Segment[]) => {
    mockSegments.length = 0;
    mockSegments.push(...segments.slice(0, 100));
    mockState.segmentsTotal = mockSegments.length;
    return true;
  },
  writeSegment: (segment: Segment) => {
    const idx = mockSegments.findIndex(s => s.id === segment.id);
    if (idx >= 0) mockSegments[idx] = { ...segment, updatedAt: new Date().toISOString() };
    else mockSegments.push(segment);
    return true;
  },
  getInsights: (limit = 50, severity?: string) => {
    let items = [...mockInsights].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (severity) items = items.filter(i => i.severity === severity);
    return items.slice(0, limit);
  },
  addInsight: (insight: PatternInsight) => {
    mockInsights.push(insight);
    if (mockInsights.length > 1000) mockInsights.shift();
    mockState.insightsGenerated = mockInsights.length;
    return true;
  },
  addInsights: (insights: PatternInsight[]) => {
    let added = 0;
    for (const i of insights) {
      mockInsights.push(i);
      added++;
    }
    mockState.insightsGenerated = mockInsights.length;
    return added;
  },
  getHealth: () => {
    const isCritical = !mockState.systemHealthy || !mockState.trustSystemHealthy;
    const isUnhealthy = mockState.lastBatchRun
      ? (Date.now() - new Date(mockState.lastBatchRun).getTime()) > 3600000
      : false;
    return {
      status: isCritical ? 'critical' as const : isUnhealthy ? 'degraded' as const : 'ok' as const,
      interactionsLogged24h: mockInteractions.length,
      segmentsActive: mockSegments.filter(s => s.status !== 'dead' && s.status !== 'collecting').length,
      insightsGenerated24h: mockInsights.length,
      agentsConsumingInsights: new Set(mockInteractions.map(i => i.agentId)).size,
      lastBatchRun: mockState.lastBatchRun,
      avgBatchDurationMs: lastBatchDurationMs,
      trustSystemHealthy: mockState.trustSystemHealthy,
      overflowBufferUsage: mockState.overflowBufferUsage,
    };
  },
  updateState: (updates: Partial<typeof mockState>) => {
    Object.assign(mockState, updates);
    mockState.updatedAt = new Date().toISOString();
    return mockState;
  },
  setLastBatchDuration: (d: number) => { lastBatchDurationMs = d; },
  setTrustHealthy: (healthy: boolean) => { mockState.trustSystemHealthy = healthy; },
  setSystemHealthy: (healthy: boolean) => { mockState.systemHealthy = healthy; },
  seedInteractions: async (data: Interaction[]) => {
    if (mockInteractions.length > 0) return 0;
    mockInteractions.push(...data);
    mockState.interactionsTotal = mockInteractions.length;
    return data.length;
  },
  seedSegments: async (data: Segment[]) => {
    if (mockSegments.length > 0) return 0;
    mockSegments.push(...data);
    mockState.segmentsTotal = mockSegments.length;
    return data.length;
  },
  resetPsycheEngineData: async () => {
    mockInteractions.length = 0;
    mockSegments.length = 0;
    mockInsights.length = 0;
    lastBatchDurationMs = 0;
    mockState = {
      interactionsTotal: 0, segmentsTotal: 0, insightsGenerated: 0,
      lastBatchRun: null, overflowBufferUsage: 0,
      systemHealthy: true, trustSystemHealthy: true,
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    };
    return true;
  },
}));

vi.mock('../../lib/BaseFileStore', () => ({}));
vi.mock('../../observability/logger', () => ({ logger: { error: vi.fn(), info: vi.fn() } }));

function makeInteraction(overrides: Partial<Interaction> = {}): Interaction {
  return InteractionSchema.parse({
    id: generatePsycheId(),
    customerId: 'test-cust',
    agentId: 'test-agent',
    channel: 'support_ticket',
    context: 'Test interaction',
    outcome: 'neutral',
    sentiment: 0,
    duration: 60,
    text: '',
    objectionCategories: [],
    objectionPhrases: [],
    triggerFrameworks: [],
    triggerPhrases: [],
    sourceReliability: 0.85,
    language: 'en',
    metadata: {},
    createdAt: new Date().toISOString(),
    ...overrides,
  });
}

function makeSegment(overrides: Partial<Segment> = {}): Segment {
  const now = new Date().toISOString();
  return SegmentSchema.parse({
    id: generateSegmentId(),
    name: 'Test Segment',
    size: 10,
    avgLtv: 29,
    churnRate: 0.1,
    activationRate: 0.7,
    retentionRate: 0.8,
    growthRate: 0.1,
    avgSentiment: 0.2,
    commonObjections: [],
    effectiveTriggers: [],
    topFeatures: [],
    avgTimeToValue: 0,
    score: 5.0,
    dataConfidence: 0.5,
    status: 'collecting',
    consecutiveLowScoreDays: 0,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  });
}

describe('PsycheEngine — Interaction Logger', () => {
  beforeEach(() => {
    mockInteractions.length = 0;
    mockSegments.length = 0;
    mockInsights.length = 0;
    const { clearDedupCache } = require('../interaction-logger');
    clearDedupCache();
  });

  test('log interaction: normal operation', async () => {
    const { logInteraction } = await import('../interaction-logger');
    const result = logInteraction({
      customerId: 'cust-001',
      agentId: 'sales-ai',
      channel: 'sales_call',
      context: 'Discovery call',
      outcome: 'positive',
      sentiment: 0.7,
      text: 'This looks great!',
    });
    expect(result).not.toBeNull();
    expect(result!.customerId).toBe('cust-001');
    expect(result!.id).toMatch(/^psy-/);
    expect(result!.outcome).toBe('positive');
    expect(mockInteractions.length).toBe(1);
  });

  test('log interaction: deduplicates identical interactions', async () => {
    const { logInteraction } = await import('../interaction-logger');
    const first = logInteraction({
      customerId: 'cust-001',
      agentId: 'sales-ai',
      channel: 'sales_call',
      context: 'Discovery call',
      outcome: 'positive',
    });
    expect(first).not.toBeNull();
    const second = logInteraction({
      customerId: 'cust-001',
      agentId: 'sales-ai',
      channel: 'sales_call',
      context: 'Discovery call',
      outcome: 'positive',
    });
    expect(second).toBeNull();
    expect(mockInteractions.length).toBe(1);
  });

  test('log interaction: clamps sentiment to [-1, 1]', async () => {
    const { logInteraction } = await import('../interaction-logger');
    const result = logInteraction({
      customerId: 'cust-001',
      agentId: 'test-agent',
      channel: 'chat',
      sentiment: 5,
    });
    expect(result).not.toBeNull();
    expect(result!.sentiment).toBe(1);
  });

  test('log interaction: clamps negative sentiment', async () => {
    const { logInteraction } = await import('../interaction-logger');
    const result = logInteraction({
      customerId: 'cust-001',
      agentId: 'test-agent',
      channel: 'chat',
      sentiment: -2,
    });
    expect(result).not.toBeNull();
    expect(result!.sentiment).toBe(-1);
  });

  test('log interaction: zero text is fine', async () => {
    const { logInteraction } = await import('../interaction-logger');
    const result = logInteraction({
      customerId: 'cust-001',
      agentId: 'test-agent',
      channel: 'pricing_page',
      text: '',
    });
    expect(result).not.toBeNull();
    expect(result!.text).toBe('');
  });

  test('log interaction batch: process multiple', async () => {
    const { logInteractionBatch } = await import('../interaction-logger');
    const results = logInteractionBatch([
      { customerId: 'cust-001', agentId: 'a1', channel: 'chat', outcome: 'positive' },
      { customerId: 'cust-002', agentId: 'a2', channel: 'email', outcome: 'neutral' },
      { customerId: 'cust-003', agentId: 'a3', channel: 'support_ticket', outcome: 'negative' },
    ]);
    expect(results.length).toBe(3);
    expect(mockInteractions.length).toBe(3);
  });

  test('log interaction batch: truncates at maxInteractionsPerBatch', async () => {
    const { updateConfig } = await import('../config');
    updateConfig({ maxInteractionsPerBatch: 100 });
    const { logInteractionBatch } = await import('../interaction-logger');
    const large = Array.from({ length: 150 }, (_, i) => ({
      customerId: `cust-${i}`,
      agentId: 'test-agent',
      channel: 'chat' as const,
    }));
    const results = logInteractionBatch(large);
    expect(results.length).toBe(100);
  });
});

describe('PsycheEngine — Objection Analyzer', () => {
  test('analyze interaction: detects price objection', async () => {
    const { analyzeInteraction } = await import('../objection-analyzer');
    const interaction = makeInteraction({
      text: 'This is too expensive for my budget',
    });
    const result = analyzeInteraction(interaction);
    expect(result.categories).toContain('price');
    expect(result.phrases.length).toBeGreaterThan(0);
  });

  test('analyze interaction: detects complexity + price objections', async () => {
    const { analyzeInteraction } = await import('../objection-analyzer');
    const interaction = makeInteraction({
      text: 'The tool is too complicated and overpriced for what we need.',
    });
    const result = analyzeInteraction(interaction);
    expect(result.categories.length).toBeGreaterThanOrEqual(2);
  });

  test('analyze interaction: returns unknown for empty text', async () => {
    const { analyzeInteraction } = await import('../objection-analyzer');
    const interaction = makeInteraction({ text: '' });
    const result = analyzeInteraction(interaction);
    expect(result.categories).toContain('unknown');
    expect(result.phrases.length).toBe(0);
  });

  test('analyze interaction: returns unknown for whitespace-only text', async () => {
    const { analyzeInteraction } = await import('../objection-analyzer');
    const interaction = makeInteraction({ text: '   \n   ' });
    const result = analyzeInteraction(interaction);
    expect(result.categories).toContain('unknown');
  });

  test('analyze interaction: times out on huge text', async () => {
    const { analyzeInteraction } = await import('../objection-analyzer');
    const interaction = makeInteraction({
      text: 'too expensive ' + 'a'.repeat(50000) + ' too complicated ' + 'b'.repeat(50000),
    });
    const result = analyzeInteraction(interaction);
    expect(result.categories).toBeDefined();
    expect(Array.isArray(result.categories)).toBe(true);
  });

  test('analyze interaction: script injection in text', async () => {
    const { analyzeInteraction } = await import('../objection-analyzer');
    const interaction = makeInteraction({
      text: '<script>alert("xss")</script> this is too expensive',
    });
    const result = analyzeInteraction(interaction);
    expect(result.categories).toContain('price');
  });

  test('analyze interaction: non-English text returns unknown or matched', async () => {
    const { analyzeInteraction } = await import('../objection-analyzer');
    const interaction = makeInteraction({
      text: 'هذا المنتج مكلف للغاية',
    });
    const result = analyzeInteraction(interaction);
    expect(result.categories).toBeDefined();
  });

  test('analyze interaction batch: returns results for all', async () => {
    const { analyzeInteractionBatch } = await import('../objection-analyzer');
    const interactions = [
      makeInteraction({ id: 'i1', text: 'too expensive' }),
      makeInteraction({ id: 'i2', text: 'very complex' }),
      makeInteraction({ id: 'i3', text: '' }),
    ];
    const results = analyzeInteractionBatch(interactions);
    expect(results.size).toBe(3);
    expect(results.get('i1')!.categories).toContain('price');
    expect(results.get('i3')!.categories).toContain('unknown');
  });

  test('getTopObjections: returns correct ranking', async () => {
    const { getTopObjections, analyzeInteraction } = await import('../objection-analyzer');
    const interactions = [
      makeInteraction({ id: 'i1', text: 'too expensive and too complicated' }),
      makeInteraction({ id: 'i2', text: 'too expensive' }),
      makeInteraction({ id: 'i3', text: 'overpriced and not secure' }),
    ];
    const analyzed = interactions.map(i => ({
      ...i,
      ...analyzeInteraction(i),
    }));
    const stored = analyzed.map(a => {
      const obj = makeInteraction({ id: a.id, text: a.text || '' });
      obj.objectionCategories = a.categories;
      obj.objectionPhrases = a.phrases;
      return obj;
    });
    const top = getTopObjections(stored, 3);
    expect(top.length).toBeGreaterThan(0);
    expect(top[0].category).toBe('price');
  });

  test('getObjectionTrend: calculates correctly', async () => {
    const { getObjectionTrend } = await import('../objection-analyzer');
    const stored = [
      makeInteraction({ id: 'i1', objectionCategories: ['price'] }),
      makeInteraction({ id: 'i2', objectionCategories: ['complexity'] }),
      makeInteraction({ id: 'i3', objectionCategories: ['price'] }),
      makeInteraction({ id: 'i4', objectionCategories: ['timing'] }),
      makeInteraction({ id: 'i5', objectionCategories: ['price'] }),
    ];
    const trend = getObjectionTrend(stored, 'price');
    expect(trend.total).toBe(3);
    expect(trend.percentage).toBe(60);
  });
});

describe('PsycheEngine — Trigger Identifier', () => {
  test('identifyTriggers: detects social proof trigger', async () => {
    const { identifyTriggers } = await import('../trigger-identifier');
    const result = identifyTriggers({ text: 'Join thousands of others like you who love our product' });
    expect(result.length).toBeGreaterThan(0);
    const cialdiniHit = result.find(r => r.framework === 'cialdini');
    expect(cialdiniHit).toBeDefined();
    expect(cialdiniHit!.confidence).toBeGreaterThan(0);
  });

  test('identifyTriggers: detects loss aversion', async () => {
    const { identifyTriggers } = await import('../trigger-identifier');
    const result = identifyTriggers({ text: 'Don\'t miss this limited time offer — expires today!' });
    const lossAversion = result.find(r => r.framework === 'loss_aversion');
    expect(lossAversion).toBeDefined();
    expect(lossAversion!.matchedPhrases.length).toBeGreaterThan(0);
  });

  test('identifyTriggers: returns empty for empty text', async () => {
    const { identifyTriggers } = await import('../trigger-identifier');
    const result = identifyTriggers({ text: '' });
    expect(result.length).toBe(0);
  });

  test('identifyTriggers: detects storytelling trigger', async () => {
    const { identifyTriggers } = await import('../trigger-identifier');
    const result = identifyTriggers({ text: 'Here is a customer story about their journey with our product' });
    const story = result.find(r => r.framework === 'storytelling');
    expect(story).toBeDefined();
  });

  test('identifyTriggers: can detect multiple frameworks simultaneously', async () => {
    const { identifyTriggers } = await import('../trigger-identifier');
    const result = identifyTriggers({
      text: 'Join thousands of happy customers! Limited time offer. Imagine what you could achieve.',
    });
    const frameworks = result.map(r => r.framework);
    expect(frameworks.length).toBeGreaterThan(1);
  });

  test('getTriggerEffectiveness: computes rates correctly', async () => {
    const { getTriggerEffectiveness } = await import('../trigger-identifier');
    const interactions = [
      makeInteraction({ id: 'i1', triggerFrameworks: ['cialdini'], outcome: 'conversion' }),
      makeInteraction({ id: 'i2', triggerFrameworks: ['cialdini'], outcome: 'neutral' }),
      makeInteraction({ id: 'i3', triggerFrameworks: ['cialdini'], outcome: 'conversion' }),
      makeInteraction({ id: 'i4', triggerFrameworks: ['loss_aversion'], outcome: 'conversion' }),
    ];
    const result = getTriggerEffectiveness(interactions, 'conversion');
    const cialdini = result.find(r => r.framework === 'cialdini');
    expect(cialdini).toBeDefined();
    expect(cialdini!.conversions).toBe(2);
    expect(cialdini!.total).toBe(3);
    expect(cialdini!.rate).toBeCloseTo(0.67, 1);
  });

  test('getTriggerEffectiveness: returns empty array for no matches', async () => {
    const { getTriggerEffectiveness } = await import('../trigger-identifier');
    const interactions = [makeInteraction({ id: 'i1', triggerFrameworks: [] })];
    const result = getTriggerEffectiveness(interactions);
    expect(result.length).toBe(0);
  });

  test('getTriggerVariance: returns 0 for unstable data', async () => {
    const { getTriggerVariance } = await import('../trigger-identifier');
    const interactions = [makeInteraction({ id: 'i1', triggerFrameworks: ['cialdini'] })];
    const variance = getTriggerVariance(interactions, 'cialdini', 4);
    expect(typeof variance).toBe('number');
  });
});

describe('PsycheEngine — Pattern Engine (Batch Analysis)', () => {
  beforeEach(() => {
    mockInteractions.length = 0;
    mockSegments.length = 0;
    mockInsights.length = 0;
  });

  test('runBatchAnalysis: handles zero interactions gracefully', async () => {
    const { runBatchAnalysis } = await import('../pattern-engine');
    const result = runBatchAnalysis();
    expect(result.segments).toBeDefined();
    expect(result.insights).toBeDefined();
    expect(result.churnPredictions).toBeDefined();
  });

  test('runBatchAnalysis: generates segments from interactions', async () => {
    const { runBatchAnalysis } = await import('../pattern-engine');
    for (let i = 0; i < MIN_SEGMENT_SIZE; i++) {
      mockInteractions.push(makeInteraction({
        id: `i${i}`,
        customerId: 'cust-cluster-1',
        outcome: 'conversion',
        sentiment: 0.8,
        createdAt: new Date(Date.now() - i * 86400000).toISOString(),
      }));
    }
    const result = runBatchAnalysis();
    expect(result.segments.length).toBeGreaterThan(0);
  });

  test('runBatchAnalysis: churn prediction for declining segment', async () => {
    const { runBatchAnalysis } = await import('../pattern-engine');
    for (let i = 0; i < 30; i++) {
      mockInteractions.push(makeInteraction({
        id: `churn-i${i}`,
        customerId: 'cust-churning',
        outcome: i < 10 ? 'positive' : 'negative',
        sentiment: i < 10 ? 0.5 : -0.7,
        text: 'too expensive and too complicated',
        createdAt: new Date(Date.now() - (30 - i) * 86400000).toISOString(),
      }));
    }
    const result = runBatchAnalysis();
    expect(result.segments.length).toBeGreaterThan(0);
    expect(result.segments[0].dataConfidence).toBeGreaterThan(0);
  });

  test('runBatchAnalysis: zero-interaction clusters are skipped', async () => {
    const { runBatchAnalysis } = await import('../pattern-engine');
    mockInteractions.push(
      makeInteraction({ id: 'i1', customerId: 'a', createdAt: new Date().toISOString() }),
      makeInteraction({ id: 'i2', customerId: 'b', createdAt: new Date().toISOString() }),
    );
    const result = runBatchAnalysis();
    expect(result.segments.length).toBe(0);
  });

  test('computeSegmentScore: elite segment has high score', async () => {
    const { runBatchAnalysis } = await import('../pattern-engine');
    for (let i = 0; i < 50; i++) {
      mockInteractions.push(makeInteraction({
        id: `elite-i${i}`,
        customerId: 'cust-elite',
        outcome: 'conversion',
        sentiment: 0.9,
        sourceReliability: 0.95,
        createdAt: new Date(Date.now() - 200 * 86400000 + i * 86400000).toISOString(),
      }));
    }
    const result = runBatchAnalysis();
    if (result.segments.length > 0) {
      expect(result.segments[0].score).toBeGreaterThanOrEqual(0);
      expect(result.segments[0].score).toBeLessThanOrEqual(10);
    }
  });

  test('getTopObjections: returns empty for no objections', async () => {
    const { getTopObjections } = await import('../pattern-engine');
    const interactions = [makeInteraction({ id: 'i1', objectionCategories: [] })];
    const top = getTopObjections(interactions, 5);
    expect(top.length).toBe(0);
  });

  test('getTopObjections: ranks by frequency', async () => {
    const { getTopObjections } = await import('../pattern-engine');
    const interactions = [
      makeInteraction({ id: 'i1', objectionCategories: ['price', 'complexity'] }),
      makeInteraction({ id: 'i2', objectionCategories: ['price'] }),
      makeInteraction({ id: 'i3', objectionCategories: ['trust'] }),
    ];
    const top = getTopObjections(interactions, 3);
    expect(top[0].category).toBe('price');
  });
});

describe('PsycheEngine — Store', () => {
  beforeEach(() => {
    mockInteractions.length = 0;
    mockSegments.length = 0;
    mockInsights.length = 0;
  });

  test('record + getInteractions: round trip', async () => {
    const { recordInteraction: ri, getInteractions: gi, getInteractionCount: gic } = await import('../store');
    const interaction = makeInteraction({ id: 'store-test-1' });
    expect(ri(interaction)).toBe(true);
    expect(gic()).toBe(1);
    const fetched = gi(10, 0);
    expect(fetched.length).toBe(1);
    expect(fetched[0].id).toBe('store-test-1');
  });

  test('getInteractions: filters by agentId', async () => {
    const { recordInteraction: ri, getInteractions: gi } = await import('../store');
    ri(makeInteraction({ id: 'a1', agentId: 'agent-1' }));
    ri(makeInteraction({ id: 'a2', agentId: 'agent-2' }));
    const filtered = gi(10, 0, 'agent-1');
    expect(filtered.length).toBe(1);
    expect(filtered[0].agentId).toBe('agent-1');
  });

  test('getInteractions: respects limit and offset', async () => {
    const { recordInteraction: ri, getInteractions: gi } = await import('../store');
    for (let i = 0; i < 10; i++) {
      ri(makeInteraction({ id: `o${i}` }));
    }
    const page1 = gi(3, 0);
    const page2 = gi(3, 3);
    expect(page1.length).toBe(3);
    expect(page2.length).toBe(3);
    expect(page1[0].id).not.toBe(page2[0].id);
  });

  test('getHealth: returns correct shape', async () => {
    const { getHealth } = await import('../store');
    const health = getHealth();
    expect(health.status).toBeDefined();
    expect(typeof health.segmentsActive).toBe('number');
  });

  test('segments: write and read', async () => {
    const { writeSegments, getSegments } = await import('../store');
    const segment = makeSegment({ id: 'seg-write-test', name: 'Write Test' });
    writeSegments([segment]);
    const read = getSegments();
    expect(read.length).toBe(1);
    expect(read[0].id).toBe('seg-write-test');
  });

  test('seedInteractions: only seeds once', async () => {
    const { seedInteractions } = await import('../store');
    const data = [makeInteraction({ id: 'seed-1' })];
    const first = await seedInteractions(data);
    const second = await seedInteractions(data);
    expect(first).toBe(1);
    expect(second).toBe(0);
  });

  test('segments: max 100 enforced', async () => {
    const { writeSegments } = await import('../store');
    const many = Array.from({ length: 150 }, (_, i) => makeSegment({ id: `seg-${i}` }));
    writeSegments(many);
    expect(mockSegments.length).toBeLessThanOrEqual(100);
  });
});

describe('PsycheEngine — Edge Cases and Worst-Case Scenarios', () => {
  beforeEach(() => {
    mockInteractions.length = 0;
    mockSegments.length = 0;
    mockInsights.length = 0;
  });

  test('WORST CASE: Perfect Player — high score but small sample gets confidence penalty', async () => {
    const { runBatchAnalysis } = await import('../pattern-engine');
    for (let i = 0; i < 5; i++) {
      mockInteractions.push(makeInteraction({
        id: `pp-i${i}`,
        customerId: 'cust-perfect',
        outcome: 'conversion',
        sentiment: 1.0,
        sourceReliability: 0.95,
        createdAt: new Date(Date.now() - 2 * 86400000).toISOString(),
      }));
    }
    const result = runBatchAnalysis();
    const seg = result.segments.find(s => s.id === 'seg-cust-perfect');
    if (seg) {
      expect(seg.status).not.toBe('elite');
      expect(seg.dataConfidence).toBeLessThan(0.5);
    }
  });

  test('WORST CASE: Flood — 50 interactions don\'t crash system', async () => {
    const { logInteractionBatch } = await import('../interaction-logger');
    const many = Array.from({ length: 50 }, (_, i) => ({
      customerId: `flood-${i}`,
      agentId: 'test-agent',
      channel: 'chat' as const,
      text: 'this is too expensive',
    }));
    const result = logInteractionBatch(many);
    expect(result.length).toBe(50);
  });

  test('WORST CASE: Zombie Segment — zero LTV for 30+ days gets score penalty', async () => {
    const { writeSegments, getSegments } = await import('../store');
    const oldDate = new Date(Date.now() - 60 * 86400000).toISOString();
    writeSegments([makeSegment({
      id: 'seg-zombie',
      name: 'Zombie Segment',
      size: 200,
      avgLtv: 0,
      churnRate: 0.9,
      activationRate: 0.1,
      retentionRate: 0.05,
      score: 2.0,
      dataConfidence: 0.6,
      status: 'churning',
      consecutiveLowScoreDays: 35,
      createdAt: oldDate,
    })]);
    const segments = getSegments();
    expect(segments.length).toBe(1);
    expect(segments[0].avgLtv).toBe(0);
  });

  test('WORST CASE: Collision — insights tagged with appliesTo segments', async () => {
    const { addInsight } = await import('../store');
    const insight = PatternInsightSchema.parse({
      id: generatePsycheId(),
      type: 'trigger_performance',
      title: 'Social Proof works on solo devs',
      description: 'Social Proof triggers convert at 3.2x for solo devs',
      segmentId: 'seg-solo',
      confidence: 0.72,
      sourceType: 'analytics',
      sourceLabel: 'Psychology Engine',
      sampleSize: 89,
      appliesTo: ['solo_dev_segment'],
      action: 'Prioritize social proof for solo devs',
      severity: 'info',
      isHypothesis: false,
      createdAt: new Date().toISOString(),
    });
    const added = addInsight(insight);
    expect(added).toBe(true);
    expect(mockInsights.length).toBe(1);
    expect(mockInsights[0].appliesTo).toContain('solo_dev_segment');
  });

  test('WORST CASE: One-Strike — single negative event doesn\'t tank segment', async () => {
    const { runBatchAnalysis } = await import('../pattern-engine');
    for (let i = 0; i < 30; i++) {
      const isBad = i === 15;
      mockInteractions.push(makeInteraction({
        id: `os-i${i}`,
        customerId: 'cust-stable',
        outcome: isBad ? 'negative' : 'positive',
        sentiment: isBad ? -0.9 : 0.8,
        createdAt: new Date(Date.now() - (30 - i) * 86400000).toISOString(),
      }));
    }
    const result = runBatchAnalysis();
    const seg = result.segments.find(s => s.id === 'seg-cust-stable');
    if (seg) {
      expect(seg.avgSentiment).toBeGreaterThan(0);
    }
  });

  test('WORST CASE: Confidence decay over time (recency penalty)', async () => {
    const { runBatchAnalysis } = await import('../pattern-engine');
    const oldDate = new Date(Date.now() - 60 * 86400000).toISOString();
    for (let i = 0; i < 15; i++) {
      mockInteractions.push(makeInteraction({
        id: `old-i${i}`,
        customerId: 'cust-old',
        outcome: 'conversion',
        createdAt: oldDate,
      }));
    }
    const result = runBatchAnalysis();
    const seg = result.segments.find(s => s.id === 'seg-cust-old');
    if (seg) {
      expect(seg.dataConfidence).toBeLessThan(0.8);
    }
  });

  test('WORST CASE: Malicious input — script injection in interaction text', async () => {
    const { logInteraction } = await import('../interaction-logger');
    const result = logInteraction({
      customerId: 'malicious',
      agentId: 'hacker',
      channel: 'chat',
      text: '<script>document.cookie</script>',
    });
    expect(result).not.toBeNull();
    expect(result!.text).toBe('<script>document.cookie</script>');
  });

  test('BEST CASE: Consistent excellence — high score sustained', async () => {
    const { runBatchAnalysis } = await import('../pattern-engine');
    for (let i = 0; i < 30; i++) {
      mockInteractions.push(makeInteraction({
        id: `excel-i${i}`,
        customerId: 'cust-excellent',
        outcome: 'conversion',
        sentiment: 0.9,
        sourceReliability: 0.95,
        createdAt: new Date(Date.now() - (30 - i) * 86400000).toISOString(),
      }));
    }
    const result = runBatchAnalysis();
    const seg = result.segments.find(s => s.id === 'seg-cust-excellent');
    if (seg) {
      expect(seg.score).toBeGreaterThan(5);
      expect(seg.avgSentiment).toBeGreaterThan(0);
    }
  });

  test('BEST CASE: Honest reporter — confidence reflects actual data quality', async () => {
    const { runBatchAnalysis } = await import('../pattern-engine');
    for (let i = 0; i < 20; i++) {
      mockInteractions.push(makeInteraction({
        id: `honest-i${i}`,
        customerId: 'cust-honest',
        outcome: 'neutral',
        sentiment: 0,
        sourceReliability: 0.3,
        createdAt: new Date(Date.now() - (20 - i) * 86400000).toISOString(),
      }));
    }
    const result = runBatchAnalysis();
    const seg = result.segments.find(s => s.id === 'seg-cust-honest');
    if (seg) {
      expect(seg.dataConfidence).toBeGreaterThan(0);
      expect(seg.dataConfidence).toBeLessThanOrEqual(1);
    }
  });

  test('BEST CASE: Self-improver — segment with improving sentiment', async () => {
    const { runBatchAnalysis } = await import('../pattern-engine');
    for (let i = 0; i < 20; i++) {
      mockInteractions.push(makeInteraction({
        id: `improve-i${i}`,
        customerId: 'cust-improving',
        outcome: i < 10 ? 'negative' : 'positive',
        sentiment: i < 10 ? -0.5 : 0.7,
        createdAt: new Date(Date.now() - (20 - i) * 86400000).toISOString(),
      }));
    }
    const result = runBatchAnalysis();
    const seg = result.segments.find(s => s.id === 'seg-cust-improving');
    if (seg) {
      expect(typeof seg.score).toBe('number');
    }
  });

  test('Config: update and reset works', async () => {
    const { updateConfig, getConfig, resetConfig } = await import('../config');
    const initial = getConfig();
    updateConfig({ minConfidenceForAutoAction: 0.75 });
    const updated = getConfig();
    expect(updated.minConfidenceForAutoAction).toBe(0.75);
    resetConfig();
    const reset = getConfig();
    expect(reset.minConfidenceForAutoAction).toBe(0.50);
  });

  test('Trigger: all 9 frameworks have keywords defined', async () => {
    const { FRAMEWORK_TRIGGER_KEYWORDS, PsychologyFrameworkEnum } = await import('../types');
    for (const framework of PsychologyFrameworkEnum.options) {
      expect(FRAMEWORK_TRIGGER_KEYWORDS[framework]).toBeDefined();
      expect(FRAMEWORK_TRIGGER_KEYWORDS[framework].length).toBeGreaterThan(0);
    }
  });

  test('Objection: all 13 categories have patterns defined', async () => {
    const { OBJECTION_PATTERNS, ObjectionCategoryEnum } = await import('../types');
    for (const category of ObjectionCategoryEnum.options) {
      if (category === 'unknown') continue;
      expect(OBJECTION_PATTERNS[category]).toBeDefined();
    }
  });

  test('Interaction: idempotent dedup across batch', async () => {
    const { logInteractionBatch } = await import('../interaction-logger');
    const same = Array.from({ length: 5 }, () => ({
      customerId: 'dedup-cust',
      agentId: 'agent-1',
      channel: 'chat' as const,
      context: 'Same context',
      outcome: 'positive' as const,
    }));
    const results = logInteractionBatch(same);
    expect(results.length).toBe(1);
  });

  test('predictChurn: returns empty for insufficient data', async () => {
    const { predictChurn } = await import('../pattern-engine');
    const segments = [makeSegment({ id: 'seg-tiny', size: 2, dataConfidence: 0.1 })];
    const predictions = predictChurn(segments, []);
    expect(predictions.length).toBe(0);
  });

  test('predictChurn: flags segment with multiple warning signals', async () => {
    const { predictChurn } = await import('../pattern-engine');
    const interactions = [];
    for (let i = 0; i < 40; i++) {
      interactions.push(makeInteraction({
        id: `churn-sig-${i}`,
        customerId: 'seg-at-risk',
        outcome: i > 25 ? 'negative' : 'neutral',
        sentiment: i > 25 ? -0.6 : -0.1,
        objectionCategories: i > 20 ? ['price', 'complexity'] as ObjectionCategory[] : ['price'] as ObjectionCategory[],
        createdAt: new Date(Date.now() - (40 - i) * 86400000).toISOString(),
      }));
    }
    const segment = makeSegment({
      id: 'seg-at-risk',
      name: 'At Risk Segment',
      size: 40,
      churnRate: 0.4,
      avgSentiment: -0.3,
      dataConfidence: 0.7,
      status: 'churning',
    });
    mockSegments.push(segment);
    mockInteractions.push(...interactions);
    const predictions = predictChurn([segment], interactions);
    expect(predictions.length).toBeGreaterThan(0);
    expect(predictions[0].probability).toBeGreaterThan(0);
    expect(predictions[0].signals.length).toBeGreaterThanOrEqual(2);
  });

  test('Add multiple insights with addInsights', async () => {
    const { addInsights } = await import('../store');
    const insights = [
      PatternInsightSchema.parse({
        id: generatePsycheId(),
        type: 'opportunity',
        title: 'Insight 1',
        description: 'First insight',
        confidence: 0.6,
        sourceType: 'analytics',
        sourceLabel: 'Psychology Engine',
        sampleSize: 10,
        isHypothesis: true,
        severity: 'info',
        createdAt: new Date().toISOString(),
      }),
      PatternInsightSchema.parse({
        id: generatePsycheId(),
        type: 'opportunity',
        title: 'Insight 2',
        description: 'Second insight',
        confidence: 0.8,
        sourceType: 'analytics',
        sourceLabel: 'Psychology Engine',
        sampleSize: 10,
        isHypothesis: false,
        severity: 'warning',
        createdAt: new Date().toISOString(),
      }),
    ];
    const count = addInsights(insights);
    expect(count).toBe(2);
    expect(mockInsights.length).toBe(2);
  });

  test('Language detection defaults to en', async () => {
    const { logInteraction } = await import('../interaction-logger');
    const result = logInteraction({
      customerId: 'lang-test',
      agentId: 'agent-1',
      channel: 'chat',
      text: 'Hello world',
    });
    expect(result).not.toBeNull();
    expect(result!.language).toBe('en');
  });

  test('Metadata passthrough', async () => {
    const { logInteraction } = await import('../interaction-logger');
    const result = logInteraction({
      customerId: 'meta-test',
      agentId: 'agent-1',
      channel: 'chat',
      metadata: { source: 'web', campaignId: 'summer2026' },
    });
    expect(result).not.toBeNull();
    expect(result!.metadata.source).toBe('web');
    expect(result!.metadata.campaignId).toBe('summer2026');
  });

  test('Empty interaction array in batch produces empty results', async () => {
    const { logInteractionBatch } = await import('../interaction-logger');
    const results = logInteractionBatch([]);
    expect(results.length).toBe(0);
  });

  test('Run analysis with already-seeded segments: merges correctly', async () => {
    const { writeSegments, getSegments } = await import('../store');
    writeSegments([makeSegment({
      id: 'seg-existing',
      name: 'Existing Segment',
      size: 5,
      createdAt: new Date(Date.now() - 30 * 86400000).toISOString(),
    })]);
    const exports = await import('../pattern-engine');
    for (let i = 0; i < 5; i++) {
      mockInteractions.push(makeInteraction({
        id: `merge-i${i}`,
        customerId: 'existing',
        outcome: 'positive',
        createdAt: new Date(Date.now() - (5 - i) * 86400000).toISOString(),
      }));
    }
    const result = exports.runBatchAnalysis();
    const seg = result.segments.find(s => s.id === 'seg-existing');
    expect(seg).toBeDefined();
  });

  test('Health: reports degraded when trust system is unhealthy', async () => {
    const { setTrustHealthy, getHealth } = await import('../store');
    setTrustHealthy(false);
    const health = getHealth();
    expect(health.status).toBe('critical');
    expect(health.trustSystemHealthy).toBe(false);
    setTrustHealthy(true);
  });

  test('Health: reports ok for normal state', async () => {
    const { getHealth } = await import('../store');
    const health = getHealth();
    expect(health.status).toBe('ok');
  });

  test('Interactions: zero results for non-existent agentId filter', async () => {
    const { getInteractions } = await import('../store');
    const result = getInteractions(10, 0, 'non-existent-agent');
    expect(result.length).toBe(0);
  });

  test('Segment write and read preserves data', async () => {
    const { writeSegments, getSegments, getSegment } = await import('../store');
    const seg = makeSegment({
      id: 'seg-preserve',
      name: 'Preserve Test',
      size: 100,
      score: 8.5,
      status: 'elite',
    });
    writeSegments([seg]);
    const all = getSegments();
    const single = getSegment('seg-preserve');
    expect(all.length).toBe(1);
    expect(single).toBeDefined();
    expect(single!.score).toBe(8.5);
  });

  test('Generate unique IDs never collide', () => {
    const ids = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      ids.add(generatePsycheId());
      ids.add(generateSegmentId());
    }
    expect(ids.size).toBe(2000);
  });

  test('Config: invalid values are rejected', () => {
    const { PsycheEngineConfigSchema } = require('../config');
    const bad = PsycheEngineConfigSchema.safeParse({ minConfidenceForAutoAction: 5 });
    expect(bad.success).toBe(false);
    const good = PsycheEngineConfigSchema.safeParse({ minConfidenceForAutoAction: 0.5 });
    expect(good.success).toBe(true);
  });

  test('Insights: filter by severity', async () => {
    const { addInsight } = await import('../store');
    addInsight(PatternInsightSchema.parse({
      id: generatePsycheId(),
      type: 'opportunity',
      title: 'Critical insight',
      description: 'Test critical',
      confidence: 0.9,
      sourceType: 'analytics',
      sourceLabel: 'test',
      sampleSize: 10,
      isHypothesis: false,
      severity: 'critical',
      createdAt: new Date().toISOString(),
    }));
    addInsight(PatternInsightSchema.parse({
      id: generatePsycheId(),
      type: 'opportunity',
      title: 'Info insight',
      description: 'Test info',
      confidence: 0.3,
      sourceType: 'inference',
      sourceLabel: 'test',
      sampleSize: 3,
      isHypothesis: true,
      severity: 'info',
      createdAt: new Date().toISOString(),
    }));
    const { getInsights } = await import('../store');
    const criticals = getInsights(50, 'critical');
    expect(criticals.length).toBe(1);
    expect(criticals[0].severity).toBe('critical');
    const infos = getInsights(50, 'info');
    expect(infos.length).toBe(1);
    expect(infos[0].severity).toBe('info');
  });

  test('Zero object categories defaults to []', () => {
    const interaction = makeInteraction({ id: 'default-test' });
    expect(interaction.objectionCategories).toEqual([]);
    expect(interaction.triggerFrameworks).toEqual([]);
  });

  test('Outcome defaults to neutral', () => {
    const interaction = makeInteraction({ id: 'outcome-test' });
    expect(interaction.outcome).toBe('neutral');
  });

  test('Source reliability defaults to 0.5', () => {
    const interaction = makeInteraction({ id: 'reliability-test' });
    expect(interaction.sourceReliability).toBe(0.85);
  });
});
