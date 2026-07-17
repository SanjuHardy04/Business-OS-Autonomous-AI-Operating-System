import { describe, it, expect, beforeEach } from 'bun:test';
import {
  AgentHealthMonitor,
  HealthConfigSchema,
  HealthMetricSchema,
  HealthThresholdSchema,
  HealthScoreResultSchema,
  ReplacementResultSchema,
  HealthStatsSchema,
} from '../health-score';

describe('HealthConfigSchema', () => {
  it('parses valid config with defaults', () => {
    const cfg = HealthConfigSchema.parse({});
    expect(cfg.windowSize).toBe(100);
    expect(cfg.checkIntervalMs).toBe(60000);
    expect(cfg.thresholds.minSuccessRate).toBe(0.6);
    expect(cfg.thresholds.maxLatencyMs).toBe(10000);
    expect(cfg.thresholds.maxCost).toBe(1.0);
    expect(cfg.thresholds.minTotalRuns).toBe(5);
  });

  it('accepts custom config', () => {
    const cfg = HealthConfigSchema.parse({
      windowSize: 50,
      thresholds: { minSuccessRate: 0.8, maxLatencyMs: 5000 },
    });
    expect(cfg.windowSize).toBe(50);
    expect(cfg.thresholds.minSuccessRate).toBe(0.8);
    expect(cfg.thresholds.maxLatencyMs).toBe(5000);
  });
});

describe('HealthMetricSchema', () => {
  it('requires all fields', () => {
    const result = HealthMetricSchema.safeParse({});
    expect(result.success).toBe(false);
  });

  it('accepts valid metric', () => {
    const result = HealthMetricSchema.safeParse({
      timestamp: '2026-01-01T00:00:00.000Z',
      success: true,
      latencyMs: 150,
      cost: 0.05,
    });
    expect(result.success).toBe(true);
  });
});

describe('AgentHealthMonitor — recording runs', () => {
  let monitor: AgentHealthMonitor;

  beforeEach(() => {
    monitor = new AgentHealthMonitor({ windowSize: 20 });
  });

  it('records a successful run and returns updated record', () => {
    const record = monitor.recordRun('agent-a', true, 200, 0.05);
    expect(record.agentId).toBe('agent-a');
    expect(record.successfulRuns).toBe(1);
    expect(record.failedRuns).toBe(0);
    expect(record.totalRuns).toBe(1);
    expect(record.metrics.length).toBe(1);
  });

  it('records a failed run and increments failedRuns', () => {
    monitor.recordRun('agent-a', false, 500, 0.1);
    const record = monitor.getRecord('agent-a')!;
    expect(record.successfulRuns).toBe(0);
    expect(record.failedRuns).toBe(1);
    expect(record.totalRuns).toBe(1);
  });

  it('computes rolling averages over recorded metrics', () => {
    monitor.recordRun('agent-a', true, 100, 0.01);
    monitor.recordRun('agent-a', true, 200, 0.03);
    monitor.recordRun('agent-a', false, 300, 0.02);
    const record = monitor.getRecord('agent-a')!;
    expect(record.totalRuns).toBe(3);
    expect(record.avgLatencyMs).toBe(200);
    expect(record.avgCost).toBe(0.02);
  });

  it('clamps metrics to configured window size', () => {
    for (let i = 0; i < 25; i++) {
      monitor.recordRun('agent-a', true, 100, 0.01);
    }
    const record = monitor.getRecord('agent-a')!;
    expect(record.totalRuns).toBe(25);
    expect(record.metrics.length).toBe(20);
  });

  it('generates alerts when score drops to degraded', () => {
    for (let i = 0; i < 5; i++) {
      monitor.recordRun('agent-a', true, 100, 0.01);
    }
    for (let i = 0; i < 10; i++) {
      monitor.recordRun('agent-a', false, 9000, 0.5);
    }
    const alerts = monitor.getAlerts();
    expect(alerts.length).toBeGreaterThanOrEqual(1);
    expect(alerts[0].reason).toContain('degraded');
  });

  it('generates critical alert when score is very low', () => {
    for (let i = 0; i < 20; i++) {
      monitor.recordRun('agent-a', false, 15000, 2.0);
    }
    const score = monitor.getScore('agent-a')!;
    expect(score.status).toBe('critical');
    const alerts = monitor.getAlerts();
    expect(alerts.some(a => a.reason.includes('critical'))).toBe(true);
  });
});

