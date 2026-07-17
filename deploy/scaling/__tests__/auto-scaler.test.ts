import { describe, it, expect, beforeEach, afterEach, mock } from 'bun:test';
import {
  AutoScalerConfigSchema,
  ScalableAgentConfigSchema,
  AutoScaler,
  evaluateAgentScaling,
  DefaultMetricsProvider,
  type MetricsProvider,
  type ScalableAgentConfig,
  type AgentMetricsSnapshot,
  type ScalingAction,
  type ScalingEvent,
} from '../auto-scaler';

// ─── Mock Metrics Provider ───────────────────────────────────────

class MockMetricsProvider implements MetricsProvider {
  private queueData = new Map<string, number>();
  private activeData = new Map<string, number>();
  totalQueueDepth = 0;
  totalActiveRuns = 0;
  responseTimeP95 = 0;

  setQueueDepth(agentId: string, depth: number): void {
    this.queueData.set(agentId, depth);
  }

  setActiveRuns(agentId: string, runs: number): void {
    this.activeData.set(agentId, runs);
  }

  getQueueDepth(agentId: string): number {
    return this.queueData.get(agentId) ?? 0;
  }

  getTotalQueueDepth(): number {
    return this.totalQueueDepth;
  }

  getActiveRuns(agentId: string): number {
    return this.activeData.get(agentId) ?? 0;
  }

  getTotalActiveRuns(): number {
    return this.totalActiveRuns;
  }

  getResponseTimeP95(): number {
    return this.responseTimeP95;
  }
}

const defaultAgentConfig: ScalableAgentConfig = {
  agentId: 'test-agent',
  minInstances: 0,
  maxInstances: 10,
  scaleUpQueueThreshold: 5,
  scaleDownQueueThreshold: 1,
  scaleUpResponseTimeThresholdMs: 5000,
  cooldownMs: 60_000,
};

const defaultMetrics: AgentMetricsSnapshot = {
  queueDepth: 0,
  responseTimeP95Ms: 0,
  activeRuns: 0,
  currentInstances: 1,
};

function runEvaluation(
  overrides: Partial<AgentMetricsSnapshot> = {},
  configOverrides: Partial<ScalableAgentConfig> = {},
  timingOverrides: { now?: number; lastScaleUpAt?: number; lastScaleDownAt?: number; lastActiveAt?: number; idleCooldownMs?: number } = {},
) {
  const metrics = { ...defaultMetrics, ...overrides };
  const config = { ...defaultAgentConfig, ...configOverrides };

  return evaluateAgentScaling(
    config,
    metrics,
    timingOverrides.now ?? Date.now(),
    timingOverrides.lastScaleUpAt ?? 0,
    timingOverrides.lastScaleDownAt ?? 0,
    timingOverrides.lastActiveAt ?? Date.now(),
    timingOverrides.idleCooldownMs ?? 300_000,
  );
}

// ─── Zod Schema Tests ────────────────────────────────────────────

describe('ScalableAgentConfigSchema', () => {
  it('parses valid config with defaults', () => {
    const cfg = ScalableAgentConfigSchema.parse({ agentId: 'ceo-ai' });
    expect(cfg.agentId).toBe('ceo-ai');
    expect(cfg.minInstances).toBe(0);
    expect(cfg.maxInstances).toBe(10);
    expect(cfg.scaleUpQueueThreshold).toBe(5);
    expect(cfg.cooldownMs).toBe(60000);
  });

  it('accepts custom values', () => {
    const cfg = ScalableAgentConfigSchema.parse({
      agentId: 'worker-0',
      minInstances: 1,
      maxInstances: 20,
      scaleUpQueueThreshold: 10,
      scaleDownQueueThreshold: 3,
      scaleUpResponseTimeThresholdMs: 3000,
      cooldownMs: 30_000,
    });
    expect(cfg.minInstances).toBe(1);
    expect(cfg.maxInstances).toBe(20);
    expect(cfg.scaleUpQueueThreshold).toBe(10);
    expect(cfg.scaleDownQueueThreshold).toBe(3);
    expect(cfg.scaleUpResponseTimeThresholdMs).toBe(3000);
    expect(cfg.cooldownMs).toBe(30000);
  });

  it('rejects missing agentId', () => {
    const result = ScalableAgentConfigSchema.safeParse({});
    expect(result.success).toBe(false);
  });

  it('rejects negative minInstances', () => {
    const result = ScalableAgentConfigSchema.safeParse({ agentId: 'a', minInstances: -1 });
    expect(result.success).toBe(false);
  });
});

