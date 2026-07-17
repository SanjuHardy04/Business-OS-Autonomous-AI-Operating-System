import { describe, test, expect } from 'bun:test';

const sampleRecord = (overrides = {}) => ({
  id: 'rec-1',
  agentId: 'ceo-ai',
  taskId: 'task-1',
  eventType: 'complete' as const,
  tokensIn: 500,
  tokensOut: 200,
  cost: 0.015,
  latencyMs: 2500,
  success: true,
  ...overrides,
});

describe('PerfRecordSchema', () => {
  test('validates a complete record', async () => {
    const { PerfRecordSchema } = await import('../analytics');
    const r = PerfRecordSchema.parse(sampleRecord());
    expect(r.id).toBe('rec-1');
    expect(r.agentId).toBe('ceo-ai');
    expect(r.eventType).toBe('complete');
  });

  test('applies defaults', async () => {
    const { PerfRecordSchema } = await import('../analytics');
    const r = PerfRecordSchema.parse({ id: 'r1', agentId: 'a1', taskId: 't1', eventType: 'start' });
    expect(r.tokensIn).toBe(0);
    expect(r.tokensOut).toBe(0);
    expect(r.cost).toBe(0);
    expect(r.latencyMs).toBe(0);
    expect(r.success).toBe(true);
    expect(r.errorMessage).toBe('');
    expect(r.metadata).toEqual({});
  });

  test('rejects empty id', async () => {
    const { PerfRecordSchema } = await import('../analytics');
    expect(() => PerfRecordSchema.parse({ id: '', agentId: 'a1', taskId: 't1', eventType: 'start' })).toThrow();
  });

  test('rejects invalid eventType', async () => {
    const { PerfRecordSchema } = await import('../analytics');
    expect(() => PerfRecordSchema.parse({ id: 'r1', agentId: 'a1', taskId: 't1', eventType: 'invalid' })).toThrow();
  });

  test('rejects negative cost', async () => {
    const { PerfRecordSchema } = await import('../analytics');
    expect(() => PerfRecordSchema.parse({ id: 'r1', agentId: 'a1', taskId: 't1', eventType: 'complete', cost: -1 })).toThrow();
  });
});

describe('MetricWindowSchema', () => {
  test('validates a metric window', async () => {
    const { MetricWindowSchema } = await import('../analytics');
    const w = MetricWindowSchema.parse({
      label: '24hr',
      tasksCompleted: 10,
      tasksFailed: 2,
      totalRuns: 12,
      avgResponseTime: 1500,
      avgCost: 0.01,
      successRate: 83.3,
      errorRate: 0,
    });
    expect(w.label).toBe('24hr');
    expect(w.tasksCompleted).toBe(10);
  });

  test('applies defaults', async () => {
    const { MetricWindowSchema } = await import('../analytics');
    const w = MetricWindowSchema.parse({ label: '5min' });
    expect(w.tasksCompleted).toBe(0);
    expect(w.totalRuns).toBe(0);
    expect(w.successRate).toBe(100);
    expect(w.errorRate).toBe(0);
  });
});

