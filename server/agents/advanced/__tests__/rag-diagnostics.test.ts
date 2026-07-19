import { describe, it, expect, beforeEach } from 'bun:test';
import {
  FailureTypeEnum, SeverityEnum,
  RagDiagnosticsConfigSchema, DiagnosticEventSchema,
  DiagnosticsStatsSchema, DiagnosticsHealthSchema,
  PatternStatsSchema, MonitorInputSchema, RemediateInputSchema, RemediateOutputSchema,
  FAILURE_TYPE_LABELS,
  RagDiagnosticsEngine, ragDiagnostics,
} from '../rag-diagnostics';
import type { RagResult } from '../rag-patterns';

// ============================================================
// Mock helpers
// ============================================================

const mockRagResult = (overrides?: Partial<RagResult>): RagResult => {
  const base: RagResult = {
    results: [],
    totalResults: 0,
    queryTimeMs: 10,
    patternName: 'test-pattern',
    searchMethod: 'vector',
    metadata: {},
    iterations: 1,
    subQueries: [],
  };
  return { ...base, ...overrides, results: overrides?.results ?? base.results } as RagResult;
};

const makeResultWithScore = (scores: number[]): RagResult => {
  const results = scores.map((score) => ({
    entry: {
      id: `entry-${Math.random().toString(36).slice(2, 8)}`,
      category: 'business' as const,
      title: 'Test',
      content: 'Test content',
      sourceAgent: 'test',
      sourceAgentTrustLevel: 3,
      sourceAgentScore: 6,
      tags: ['test'],
      accessLevel: 'public' as const,
      confidence: 0.5,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      accessedCount: 0,
      lastAccessedAt: null,
      archived: false,
    },
    relevanceScore: score,
    matchExplanation: 'Mock match',
    searchMethod: 'vector' as const,
  }));
  return mockRagResult({ results, totalResults: results.length });
};

// ============================================================
// Schema Tests
// ============================================================

describe('FailureTypeEnum', () => {
  it('accepts all failure types', () => {
    const types = ['zero_recall', 'low_similarity', 'quality_degradation', 'high_latency', 'routing_error', 'convergence_failure', 'dead_chunk'] as const;
    for (const t of types) {
      expect(FailureTypeEnum.parse(t)).toBe(t);
    }
  });

  it('rejects invalid failure types', () => {
    expect(() => FailureTypeEnum.parse('invalid')).toThrow();
  });
});

describe('FAILURE_TYPE_LABELS', () => {
  it('has labels for all failure types', () => {
    const types = ['zero_recall', 'low_similarity', 'quality_degradation', 'high_latency', 'routing_error', 'convergence_failure', 'dead_chunk'] as const;
    for (const key of types) {
      expect(FAILURE_TYPE_LABELS[key]).toBeTruthy();
    }
  });
});

describe('RagDiagnosticsConfigSchema', () => {
  it('applies defaults for empty config', () => {
    const cfg = RagDiagnosticsConfigSchema.parse({});
    expect(cfg.enabled).toBe(false);
    expect(cfg.maxEvents).toBe(500);
    expect(cfg.lowScoreThreshold).toBe(0.3);
    expect(cfg.latencyThresholdMs).toBe(5000);
    expect(cfg.cooldownMs).toBe(60000);
    expect(cfg.maxRemediationAttempts).toBe(3);
  });

  it('accepts partial overrides', () => {
    const cfg = RagDiagnosticsConfigSchema.parse({ enabled: true, maxEvents: 100 });
    expect(cfg.enabled).toBe(true);
    expect(cfg.maxEvents).toBe(100);
  });

  it('rejects invalid values', () => {
    expect(() => RagDiagnosticsConfigSchema.parse({ maxEvents: 5 })).toThrow();
    expect(() => RagDiagnosticsConfigSchema.parse({ lowScoreThreshold: 2 })).toThrow();
  });
});

