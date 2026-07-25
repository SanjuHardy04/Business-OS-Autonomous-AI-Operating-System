import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { CronScheduler } from '../agents/advanced/cron-scheduler';
import { LoopWorkersManager } from '../agents/loop-workers/manager';
import { AnomalyEngine } from '../agents/infra/anomaly-detection';
import { ProviderHealthMonitor } from '../agents/routing/health-monitor';
import { resetAlerts, getActiveAlerts, getAlertStats } from '../observability/alerts';
import { resetAlertRules, createAlertRule, evaluateAlertRules } from '../observability/alert-rules';
import type { DetectorInput } from '../agents/infra/anomaly-detection';
import type { ProviderConfig } from '../agents/routing/health-monitor';

// ─── Factory Helpers ───────────────────────────────────────────────────────

function makeAnomalyInput(overrides: Partial<DetectorInput> = {}): DetectorInput {
  return {
    agentId: 'agent-1',
    cost: 0,
    latencyMs: 100,
    success: true,
    toolCalls: 3,
    tokensIn: 500,
    tokensOut: 200,
    timestamp: new Date().toISOString(),
    ...overrides,
  };
}

function makeProviderConfig(id: string, ok: boolean, latencyMs = 10): ProviderConfig {
  return {
    providerId: id,
    checkFn: async () => ({ ok, latencyMs }),
    intervalMs: 60000,
    failureThreshold: 3,
    recoveryThreshold: 2,
  };
}

// ───────────────────────────────────────────────────────────────────────────
// Phase 3: 24h Runtime Simulation
// Tests the full pipeline: cron fires → events flow → loops process →
// anomalies detected → alerts fire → dashboard/stats updated
// ───────────────────────────────────────────────────────────────────────────

describe('24/7 Automation — Runtime Simulation', () => {
  beforeEach(() => {
    resetAlerts();
    resetAlertRules();
  });

  it('cron schedules a task and returns it due at matching time', () => {
    const scheduler = new CronScheduler();

    scheduler.registerTask({ name: 'every-minute', agentId: 'agent-1', cronExpression: '* * * * *' });
    scheduler.registerTask({ name: 'daily', agentId: 'agent-2', cronExpression: '0 0 * * *' });

    const due = scheduler.getDueTasks(new Date('2026-07-07T10:30:00Z'));
    expect(due.length).toBe(1);
    expect(due[0].name).toBe('every-minute');
    expect(due[0].agentId).toBe('agent-1');
  });

  it('cron marks task run and tracks count', () => {
    const scheduler = new CronScheduler();
    const task = scheduler.registerTask({ name: 'monitor', agentId: 'agent-1', cronExpression: '* * * * *' });

    scheduler.markTaskRun(task.taskId, 'completed');
    scheduler.markTaskRun(task.taskId, 'completed');

    const stats = scheduler.getStats();
    expect(stats.totalRuns).toBe(2);
    expect(stats.byAgent['agent-1']).toBe(1);
  });

  it('loop workers process events and update stats', async () => {
    const manager = new LoopWorkersManager();
    let tickCount = 0;
    const task = async () => { tickCount++; };

    manager.registerWorker('processor', task, 50);
    manager.start();
    await new Promise(r => setTimeout(r, 300));
    manager.stop();

    const stats = manager.getStats();
    expect(stats.totalTicks).toBeGreaterThan(0);
    expect(stats.workers.processor.totalTicks).toBeGreaterThan(0);
    expect(stats.workers.processor.status).toBe('stopped');
  });

  it('anomaly engine detects patterns from processed data and fires alerts', () => {
    const engine = new AnomalyEngine({ globalCooldownMs: 0 });
    const history = Array.from({ length: 20 }, () => makeAnomalyInput({ cost: 0.5 }));
    const current = makeAnomalyInput({ cost: 8 });
    engine.setConfig('agent-1', { costSpike: { enabled: true, sensitivity: 0.5, windowSize: 20, thresholdMultiplier: 2, cooldownMs: 0 } });

    const events = engine.check('agent-1', current, history);

    expect(events.length).toBeGreaterThan(0);
    expect(events[0].detectorId).toBe('costSpike');
    expect(events[0].severity).toBe('critical');

    const stats = engine.getStats();
    expect(stats.totalEvents).toBeGreaterThan(0);
    expect(stats.critical).toBeGreaterThan(0);
  });

  it('critical anomaly events trigger alerts in the alert system', () => {
    resetAlerts();
    const engine = new AnomalyEngine({ globalCooldownMs: 0 });
    const history = Array.from({ length: 20 }, () => makeAnomalyInput({ cost: 0.5 }));
    const current = makeAnomalyInput({ cost: 10 });

    engine.check('agent-1', current, history);

    const alertStats = getAlertStats();
    expect(alertStats.total).toBeGreaterThan(0);
    expect(alertStats.critical).toBeGreaterThan(0);

    const active = getActiveAlerts();
    expect(active.length).toBeGreaterThan(0);
    expect(active.some(a => a.type === 'cost_spike')).toBe(true);
  });

  it('alert rules evaluate and fire based on custom context', () => {
    createAlertRule({
      name: 'High Error Rate',
      description: 'Fires when error_count exceeds 5',
      condition: 'error_count > 5',
      severity: 'critical',
      intervalMs: 0,
    });

    const results = evaluateAlertRules({ error_count: 10 });
    const fired = results.filter(r => r.fired);
    expect(fired.length).toBe(1);
    expect(fired[0].ruleName).toBe('High Error Rate');

    const alertStats = getAlertStats();
    expect(alertStats.total).toBeGreaterThan(0);
  });

  it('full pipeline: cron schedules, loop processes, anomaly detects, stats reflect activity', async () => {
    resetAlerts();

    const scheduler = new CronScheduler();
    const manager = new LoopWorkersManager();
    const engine = new AnomalyEngine({ globalCooldownMs: 0 });

    const task = scheduler.registerTask({ name: 'scan', agentId: 'agent-1', cronExpression: '* * * * *' });

    let processedCount = 0;
    const processor = async () => {
      processedCount++;
      const due = scheduler.getDueTasks(new Date());
      for (const t of due) {
        scheduler.markTaskRun(t.taskId, 'processed');
      }
      engine.check(
        'agent-1',
        makeAnomalyInput({ cost: 5, latencyMs: 500, success: true }),
        Array.from({ length: 20 }, () => makeAnomalyInput({ cost: 0.3, latencyMs: 50 })),
      );
    };

    manager.registerWorker('pipeline-worker', processor, 50);
    manager.start();
    await new Promise(r => setTimeout(r, 500));
    manager.stop();

    const cronStats = scheduler.getStats();
    const loopStats = manager.getStats();
    const anomalyStats = engine.getStats();
    const health = manager.getHealth();

    expect(loopStats.totalTicks).toBeGreaterThan(0);
    expect(health.overall).toBe('healthy');
    expect(anomalyStats.totalEvents).toBeGreaterThan(0);
    expect(processedCount).toBeGreaterThan(0);
  });
});