describe('AgentHealthMonitor — scoring', () => {
  let monitor: AgentHealthMonitor;

  beforeEach(() => {
    monitor = new AgentHealthMonitor({ windowSize: 50 });
  });

  it('returns null for unknown agent', () => {
    expect(monitor.getScore('nonexistent')).toBeNull();
  });

  it('starts with high score for clean agent', () => {
    const record = monitor.recordRun('agent-a', true, 50, 0.01);
    expect(record.score).toBeGreaterThanOrEqual(70);
  });

  it('returns valid HealthScoreResult for known agent', () => {
    monitor.recordRun('agent-a', true, 100, 0.02);
    const score = monitor.getScore('agent-a')!;
    expect(HealthScoreResultSchema.safeParse(score).success).toBe(true);
    expect(score.agentId).toBe('agent-a');
    expect(score.totalRuns).toBe(1);
    expect(score.breakdown).toBeDefined();
    expect(score.breakdown.latencyScore).toBeGreaterThanOrEqual(0);
    expect(score.breakdown.successScore).toBeGreaterThanOrEqual(0);
  });

  it('drops score with high latency', () => {
    monitor.recordRun('agent-a', true, 50, 0.01);
    monitor.recordRun('agent-a', true, 12000, 0.01);
    const score = monitor.getScore('agent-a')!;
    expect(score.breakdown.latencyScore).toBeLessThan(100);
  });

  it('drops score with repeated failures + high latency', () => {
    const cfg = HealthConfigSchema.parse({ windowSize: 50 });
    const m = new AgentHealthMonitor({ windowSize: 50, thresholds: cfg.thresholds });
    for (let i = 0; i < 10; i++) {
      m.recordRun('agent-a', false, 5000, 0.5);
    }
    const score = m.getScore('agent-a')!;
    expect(score.breakdown.successScore).toBe(0);
    expect(score.status).toBe('critical');
  });

  it('drops score with high cost', () => {
    for (let i = 0; i < 5; i++) {
      monitor.recordRun('agent-a', true, 100, 3.0);
    }
    const score = monitor.getScore('agent-a')!;
    expect(score.breakdown.costScore).toBeLessThan(100);
  });
});

describe('AgentHealthMonitor — replacement', () => {
  let monitor: AgentHealthMonitor;

  beforeEach(() => {
    monitor = new AgentHealthMonitor({ windowSize: 20 });
  });

  it('replaceAgent marks agent as replaced', () => {
    monitor.recordRun('agent-a', true, 100, 0.01);
    const result = monitor.replaceAgent('agent-a', 'backup-1');
    expect(ReplacementResultSchema.safeParse(result).success).toBe(true);
    expect(result.replaced).toBe(true);
    expect(result.sourceAgentId).toBe('agent-a');
    expect(result.backupAgentId).toBe('backup-1');
    const record = monitor.getRecord('agent-a')!;
    expect(record.replacementAgentId).toBe('backup-1');
  });

  it('replaceAgent on already-replaced agent returns replaced=false', () => {
    monitor.recordRun('agent-a', true, 100, 0.01);
    monitor.replaceAgent('agent-a', 'backup-1');
    const result = monitor.replaceAgent('agent-a', 'backup-2');
    expect(result.replaced).toBe(false);
  });

  it('checkAndReplace does nothing on healthy agent', () => {
    for (let i = 0; i < 10; i++) {
      monitor.recordRun('agent-a', true, 50, 0.01);
    }
    const result = monitor.checkAndReplace('agent-a', 'backup-1');
    expect(result).not.toBeNull();
    expect(result!.replaced).toBe(false);
  });

  it('checkAndReplace auto-replaces critical agent', () => {
    for (let i = 0; i < 20; i++) {
      monitor.recordRun('agent-a', false, 15000, 3.0);
    }
    const result = monitor.checkAndReplace('agent-a', 'backup-1');
    expect(result).not.toBeNull();
    expect(result!.replaced).toBe(true);
  });

  it('checkAndReplace returns null for unknown agent', () => {
    expect(monitor.checkAndReplace('nonexistent', 'backup-1')).toBeNull();
  });
});