describe('DiagnosticEventSchema', () => {
  const validEvent = {
    id: 'diag_1',
    patternName: 'hyde',
    failureType: 'zero_recall',
    severity: 'critical',
    message: 'Zero recall detected',
    query: 'test query',
    timestamp: new Date().toISOString(),
  };

  it('parses a valid event', () => {
    const event = DiagnosticEventSchema.parse(validEvent);
    expect(event.id).toBe('diag_1');
    expect(event.acknowledged).toBe(false);
    expect(event.avgScore).toBe(0);
    expect(event.latencyMs).toBe(0);
  });

  it('rejects invalid severity', () => {
    expect(() => DiagnosticEventSchema.parse({ ...validEvent, severity: 'unknown' })).toThrow();
  });
});

describe('DiagnosticsStatsSchema', () => {
  it('parses valid stats', () => {
    const stats = DiagnosticsStatsSchema.parse({
      totalEvents: 10, unacknowledged: 3, critical: 1, warning: 1, info: 1,
      patternsTracked: 5, patternsWithFailures: 2, remediationsSuggested: 1, lastCheckAt: null,
    });
    expect(stats.totalEvents).toBe(10);
  });
});

describe('DiagnosticsHealthSchema', () => {
  it('parses valid health', () => {
    const health = DiagnosticsHealthSchema.parse({ status: 'healthy', eventsStored: 0, maxEvents: 500, enabled: false, uptimeMs: 100 });
    expect(health.status).toBe('healthy');
  });
});

describe('MonitorInputSchema / RemediateInputSchema', () => {
  it('parses valid monitor input', () => {
    const input = MonitorInputSchema.parse({ patternName: 'hyde', context: {} });
    expect(input.patternName).toBe('hyde');
  });

  it('parses valid remediate input', () => {
    const input = RemediateInputSchema.parse({ query: 'test', failedPatternName: 'hyde' });
    expect(input.query).toBe('test');
  });
});

describe('RemediateOutputSchema', () => {
  it('parses valid output', () => {
    const out = RemediateOutputSchema.parse({ recommendedPattern: 'hyde', alternativePatterns: [], confidence: 0.7, reason: 'test' });
    expect(out.confidence).toBe(0.7);
  });
});

// ============================================================
// Engine Tests
// ============================================================