describe('AutoScalerConfigSchema', () => {
  it('parses empty config with defaults', () => {
    const cfg = AutoScalerConfigSchema.parse({});
    expect(cfg.evaluationIntervalMs).toBe(30000);
    expect(cfg.idleCooldownMs).toBe(300000);
    expect(cfg.agents).toEqual([]);
  });

  it('accepts agent list', () => {
    const cfg = AutoScalerConfigSchema.parse({
      evaluationIntervalMs: 10000,
      agents: [{ agentId: 'a' }, { agentId: 'b', minInstances: 2 }],
    });
    expect(cfg.evaluationIntervalMs).toBe(10000);
    expect(cfg.agents).toHaveLength(2);
    expect(cfg.agents[0].minInstances).toBe(0);
    expect(cfg.agents[1].minInstances).toBe(2);
  });

  it('rejects interval below 1s', () => {
    const result = AutoScalerConfigSchema.safeParse({ evaluationIntervalMs: 500 });
    expect(result.success).toBe(false);
  });

  it('rejects interval above 600s', () => {
    const result = AutoScalerConfigSchema.safeParse({ evaluationIntervalMs: 700000 });
    expect(result.success).toBe(false);
  });
});

// ─── Decision Engine Tests ───────────────────────────────────────

describe('evaluateAgentScaling', () => {
  it('maintains when within thresholds', () => {
    const result = runEvaluation({ queueDepth: 2, currentInstances: 3 });
    expect(result.action).toBe('maintain');
    expect(result.targetInstances).toBe(3);
  });

  it('maintains when queue above threshold but not saturated', () => {
    const result = runEvaluation({
      queueDepth: 10,
      activeRuns: 2,
      currentInstances: 5,
    });
    expect(result.action).toBe('maintain');
  });

  it('scale_up when queue above threshold and saturated', () => {
    const result = runEvaluation({
      queueDepth: 10,
      activeRuns: 3,
      currentInstances: 3,
    }, {}, { lastScaleUpAt: 0 });
    expect(result.action).toBe('scale_up');
    expect(result.targetInstances).toBeGreaterThan(3);
  });

  it('scale_up when latency above threshold and saturated', () => {
    const result = runEvaluation({
      queueDepth: 0,
      responseTimeP95Ms: 10000,
      activeRuns: 3,
      currentInstances: 3,
    }, {}, { lastScaleUpAt: 0 });
    expect(result.action).toBe('scale_up');
  });

  it('does not scale up during cooldown', () => {
    const now = Date.now();
    const result = runEvaluation({
      queueDepth: 10,
      activeRuns: 3,
      currentInstances: 3,
    }, {}, {
      now,
      lastScaleUpAt: now - 10_000, // 10s ago, but cooldown is 60s
    });
    expect(result.action).toBe('maintain');
  });

  it('does not scale up at max instances', () => {
    const result = runEvaluation({
      queueDepth: 10,
      activeRuns: 10,
      currentInstances: 10,
    }, { maxInstances: 10 }, { lastScaleUpAt: 0 });
    expect(result.action).toBe('maintain');
  });

  it('scale_from_zero when queued but no instances', () => {
    const result = runEvaluation({
      queueDepth: 3,
      currentInstances: 0,
    });
    expect(result.action).toBe('scale_from_zero');
    expect(result.targetInstances).toBeGreaterThan(0);
  });

  it('scale_to_zero when idle for cooldown', () => {
    const now = Date.now();
    const result = runEvaluation({
      queueDepth: 0,
      activeRuns: 0,
      currentInstances: 2,
    }, {}, {
      now,
      lastActiveAt: now - 600_000, // 10 min ago, > 5 min cooldown
      idleCooldownMs: 300_000,
    });
    expect(result.action).toBe('scale_to_zero');
    expect(result.targetInstances).toBe(0);
  });

  it('does not scale_to_zero if recently active', () => {
    const now = Date.now();
    const result = runEvaluation({
      queueDepth: 0,
      activeRuns: 0,
      currentInstances: 2,
    }, {}, {
      now,
      lastActiveAt: now - 60_000, // 1 min ago, < 5 min cooldown
      idleCooldownMs: 300_000,
    });
    expect(result.action).toBe('scale_down'); // 0 queue + underutilized → scale down, not to zero
    expect(result.targetInstances).toBe(1); // 2 * 0.5, rounded up
  });

  it('scale_down when underutilized', () => {
    const result = runEvaluation({
      queueDepth: 0,
      activeRuns: 1,
      currentInstances: 4,
    }, { minInstances: 1, scaleDownQueueThreshold: 1 }, { lastScaleDownAt: 0 });
    expect(result.action).toBe('scale_down');
    expect(result.targetInstances).toBe(2);
  });

  it('does not scale down below minInstances', () => {
    const result = runEvaluation({
      queueDepth: 0,
      activeRuns: 0,
      currentInstances: 2,
    }, { minInstances: 2, scaleDownQueueThreshold: 1 }, { lastScaleDownAt: 0 });
    expect(result.action).toBe('maintain');
  });

  it('does not scale down during cooldown', () => {
    const now = Date.now();
    const result = runEvaluation({
      queueDepth: 0,
      activeRuns: 0,
      currentInstances: 4,
    }, { minInstances: 1 }, {
      now,
      lastScaleDownAt: now - 10_000, // 10s ago
    });
    expect(result.action).toBe('maintain');
  });
});