describe('AgentHealthMonitor — management', () => {
  let monitor: AgentHealthMonitor;

  beforeEach(() => {
    monitor = new AgentHealthMonitor({ windowSize: 20 });
  });

  it('getScores returns all scores', () => {
    monitor.recordRun('agent-a', true, 100, 0.01);
    monitor.recordRun('agent-b', true, 200, 0.02);
    const scores = monitor.getScores();
    expect(scores).toHaveLength(2);
  });

  it('getScores filters by status', () => {
    for (let i = 0; i < 20; i++) {
      monitor.recordRun('agent-bad', false, 15000, 3.0);
    }
    monitor.recordRun('agent-good', true, 50, 0.01);
    const scores = monitor.getScores();
    const critical = scores.filter(s => s.status === 'critical');
    const healthy = scores.filter(s => s.status === 'healthy');
    expect(critical.length).toBe(1);
    expect(healthy.length).toBe(1);
  });

  it('removeAgent removes the agent', () => {
    monitor.recordRun('agent-a', true, 100, 0.01);
    expect(monitor.removeAgent('agent-a')).toBe(true);
    expect(monitor.getScore('agent-a')).toBeNull();
  });

  it('removeAgent returns false for unknown agent', () => {
    expect(monitor.removeAgent('nonexistent')).toBe(false);
  });

  it('resetAgent resets metrics to clean state', () => {
    for (let i = 0; i < 10; i++) {
      monitor.recordRun('agent-a', false, 5000, 0.5);
    }
    expect(monitor.resetAgent('agent-a')).toBe(true);
    const record = monitor.getRecord('agent-a')!;
    expect(record.totalRuns).toBe(0);
    expect(record.score).toBe(100);
    expect(record.metrics.length).toBe(0);
  });

  it('resetAgent returns false for unknown agent', () => {
    expect(monitor.resetAgent('nonexistent')).toBe(false);
  });

  it('getAlerts returns alerts sorted by timestamp descending', () => {
    monitor.recordRun('agent-a', true, 100, 0.01);
    for (let i = 0; i < 15; i++) {
      monitor.recordRun('agent-a', false, 15000, 3.0);
    }
    const alerts = monitor.getAlerts();
    expect(alerts.length).toBeGreaterThan(0);
    for (let i = 1; i < alerts.length; i++) {
      expect(new Date(alerts[i - 1].timestamp).getTime())
        .toBeGreaterThanOrEqual(new Date(alerts[i].timestamp).getTime());
    }
  });

  it('getAlerts respects limit parameter', () => {
    for (let i = 0; i < 20; i++) {
      monitor.recordRun('agent-a', false, 15000, 3.0);
    }
    const limited = monitor.getAlerts(3);
    expect(limited.length).toBeLessThanOrEqual(3);
  });

  it('getStats returns valid aggregate stats', () => {
    monitor.recordRun('agent-a', true, 100, 0.01);
    monitor.recordRun('agent-b', false, 500, 0.1);
    const stats = monitor.getStats();
    expect(HealthStatsSchema.safeParse(stats).success).toBe(true);
    expect(stats.totalMonitored).toBe(2);
    expect(stats.totalRuns).toBe(2);
  });

  it('getAllRecords returns all records', () => {
    monitor.recordRun('agent-a', true, 100, 0.01);
    monitor.recordRun('agent-b', true, 200, 0.02);
    expect(monitor.getAllRecords()).toHaveLength(2);
  });
});

describe('AgentHealthMonitor — export/import', () => {
  let monitor: AgentHealthMonitor;

  beforeEach(() => {
    monitor = new AgentHealthMonitor({ windowSize: 20 });
  });

  it('exportData returns the full state', () => {
    monitor.recordRun('agent-a', true, 100, 0.01);
    const data = monitor.exportData();
    expect(data.records).toHaveLength(1);
    expect(data.records[0].agentId).toBe('agent-a');
    expect(data.config.windowSize).toBe(20);
  });

  it('importData restores records', () => {
    monitor.recordRun('agent-a', true, 100, 0.01);
    const data = monitor.exportData();

    const monitor2 = new AgentHealthMonitor();
    const count = monitor2.importData(data);
    expect(count).toBe(1);
    expect(monitor2.getScore('agent-a')).not.toBeNull();
  });
});