describe('RagDiagnosticsEngine', () => {
  let engine: RagDiagnosticsEngine;

  beforeEach(() => {
    engine = new RagDiagnosticsEngine({ enabled: true, maxEvents: 100 });
  });

  describe('initialization', () => {
    it('creates with default config', () => {
      const e = new RagDiagnosticsEngine();
      expect(e.getConfig().enabled).toBe(false);
    });

    it('creates with custom config', () => {
      expect(engine.getConfig().enabled).toBe(true);
      expect(engine.getConfig().maxEvents).toBe(100);
    });

    it('updateConfig merges correctly', () => {
      engine.updateConfig({ enabled: false, maxEvents: 50 });
      expect(engine.getConfig().enabled).toBe(false);
      expect(engine.getConfig().maxEvents).toBe(50);
      expect(engine.getConfig().lowScoreThreshold).toBe(0.3);
    });
  });

  describe('check() with disabled engine', () => {
    it('returns no events when disabled', () => {
      const e = new RagDiagnosticsEngine({ enabled: false });
      const result = mockRagResult({ totalResults: 0, results: [] });
      const events = e.check('test', result, 'query');
      expect(events).toHaveLength(0);
    });
  });

  // ── Detector Tests ────────────────────────────────────────

  describe('zero_recall detector', () => {
    it('detects zero recall when all results are empty', () => {
      const result = mockRagResult({ totalResults: 0, results: [] });
      const events = engine.check('test-pattern', result, 'test query');
      expect(events.some(e => e.failureType === 'zero_recall')).toBe(true);
      expect(events.find(e => e.failureType === 'zero_recall')?.severity).toBe('critical');
    });

    it('does not fire when results exist', () => {
      const result = makeResultWithScore([0.8]);
      const events = engine.check('test-pattern', result, 'test query');
      expect(events.some(e => e.failureType === 'zero_recall')).toBe(false);
    });
  });

  describe('low_similarity detector', () => {
    it('detects low similarity below threshold', () => {
      const result = makeResultWithScore([0.1, 0.2]);
      const events = engine.check('test-pattern', result, 'test query');
      expect(events.some(e => e.failureType === 'low_similarity')).toBe(true);
    });

    it('does not fire when scores are adequate', () => {
      const result = makeResultWithScore([0.8, 0.9]);
      const events = engine.check('test-pattern', result, 'test query');
      expect(events.some(e => e.failureType === 'low_similarity')).toBe(false);
    });

    it('does not fire on empty results', () => {
      const result = mockRagResult({ results: [], totalResults: 0 });
      const events = engine.check('test-pattern', result, 'test query');
      expect(events.some(e => e.failureType === 'low_similarity')).toBe(false);
    });
  });

  describe('quality_degradation detector', () => {
    it('detects degradation when score drops significantly', () => {
      const r1 = makeResultWithScore([0.9, 0.85]);
      engine.check('degraded-pattern', r1, 'query');
      const r2 = makeResultWithScore([0.1, 0.15]);
      const events = engine.check('degraded-pattern', r2, 'query');
      expect(events.some(e => e.failureType === 'quality_degradation')).toBe(true);
    });

    it('does not fire on first few executions', () => {
      const result = makeResultWithScore([0.1]);
      const events = engine.check('new-pattern', result, 'query');
      expect(events.some(e => e.failureType === 'quality_degradation')).toBe(false);
    });

    it('does not fire when quality is stable', () => {
      for (let i = 0; i < 5; i++) {
        const r = makeResultWithScore([0.8, 0.85]);
        engine.check('stable-pattern', r, 'query');
      }
      const events = engine.check('stable-pattern', makeResultWithScore([0.75, 0.8]), 'query');
      expect(events.some(e => e.failureType === 'quality_degradation')).toBe(false);
    });
  });

  describe('high_latency detector', () => {
    it('detects latency above threshold', () => {
      const result = mockRagResult({ queryTimeMs: 6000 });
      const events = engine.check('test-pattern', result, 'query');
      expect(events.some(e => e.failureType === 'high_latency')).toBe(true);
      expect(events.find(e => e.failureType === 'high_latency')?.severity).toBe('warning');
    });

    it('does not fire for acceptable latency', () => {
      const result = mockRagResult({ queryTimeMs: 100 });
      const events = engine.check('test-pattern', result, 'query');
      expect(events.some(e => e.failureType === 'high_latency')).toBe(false);
    });
  });

  describe('routing_error detector', () => {
    it('detects routing errors when results are empty', () => {
      const result = mockRagResult({ results: [], totalResults: 0 });
      const events = engine.check('test-pattern', result, 'query');
      expect(events.some(e => e.failureType === 'routing_error')).toBe(true);
    });

    it('does not fire when results exist', () => {
      const result = makeResultWithScore([0.8]);
      const events = engine.check('test-pattern', result, 'query');
      expect(events.some(e => e.failureType === 'routing_error')).toBe(false);
    });
  });

  describe('convergence_failure detector', () => {
    it('detects convergence failure with many iterations and low scores', () => {
      const result = mockRagResult({ iterations: 5, results: [], totalResults: 0 });
      const events = engine.check('test-pattern', result, 'query');
      expect(events.some(e => e.failureType === 'convergence_failure')).toBe(true);
    });

    it('does not fire for single-iteration patterns', () => {
      const result = mockRagResult({ iterations: 1 });
      const events = engine.check('test-pattern', result, 'query');
      expect(events.some(e => e.failureType === 'convergence_failure')).toBe(false);
    });

    it('does not fire when convergence is successful', () => {
      const result = makeResultWithScore([0.9, 0.95]);
      const resultWithIterations: RagResult = { ...result, iterations: 3 };
      const events = engine.check('test-pattern', resultWithIterations, 'query');
      expect(events.some(e => e.failureType === 'convergence_failure')).toBe(false);
    });
  });

  describe('dead_chunk detector', () => {
    it('fires for near-zero relevance results', () => {
      const result = mockRagResult({
        results: [
          {
            entry: {
              id: 'dead-chunk-1',
              category: 'business' as const,
              title: 'Dead',
              content: 'Dead chunk',
              sourceAgent: 'test',
              sourceAgentTrustLevel: 3,
              sourceAgentScore: 6,
              tags: [],
              accessLevel: 'public' as const,
              confidence: 0.5,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              accessedCount: 0,
              lastAccessedAt: null,
              archived: false,
            },
            relevanceScore: 0.01,
            matchExplanation: 'low',
            searchMethod: 'vector' as const,
          },
        ],
        totalResults: 1,
      });
      const events = engine.check('test-pattern', result, 'query');
      expect(events.some(e => e.failureType === 'dead_chunk')).toBe(true);
    });

    it('does not fire for relevant results', () => {
      const result = makeResultWithScore([0.8, 0.9]);
      const events = engine.check('test-pattern', result, 'query');
      expect(events.some(e => e.failureType === 'dead_chunk')).toBe(false);
    });
  });

  // ── Cooldown Tests ────────────────────────────────────────

  describe('cooldown', () => {
    it('respects cooldown between same failure type', () => {
      engine = new RagDiagnosticsEngine({ enabled: true, cooldownMs: 500000, maxEvents: 100 });
      const result = mockRagResult({ totalResults: 0, results: [] });
      const first = engine.check('pattern-a', result, 'query');
      expect(first.some(e => e.failureType === 'zero_recall')).toBe(true);
      const second = engine.check('pattern-a', result, 'query');
      expect(second.some(e => e.failureType === 'zero_recall')).toBe(false);
    });

    it('allows different failure types for same pattern', () => {
      const result1 = mockRagResult({ totalResults: 0, results: [], queryTimeMs: 100 });
      engine.check('pattern-b', result1, 'query');
      const result2 = mockRagResult({ totalResults: 0, results: [], queryTimeMs: 6000 });
      const second = engine.check('pattern-b', result2, 'query');
      expect(second.some(e => e.failureType === 'high_latency')).toBe(true);
    });
  });

  // ── CRUD Tests ────────────────────────────────────────────

  describe('getEvents', () => {
    it('filters by pattern name', () => {
      makeResultWithScore([0.8]);
      engine.check('p1', mockRagResult({ totalResults: 0, results: [] }), 'q1');
      engine.check('p2', mockRagResult({ totalResults: 0, results: [] }), 'q2');
      const p1Events = engine.getEvents({ patternName: 'p1' });
      expect(p1Events.every(e => e.patternName === 'p1')).toBe(true);
    });

    it('filters by severity', () => {
      engine.check('test', mockRagResult({ totalResults: 0, results: [] }), 'q');
      engine.check('test', mockRagResult({ totalResults: 0, results: [], queryTimeMs: 6000 }), 'q');
      const critical = engine.getEvents({ severity: 'critical' });
      expect(critical.every(e => e.severity === 'critical')).toBe(true);
    });

    it('limits results', () => {
      for (let i = 0; i < 10; i++) {
        engine.check(`p${i}`, mockRagResult({ totalResults: 0, results: [] }), 'q');
      }
      expect(engine.getEvents({ limit: 3 })).toHaveLength(3);
    });

    it('sorts newest first', () => {
      engine.check('p1', mockRagResult({ totalResults: 0, results: [] }), 'q1');
      const firstTime = Date.now();
      engine.check('p2', mockRagResult({ totalResults: 0, results: [] }), 'q2');
      const events = engine.getEvents({ limit: 2 });
      expect(new Date(events[0].timestamp).getTime()).toBeGreaterThanOrEqual(firstTime);
    });
  });

  describe('acknowledge', () => {
    it('marks event as acknowledged', () => {
      const result = mockRagResult({ totalResults: 0, results: [] });
      const events = engine.check('test', result, 'q');
      const id = events[0].id;
      expect(engine.acknowledge(id, 'boss')).toBe(true);
      const updated = engine.getEvents({ patternName: 'test' });
      expect(updated[0].acknowledged).toBe(true);
      expect(updated[0].acknowledgedBy).toBe('boss');
    });

    it('returns false for non-existent event', () => {
      expect(engine.acknowledge('nonexistent')).toBe(false);
    });
  });

  describe('clearResolved', () => {
    it('removes acknowledged events', () => {
      engine.check('test', mockRagResult({ totalResults: 0, results: [] }), 'q');
      const events = engine.getEvents();
      events.forEach(e => engine.acknowledge(e.id));
      const cleared = engine.clearResolved();
      expect(cleared).toBe(events.length);
      expect(engine.getEvents()).toHaveLength(0);
    });
  });

  // ── Pattern Stats ─────────────────────────────────────────

  describe('getPatternStats', () => {
    it('tracks execution count', () => {
      for (let i = 0; i < 5; i++) {
        engine.check('tracked-pattern', makeResultWithScore([0.5]), 'q');
      }
      const stats = engine.getPatternStats('tracked-pattern');
      expect(stats).toHaveLength(1);
      expect(stats[0].totalExecutions).toBe(5);
    });

    it('tracks failure count', () => {
      const noCooldown = new RagDiagnosticsEngine({ enabled: true, cooldownMs: 0, maxEvents: 100 });
      const failResult = mockRagResult({ totalResults: 0, results: [] });
      for (let i = 0; i < 3; i++) {
        noCooldown.check('failing-pattern', failResult, 'q');
      }
      const stats = noCooldown.getPatternStats('failing-pattern');
      expect(stats[0].totalFailures).toBe(3);
    });

    it('returns all stats when no name given', () => {
      engine.check('pa', mockRagResult({ totalResults: 0, results: [] }), 'q');
      engine.check('pb', makeResultWithScore([0.5]), 'q');
      expect(engine.getPatternStats().length).toBeGreaterThanOrEqual(2);
    });
  });

  // ── Stats / Health ────────────────────────────────────────

  describe('getStats', () => {
    it('returns correct stats after events', () => {
      engine.check('test-1', mockRagResult({ totalResults: 0, results: [] }), 'q');
      engine.check('test-2', mockRagResult({ totalResults: 0, results: [] }), 'q');
      const stats = engine.getStats();
      expect(stats.totalEvents).toBeGreaterThanOrEqual(2);
      expect(stats.critical).toBeGreaterThanOrEqual(2);
      expect(stats.patternsTracked).toBeGreaterThanOrEqual(2);
    });

    it('returns zeroed stats for fresh engine', () => {
      const fresh = new RagDiagnosticsEngine({ enabled: true });
      const stats = fresh.getStats();
      expect(stats.totalEvents).toBe(0);
      expect(stats.unacknowledged).toBe(0);
    });
  });

  describe('health', () => {
    it('returns healthy when event count is low', () => {
      const h = engine.health();
      expect(h.status).toBe('healthy');
    });

    it('returns degraded when capacity is strained', () => {
      const small = new RagDiagnosticsEngine({ enabled: true, maxEvents: 10 });
      for (let i = 0; i < 4; i++) {
        small.check(`p${i}`, mockRagResult({ totalResults: 0, results: [] }), 'q');
      }
      expect(small.health().status).toBe('degraded');
    });
  });

  // ── Export / Import ───────────────────────────────────────

  describe('exportData / importData', () => {
    it('exports and re-imports events correctly', () => {
      engine.check('export-pattern', mockRagResult({ totalResults: 0, results: [] }), 'q');
      const before = engine.getEvents().length;
      expect(before).toBeGreaterThan(0);

      const data = engine.exportData();
      const fresh = new RagDiagnosticsEngine({ enabled: true });
      const count = fresh.importData(data);
      expect(count).toBe(data.events.length);
      expect(fresh.getEvents().length).toBe(before);
    });

    it('import handles config correctly', () => {
      engine.check('p1', mockRagResult({ totalResults: 0, results: [] }), 'q');
      const data = engine.exportData();
      const fresh = new RagDiagnosticsEngine({ enabled: true, maxEvents: 50 });
      fresh.importData({ events: data.events });
      expect(fresh.getConfig().maxEvents).toBe(50);
    });

    it('importData returns count of successfully imported', () => {
      const fresh = new RagDiagnosticsEngine({ enabled: true });
      const count = fresh.importData({
        events: [
          {
            id: 'imported-1', patternName: 'hp', failureType: 'zero_recall' as const, severity: 'critical' as const,
            message: 'test', query: 'q', avgScore: 0, latencyMs: 0, metadata: {},
            timestamp: new Date().toISOString(), acknowledged: false,
          },
          {
            id: 'imported-2', patternName: 'hp', failureType: 'low_similarity' as const, severity: 'warning' as const,
            message: 'test', query: 'q', avgScore: 0, latencyMs: 0, metadata: {},
            timestamp: new Date().toISOString(), acknowledged: false,
          },
        ],
      });
      expect(count).toBe(2);
    });

    it('importData respects maxEvents cap', () => {
      const small = new RagDiagnosticsEngine({ enabled: true, maxEvents: 10 });
      const events = Array.from({ length: 15 }, (_, i) => ({
        id: `overflow-${i}`, patternName: 'p', failureType: 'zero_recall' as const, severity: 'critical' as const,
        message: 'test', query: 'q', avgScore: 0, latencyMs: 0, metadata: {},
        timestamp: new Date().toISOString(), acknowledged: false,
      }));
      small.importData({ events });
      expect(small.health().eventsStored).toBeLessThanOrEqual(10);
    });
  });

  // ── Auto-Remediation ──────────────────────────────────────

  describe('autoRemediate', () => {
    it('returns a recommended pattern for a failed query', () => {
      const result = engine.autoRemediate('test query', 'non-existent-pattern');
      expect(result.recommendedPattern).toBeTruthy();
      expect(result.confidence).toBeGreaterThanOrEqual(0);
      expect(result.reason).toBeTruthy();
    });

    it('respects max remediation attempts', () => {
      const limited = new RagDiagnosticsEngine({ enabled: true, maxRemediationAttempts: 2 });
      for (let i = 0; i < 3; i++) {
        limited.autoRemediate('q', 'some-pattern');
      }
      const result = limited.autoRemediate('q', 'some-pattern');
      expect(result.confidence).toBe(0);
      expect(result.reason).toContain('Max remediation');
    });
  });

  // ── Edge Cases ────────────────────────────────────────────

  describe('edge cases', () => {
    it('handles empty queries gracefully', () => {
      const result = mockRagResult({ totalResults: 0, results: [], queryTimeMs: 0 });
      const events = engine.check('test', result, '');
      expect(events.length).toBeGreaterThanOrEqual(1);
    });

    it('handles extremely high latency', () => {
      const result = mockRagResult({ queryTimeMs: 999999 });
      const events = engine.check('test', result, 'q');
      expect(events.some(e => e.failureType === 'high_latency')).toBe(true);
    });

    it('handles many rapid checks without crashing', () => {
      for (let i = 0; i < 50; i++) {
        if (i % 2 === 0) {
          engine.check('p1', mockRagResult({ totalResults: 0, results: [] }), 'q1');
        } else {
          engine.check('p2', makeResultWithScore([0.5, 0.6]), 'q2');
        }
      }
      expect(engine.getStats().totalEvents).toBeGreaterThan(0);
      expect(engine.health().status).toBeTruthy();
    });

    it('returns empty events array when no diagnostics have run', () => {
      const fresh = new RagDiagnosticsEngine({ enabled: true });
      expect(fresh.getEvents()).toHaveLength(0);
    });

    it('config update preserves existing events', () => {
      engine.check('test', mockRagResult({ totalResults: 0, results: [] }), 'q');
      engine.updateConfig({ lowScoreThreshold: 0.5 });
      expect(engine.getEvents().length).toBeGreaterThan(0);
    });
  });
});