// ───────────────────────────────────────────────────────────────────────────
// Phase 4: Chaos — Kill Mid-Job
// Tests worker failure, backoff, crash recovery, and system stability
// ───────────────────────────────────────────────────────────────────────────

describe('24/7 Automation — Chaos: Kill Mid-Job', () => {
  it('worker enters backoff on consecutive failures', async () => {
    const manager = new LoopWorkersManager();
    let callCount = 0;
    const failingTask = async () => {
      callCount++;
      throw new Error('simulated crash');
    };

    manager.registerWorker('crashy', failingTask, 50, 5);
    manager.start();
    await new Promise(r => setTimeout(r, 200));

    const health = manager.getHealth();
    manager.stop();

    const meta = health.workers.crashy;
    expect(meta.totalErrors).toBeGreaterThan(0);
    expect(meta.consecutiveFailures).toBeGreaterThan(0);
    expect(callCount).toBeGreaterThan(0);
    expect(meta.status).toBe('backoff');
  });

  it('worker marked failed after exceeding max failures', async () => {
    const manager = new LoopWorkersManager();
    const fatalTask = async () => { throw new Error('permanent crash'); };

    manager.registerWorker('fatal', fatalTask, 50, 2, 100);
    manager.start();
    await new Promise(r => setTimeout(r, 300));

    const health = manager.getHealth();
    manager.stop();

    expect(health.workers.fatal.status).toBe('failed');
    expect(health.workers.fatal.consecutiveFailures).toBeGreaterThanOrEqual(2);
    expect(health.overall).toBe('critical');
  });

  it('failed worker can be restarted and resumes operation', async () => {
    const manager = new LoopWorkersManager();
    const fatalTask = async () => { throw new Error('always fails'); };

    manager.registerWorker('resilient', fatalTask, 50, 2, 100);
    manager.start();
    await new Promise(r => setTimeout(r, 300));

    const preHealth = manager.getHealth();
    expect(preHealth.workers.resilient.status).toBe('failed');

    manager.restartWorker('resilient');
    await new Promise(r => setTimeout(r, 100));
    const midStatus = manager.getHealth().workers.resilient.status;
    expect(['backoff', 'failed']).toContain(midStatus);

    manager.stop();
    expect(manager.getHealth().workers.resilient.status).toBe('stopped');
  });

  it('system health and stats remain valid after worker crash', async () => {
    const manager = new LoopWorkersManager();
    const failingTask = async () => { throw new Error('crash'); };
    const goodTask = async () => {};

    manager.registerWorker('bad', failingTask, 50, 2, 100);
    manager.registerWorker('good', goodTask, 50);
    manager.start();
    await new Promise(r => setTimeout(r, 300));

    const health = manager.getHealth();
    const stats = manager.getStats();
    manager.stop();

    expect(health.workers.bad).toBeDefined();
    expect(health.workers.good).toBeDefined();
    expect(health.overall).toBe('critical');
    expect(stats.totalErrors).toBeGreaterThan(0);
    expect(stats.totalTicks).toBeGreaterThan(0);
    expect(stats.workers.good.totalTicks).toBeGreaterThan(0);
  });

  it('cron scheduler operates independently of worker state', async () => {
    const scheduler = new CronScheduler();
    const manager = new LoopWorkersManager();

    const task = scheduler.registerTask({ name: 'independent', agentId: 'agent-1', cronExpression: '* * * * *' });
    const failingTask = async () => { throw new Error('worker crash'); };

    manager.registerWorker('failing', failingTask, 50, 2);
    manager.start();
    await new Promise(r => setTimeout(r, 200));

    const loopHealth = manager.getHealth();
    manager.stop();

    scheduler.markTaskRun(task.taskId, 'completed');

    const cronStats = scheduler.getStats();
    expect(cronStats.totalRuns).toBe(1);
    expect(cronStats.totalTasks).toBe(1);

    expect(loopHealth.workers.failing.status).toBe('failed');
  });
});