describe('AgentPerformanceAnalytics', () => {
  test('starts empty', async () => {
    const { AgentPerformanceAnalytics } = await import('../analytics');
    const engine = new AgentPerformanceAnalytics();
    expect(engine.getRecords()).toEqual([]);
  });

  test('record adds a performance record', async () => {
    const { AgentPerformanceAnalytics } = await import('../analytics');
    const engine = new AgentPerformanceAnalytics();
    const r = engine.record(sampleRecord());
    expect(r.id).toBe('rec-1');
    expect(r.timestamp).toBeDefined();
    expect(engine.getRecords()).toHaveLength(1);
  });

  test('recordBatch adds multiple records', async () => {
    const { AgentPerformanceAnalytics } = await import('../analytics');
    const engine = new AgentPerformanceAnalytics();
    const records = engine.recordBatch([
      sampleRecord({ id: 'r1', agentId: 'ceo-ai' }),
      sampleRecord({ id: 'r2', agentId: 'cfo-ai' }),
    ]);
    expect(records).toHaveLength(2);
    expect(engine.getRecords()).toHaveLength(2);
  });

  test('getRecords filters by agentId', async () => {
    const { AgentPerformanceAnalytics } = await import('../analytics');
    const engine = new AgentPerformanceAnalytics();
    engine.record(sampleRecord({ id: 'r1', agentId: 'ceo-ai' }));
    engine.record(sampleRecord({ id: 'r2', agentId: 'cfo-ai' }));
    expect(engine.getRecords('ceo-ai')).toHaveLength(1);
    expect(engine.getRecords('cfo-ai')).toHaveLength(1);
    expect(engine.getRecords('nope')).toHaveLength(0);
  });

  test('getAgentMetrics returns all windows', async () => {
    const { AgentPerformanceAnalytics } = await import('../analytics');
    const engine = new AgentPerformanceAnalytics();
    engine.record(sampleRecord({ id: 'r1', agentId: 'ceo-ai', eventType: 'complete', cost: 0.01, latencyMs: 1000 }));
    const metrics = engine.getAgentMetrics('ceo-ai');
    expect(metrics.agentId).toBe('ceo-ai');
    expect(metrics.windows).toHaveLength(5);
    const labels = metrics.windows.map(w => w.label);
    expect(labels).toEqual(['5min', '1hr', '24hr', '7d', 'all']);
  });

  test('getAgentMetrics computes aggregates correctly', async () => {
    const { AgentPerformanceAnalytics } = await import('../analytics');
    const engine = new AgentPerformanceAnalytics();
    engine.record(sampleRecord({ id: 'r1', agentId: 'ceo-ai', eventType: 'complete', cost: 0.01, latencyMs: 1000, tokensIn: 100, tokensOut: 50 }));
    engine.record(sampleRecord({ id: 'r2', agentId: 'ceo-ai', eventType: 'complete', cost: 0.02, latencyMs: 3000, tokensIn: 200, tokensOut: 100 }));
    const all = engine.getAgentMetrics('ceo-ai').windows.find(w => w.label === 'all')!;
    expect(all.tasksCompleted).toBe(2);
    expect(all.tasksFailed).toBe(0);
    expect(all.totalRuns).toBe(2);
    expect(all.totalTokens).toBe(450);
    expect(all.avgCost).toBe(0.015);
    expect(all.avgResponseTime).toBe(2000);
    expect(all.maxCost).toBe(0.02);
    expect(all.minCost).toBe(0.01);
    expect(all.maxLatencyMs).toBe(3000);
    expect(all.minLatencyMs).toBe(1000);
    expect(all.successRate).toBe(100);
  });

  test('getAgentMetrics tracks failures and errors', async () => {
    const { AgentPerformanceAnalytics } = await import('../analytics');
    const engine = new AgentPerformanceAnalytics();
    engine.record(sampleRecord({ id: 'r1', agentId: 'ceo-ai', eventType: 'complete', success: true }));
    engine.record(sampleRecord({ id: 'r2', agentId: 'ceo-ai', eventType: 'fail', success: false }));
    engine.record(sampleRecord({ id: 'r3', agentId: 'ceo-ai', eventType: 'error', success: false, errorMessage: 'Timeout' }));
    const all = engine.getAgentMetrics('ceo-ai').windows.find(w => w.label === 'all')!;
    expect(all.tasksCompleted).toBe(1);
    expect(all.tasksFailed).toBe(1);
    expect(all.tasksErrored).toBe(1);
    expect(all.totalRuns).toBe(3);
    expect(all.successRate).toBeCloseTo(33.33, 1);
    expect(all.errorRate).toBeCloseTo(33.33, 1);
  });

  test('getAgentMetrics returns empty windows for unknown agent', async () => {
    const { AgentPerformanceAnalytics } = await import('../analytics');
    const engine = new AgentPerformanceAnalytics();
    const metrics = engine.getAgentMetrics('ghost');
    expect(metrics.agentId).toBe('ghost');
    expect(metrics.windows).toHaveLength(5);
    for (const w of metrics.windows) {
      expect(w.totalRuns).toBe(0);
    }
  });

  test('getAllMetrics aggregates across all agents', async () => {
    const { AgentPerformanceAnalytics } = await import('../analytics');
    const engine = new AgentPerformanceAnalytics();
    engine.record(sampleRecord({ id: 'r1', agentId: 'ceo-ai' }));
    engine.record(sampleRecord({ id: 'r2', agentId: 'cfo-ai' }));
    engine.record(sampleRecord({ id: 'r3', agentId: 'ceo-ai' }));
    const all = engine.getAllMetrics();
    expect(all).toHaveLength(2);
    const ceo = all.find(m => m.agentId === 'ceo-ai')!;
    expect(ceo.windows.find(w => w.label === 'all')!.totalRuns).toBe(2);
  });

  test('getAllMetrics returns empty array when no records', async () => {
    const { AgentPerformanceAnalytics } = await import('../analytics');
    const engine = new AgentPerformanceAnalytics();
    expect(engine.getAllMetrics()).toEqual([]);
  });

  test('getTimeSeries returns bucketed values', async () => {
    const { AgentPerformanceAnalytics } = await import('../analytics');
    const engine = new AgentPerformanceAnalytics();
    const now = Date.now();
    engine.record(sampleRecord({ id: 'r1', agentId: 'ceo-ai', latencyMs: 1000, timestamp: new Date(now - 120000).toISOString() }));
    engine.record(sampleRecord({ id: 'r2', agentId: 'ceo-ai', latencyMs: 3000, timestamp: new Date(now - 60000).toISOString() }));
    const ts = engine.getTimeSeries('ceo-ai', 'latencyMs', 300000);
    expect(ts.length).toBeGreaterThanOrEqual(1);
    expect(ts[0].value).toBeGreaterThan(0);
    for (const p of ts) {
      expect(p.time).toBeDefined();
      expect(typeof p.value).toBe('number');
    }
  });

  test('getTimeSeries returns empty for unsupported metric', async () => {
    const { AgentPerformanceAnalytics } = await import('../analytics');
    const engine = new AgentPerformanceAnalytics();
    engine.record(sampleRecord({ id: 'r1', agentId: 'ceo-ai' }));
    expect(engine.getTimeSeries('ceo-ai', 'errorMessage')).toEqual([]);
  });

  test('getTimeSeries returns empty for unknown agent', async () => {
    const { AgentPerformanceAnalytics } = await import('../analytics');
    const engine = new AgentPerformanceAnalytics();
    expect(engine.getTimeSeries('ghost', 'latencyMs')).toEqual([]);
  });

  test('getStats returns correct aggregates', async () => {
    const { AgentPerformanceAnalytics } = await import('../analytics');
    const engine = new AgentPerformanceAnalytics();
    engine.record(sampleRecord({ id: 'r1', agentId: 'ceo-ai' }));
    engine.record(sampleRecord({ id: 'r2', agentId: 'cfo-ai' }));
    const stats = engine.getStats();
    expect(stats.totalRecords).toBe(2);
    expect(stats.agentsTracked).toBe(2);
    expect(stats.windowsGenerated).toBe(10);
  });

  test('getHealth returns healthy when records exist', async () => {
    const { AgentPerformanceAnalytics } = await import('../analytics');
    const engine = new AgentPerformanceAnalytics();
    engine.record(sampleRecord());
    const health = engine.getHealth();
    expect(health.status).toBe('healthy');
    expect(health.agentsTracked).toBe(1);
    expect(health.totalRecords).toBe(1);
  });

  test('getHealth returns degraded when no records', async () => {
    const { AgentPerformanceAnalytics } = await import('../analytics');
    const engine = new AgentPerformanceAnalytics();
    const health = engine.getHealth();
    expect(health.status).toBe('degraded');
    expect(health.totalRecords).toBe(0);
  });

  test('exportData returns all records', async () => {
    const { AgentPerformanceAnalytics } = await import('../analytics');
    const engine = new AgentPerformanceAnalytics();
    engine.record(sampleRecord({ id: 'r1' }));
    engine.record(sampleRecord({ id: 'r2' }));
    const data = engine.exportData();
    expect(data.records).toHaveLength(2);
  });

  test('importData restores records', async () => {
    const { AgentPerformanceAnalytics } = await import('../analytics');
    const engine1 = new AgentPerformanceAnalytics();
    engine1.record(sampleRecord({ id: 'r1', agentId: 'ceo-ai' }));
    const data = engine1.exportData();
    const engine2 = new AgentPerformanceAnalytics();
    const result = engine2.importData(data);
    expect(result.imported).toBe(1);
    expect(engine2.getRecords()).toHaveLength(1);
  });

  test('clear removes all records', async () => {
    const { AgentPerformanceAnalytics } = await import('../analytics');
    const engine = new AgentPerformanceAnalytics();
    engine.record(sampleRecord());
    expect(engine.getRecords()).toHaveLength(1);
    engine.clear();
    expect(engine.getRecords()).toHaveLength(0);
  });

  test('records have timestamps', async () => {
    const { AgentPerformanceAnalytics } = await import('../analytics');
    const engine = new AgentPerformanceAnalytics();
    const r = engine.record({ id: 'r1', agentId: 'a1', taskId: 't1', eventType: 'start' });
    expect(r.timestamp).toBeDefined();
  });
});

describe('singleton', () => {
  test('agentPerformanceAnalytics is an AgentPerformanceAnalytics instance', async () => {
    const { agentPerformanceAnalytics, AgentPerformanceAnalytics } = await import('../analytics');
    expect(agentPerformanceAnalytics).toBeInstanceOf(AgentPerformanceAnalytics);
  });

  test('singleton starts empty', async () => {
    const { agentPerformanceAnalytics } = await import('../analytics');
    agentPerformanceAnalytics.clear();
    expect(agentPerformanceAnalytics.getRecords()).toEqual([]);
  });
});