// ─── AutoScaler Class Tests ──────────────────────────────────────

describe('AutoScaler', () => {
  let mockMetrics: MockMetricsProvider;
  let scaler: AutoScaler;

  beforeEach(() => {
    mockMetrics = new MockMetricsProvider();
  });

  afterEach(() => {
    scaler?.stop();
  });

  it('initializes instances to minInstances', () => {
    scaler = new AutoScaler({
      agents: [{ agentId: 'agent-0' }],
    }, mockMetrics);
    expect(scaler.getInstances('agent-0')).toBe(0);
  });

  it('initializes with minInstances > 0', () => {
    scaler = new AutoScaler({
      agents: [{ agentId: 'agent-0', minInstances: 2 }],
    }, mockMetrics);
    expect(scaler.getInstances('agent-0')).toBe(2);
  });

  it('start sets running flag', () => {
    scaler = new AutoScaler({ agents: [{ agentId: 'a' }] }, mockMetrics);
    expect(scaler.running).toBe(false);
    scaler.start();
    expect(scaler.running).toBe(true);
    scaler.stop();
    expect(scaler.running).toBe(false);
  });

  it('start is idempotent', () => {
    scaler = new AutoScaler({ agents: [{ agentId: 'a' }] }, mockMetrics);
    scaler.start();
    const first = scaler.running;
    scaler.start();
    expect(scaler.running).toBe(first);
    scaler.stop();
  });

  it('evaluate produces scale_up event for saturated agent', async () => {
    mockMetrics.setQueueDepth('agent-0', 10);
    mockMetrics.setActiveRuns('agent-0', 3);

    scaler = new AutoScaler({
      agents: [{ agentId: 'agent-0', maxInstances: 5 }],
    }, mockMetrics);

    const events = await scaler.evaluate();
    expect(events.length).toBe(1);
    expect(events[0].action).toBe('scale_up');
    expect(events[0].agentId).toBe('agent-0');
    expect(events[0].previousInstances).toBe(0);
    expect(events[0].newInstances).toBeGreaterThan(0);
  });

  it('evaluate produces maintain when idle', async () => {
    mockMetrics.setQueueDepth('agent-0', 0);
    mockMetrics.setActiveRuns('agent-0', 0);

    scaler = new AutoScaler({
      agents: [{ agentId: 'agent-0', minInstances: 1 }],
    }, mockMetrics);

    const events = await scaler.evaluate();
    expect(events.length).toBe(0);
  });

  it('evaluate tracks scaling history', async () => {
    mockMetrics.setQueueDepth('agent-0', 10);
    mockMetrics.setActiveRuns('agent-0', 3);

    scaler = new AutoScaler({
      agents: [{ agentId: 'agent-0', maxInstances: 5 }],
    }, mockMetrics);

    expect(scaler.getHistory().length).toBe(0);
    await scaler.evaluate();
    expect(scaler.getHistory().length).toBe(1);

    const status = scaler.getStatus();
    expect(status.running).toBe(false);
    expect(status.totalEvents).toBe(1);
  });

  it('emits scale events via onScale callback', async () => {
    mockMetrics.setQueueDepth('agent-0', 10);
    mockMetrics.setActiveRuns('agent-0', 3);

    scaler = new AutoScaler({
      agents: [{ agentId: 'agent-0', maxInstances: 5 }],
    }, mockMetrics);

    const received: ScalingEvent[] = [];
    const unsub = scaler.onScale((event) => { received.push(event); });

    await scaler.evaluate();
    expect(received.length).toBe(1);
    expect(received[0].action).toBe('scale_up');

    unsub();
    await scaler.evaluate();
    expect(received.length).toBe(1);
  });

  it('updates instance counts after scale event', async () => {
    mockMetrics.setQueueDepth('agent-0', 10);
    mockMetrics.setActiveRuns('agent-0', 3);

    scaler = new AutoScaler({
      agents: [{ agentId: 'agent-0', maxInstances: 5 }],
    }, mockMetrics);

    expect(scaler.getInstances('agent-0')).toBe(0);
    await scaler.evaluate();
    expect(scaler.getInstances('agent-0')).toBeGreaterThan(0);
  });

  it('handles multiple agents independently', async () => {
    mockMetrics.setQueueDepth('busy-agent', 10);
    mockMetrics.setActiveRuns('busy-agent', 3);
    mockMetrics.setQueueDepth('idle-agent', 0);
    mockMetrics.setActiveRuns('idle-agent', 0);

    scaler = new AutoScaler({
      agents: [
        { agentId: 'busy-agent', maxInstances: 5 },
        { agentId: 'idle-agent', minInstances: 1, maxInstances: 3 },
      ],
    }, mockMetrics);

    const events = await scaler.evaluate();
    expect(events.length).toBe(1);
    expect(events[0].agentId).toBe('busy-agent');
  });

  it('clearHistory resets event log', async () => {
    mockMetrics.setQueueDepth('agent-0', 10);
    mockMetrics.setActiveRuns('agent-0', 3);

    scaler = new AutoScaler({
      agents: [{ agentId: 'agent-0', maxInstances: 5 }],
    }, mockMetrics);

    await scaler.evaluate();
    expect(scaler.getHistory().length).toBe(1);
    scaler.clearHistory();
    expect(scaler.getHistory().length).toBe(0);
  });

  it('evaluate with zero queue and zero instances does not scale to zero when recently active', async () => {
    mockMetrics.setQueueDepth('agent-0', 0);
    mockMetrics.setActiveRuns('agent-0', 0);

    scaler = new AutoScaler({
      evaluationIntervalMs: 10000,
      idleCooldownMs: 300000,
      agents: [{ agentId: 'agent-0', minInstances: 2 }],
    }, mockMetrics);

    const events = await scaler.evaluate();
    expect(events.length).toBe(0);
  });

  it('getStatus returns correct state', () => {
    scaler = new AutoScaler({
      agents: [{ agentId: 'agent-0' }],
    }, mockMetrics);

    const status = scaler.getStatus();
    expect(status.agents['agent-0']).toBeDefined();
    expect(status.agents['agent-0'].currentInstances).toBe(0);
    expect(status.totalEvents).toBe(0);
    expect(status.lastEvaluation).toBeNull();
  });
});