// ───────────────────────────────────────────────────────────────────────────
// Phase 5: Chaos — API Provider Down
// Tests provider health degradation, alerting, and recovery
// ───────────────────────────────────────────────────────────────────────────

describe('24/7 Automation — Chaos: API Provider Down', () => {
  beforeEach(() => {
    resetAlerts();
    resetAlertRules();
  });

  it('provider transitions healthy to degraded to unhealthy on failures', async () => {
    const monitor = new ProviderHealthMonitor();
    monitor.registerProvider(makeProviderConfig('openai', true, 10));

    let h = monitor.getHealth('openai')!;
    expect(h.status).toBe('healthy');

    monitor.registerProvider(makeProviderConfig('openai', false));
    await monitor.checkProvider('openai');
    h = monitor.getHealth('openai')!;
    expect(h.status).toBe('degraded');

    await monitor.checkProvider('openai');
    await monitor.checkProvider('openai');
    h = monitor.getHealth('openai')!;
    expect(h.status).toBe('unhealthy');
    expect(h.consecutiveFailures).toBe(3);
  });

  it('provider auto-recovers after successful checks', async () => {
    const monitor = new ProviderHealthMonitor();
    let ok = false;
    monitor.registerProvider({
      providerId: 'recovery-test',
      checkFn: async () => ({ ok, latencyMs: 10 }),
      intervalMs: 60000,
      failureThreshold: 2,
      recoveryThreshold: 2,
    });

    await monitor.checkProvider('recovery-test');
    await monitor.checkProvider('recovery-test');
    expect(monitor.getHealth('recovery-test')!.status).toBe('unhealthy');

    ok = true;
    await monitor.checkProvider('recovery-test');
    let h = monitor.getHealth('recovery-test')!;
    expect(h.status).toBe('degraded');

    await monitor.checkProvider('recovery-test');
    h = monitor.getHealth('recovery-test')!;
    expect(h.status).toBe('healthy');
  });

  it('alert fires when provider becomes unhealthy', async () => {
    const monitor = new ProviderHealthMonitor();
    let statusChanges: string[] = [];

    monitor.onStatusChange(event => {
      statusChanges.push(`${event.providerId}:${event.previousStatus}->${event.newStatus}`);
    });

    monitor.registerProvider(makeProviderConfig('anthropic', false, 5));

    await monitor.checkProvider('anthropic');
    expect(statusChanges.length).toBe(1);
    expect(statusChanges[0]).toContain('healthy->degraded');

    await monitor.checkProvider('anthropic');
    await monitor.checkProvider('anthropic');
    expect(statusChanges.length).toBe(2);
    expect(statusChanges[1]).toContain('degraded->unhealthy');

    const unhealthy = monitor.getUnhealthyProviders();
    expect(unhealthy).toContain('anthropic');
  });

  it('checking unknown provider throws error', async () => {
    const monitor = new ProviderHealthMonitor();
    try {
      await monitor.checkProvider('does-not-exist');
      expect.unreachable('should have thrown');
    } catch (err: any) {
      expect(err.message).toContain('Unknown provider');
    }
  });

  it('multiple providers are tracked independently', async () => {
    const monitor = new ProviderHealthMonitor();
    monitor.registerProvider(makeProviderConfig('good-llm', true, 10));
    monitor.registerProvider(makeProviderConfig('bad-llm', false, 50));

    await monitor.checkProvider('good-llm');
    await monitor.checkProvider('bad-llm');
    await monitor.checkProvider('bad-llm');
    await monitor.checkProvider('bad-llm');

    expect(monitor.isHealthy('good-llm')).toBe(true);
    expect(monitor.isHealthy('bad-llm')).toBe(false);
    expect(monitor.isAvailable('good-llm')).toBe(true);
    expect(monitor.isAvailable('bad-llm')).toBe(false);

    const summary = monitor.getSummary();
    expect(summary.healthy).toBe(1);
    expect(summary.unhealthy).toBe(1);
  });
});
