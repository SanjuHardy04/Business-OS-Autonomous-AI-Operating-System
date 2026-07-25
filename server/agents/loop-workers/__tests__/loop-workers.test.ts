import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { LoopWorkersManager, loopWorkersManager } from '../manager';
import type { LoopWorkerMeta, LoopWorkersHealth, LoopWorkersStats, LoopWorkersConfig } from '../types';

function createManager() {
  return new LoopWorkersManager();
}

function makeTask() {
  return async () => {};
}

describe('LoopWorkersManager — Zod Schemas', () => {
  it('creates manager with default config', () => {
    const m = createManager();
    const cfg = m.getConfig();
    expect(cfg).toBeDefined();
  });

  it('updates config', () => {
    const m = createManager();
    m.updateConfig({ monitoringLoop: { enabled: false, intervalMs: 10_000, maxConsecutiveFailures: 5, backoffMaxMs: 15_000 } });
    expect(m.getConfig().monitoringLoop.enabled).toBe(false);
    expect(m.getConfig().monitoringLoop.intervalMs).toBe(10_000);
  });
});

describe('LoopWorkersManager — Worker Registration & Lifecycle', () => {
  let m: LoopWorkersManager;

  beforeEach(() => {
    m = createManager();
  });

  afterEach(() => {
    m.clear();
  });

  it('registers a worker', () => {
    m.registerWorker('test-worker', makeTask(), 1000);
    expect(m.getWorkerCount()).toBe(1);
  });

  it('prevents duplicate registration', () => {
    m.registerWorker('test-worker', makeTask(), 1000);
    m.registerWorker('test-worker', makeTask(), 1000);
    expect(m.getWorkerCount()).toBe(1);
  });

  it('starts and stops all workers', () => {
    m.registerWorker('w1', makeTask(), 1000);
    m.registerWorker('w2', makeTask(), 2000);
    m.start();
    expect(m.isRunning('w1')).toBe(true);
    expect(m.isRunning('w2')).toBe(true);
    m.stop();
    expect(m.isRunning('w1')).toBe(false);
    expect(m.isRunning('w2')).toBe(false);
  });

  it('starts and stops a single worker', () => {
    m.registerWorker('w1', makeTask(), 1000);
    m.registerWorker('w2', makeTask(), 2000);
    m.start();
    const started = m.startWorker('w1');
    expect(started).toBe(true);
    m.stopWorker('w1');
    expect(m.isRunning('w1')).toBe(false);
    expect(m.isRunning('w2')).toBe(true);
  });

  it('restarts a worker', () => {
    m.registerWorker('w1', makeTask(), 1000);
    m.start();
    const result = m.restartWorker('w1');
    expect(result).toBe(true);
    expect(m.isRunning('w1')).toBe(true);
  });

  it('returns false for unknown worker operations', () => {
    expect(m.startWorker('nonexistent')).toBe(false);
    expect(m.stopWorker('nonexistent')).toBe(false);
    expect(m.restartWorker('nonexistent')).toBe(false);
  });

  it('clears all workers', () => {
    m.registerWorker('w1', makeTask(), 1000);
    m.registerWorker('w2', makeTask(), 2000);
    m.start();
    m.clear();
    expect(m.getWorkerCount()).toBe(0);
  });
});

describe('LoopWorkersManager — Health & Stats', () => {
  let m: LoopWorkersManager;

  beforeEach(() => {
    m = createManager();
    m.registerWorker('w1', makeTask(), 1000);
    m.registerWorker('w2', makeTask(), 2000);
  });

  it('reports health', () => {
    const health = m.getHealth();
    expect(health).toBeDefined();
    expect(health.overall).toBeDefined();
    expect(health.workers.w1).toBeDefined();
    expect(health.workers.w2).toBeDefined();
  });

  it('reports stats', () => {
    const stats = m.getStats();
    expect(stats).toBeDefined();
    expect(stats.totalTicks).toBe(0);
    expect(stats.totalErrors).toBe(0);
    expect(stats.workers.w1).toBeDefined();
    expect(stats.workers.w2).toBeDefined();
  });

  it('reports healthy status when running', () => {
    m.start();
    const health = m.getHealth();
    m.stop();
    expect(health.overall).toBe('healthy');
  });
});

describe('LoopWorkersManager — Error Handling & Backoff', () => {
  let m: LoopWorkersManager;

  beforeEach(() => {
    m = createManager();
  });

  afterEach(() => {
    m.clear();
  });

  it('increments errors and enters backoff state', async () => {
    let callCount = 0;
    const failingTask = async () => {
      callCount++;
      throw new Error('test error');
    };
    m.registerWorker('failing', failingTask, 50, 3);
    m.start();
    await new Promise(r => setTimeout(r, 200));
    const health = m.getHealth();
    m.stop();
    const meta = health.workers.failing;
    expect(meta.totalErrors).toBeGreaterThan(0);
    expect(meta.consecutiveFailures).toBeGreaterThan(0);
    expect(callCount).toBeGreaterThan(0);
  });

  it('marks worker as failed after max failures', async () => {
    const failingTask = async () => { throw new Error('permanent failure'); };
    m.registerWorker('fatal', failingTask, 50, 2, 100);
    m.start();
    await new Promise(r => setTimeout(r, 500));
    const health = m.getHealth();
    m.stop();
    expect(health.workers.fatal.status).toBe('failed');
    expect(health.workers.fatal.consecutiveFailures).toBeGreaterThanOrEqual(2);
  });
});

describe('LoopWorkersManager — Metrics Task', () => {
  it('tracks totalTicks and totalErrors in stats', async () => {
    const m = createManager();
    let tickCount = 0;
    const task = async () => { tickCount++; };
    m.registerWorker('counter', task, 50);
    m.start();
    await new Promise(r => setTimeout(r, 300));
    const stats = m.getStats();
    m.stop();
    expect(stats.totalTicks).toBeGreaterThan(0);
    expect(stats.workers.counter.totalTicks).toBeGreaterThan(0);
  });
});

describe('LoopWorkersManager — Multiple Workers', () => {
  let m: LoopWorkersManager;

  beforeEach(() => {
    m = createManager();
  });

  afterEach(() => {
    m.clear();
  });

  it('runs multiple workers independently', async () => {
    const order: string[] = [];
    const t1 = async () => { order.push('a'); };
    const t2 = async () => { order.push('b'); };
    m.registerWorker('a', t1, 50);
    m.registerWorker('b', t2, 50);
    m.start();
    await new Promise(r => setTimeout(r, 300));
    m.stop();
    const totalA = order.filter(x => x === 'a').length;
    const totalB = order.filter(x => x === 'b').length;
    expect(totalA).toBeGreaterThan(0);
    expect(totalB).toBeGreaterThan(0);
    expect(order.filter(x => x === 'b').length).toBeGreaterThan(0);
  });
});

describe('LoopWorkersManager — Singleton', () => {
  it('exports a singleton instance', () => {
    expect(loopWorkersManager).toBeDefined();
    expect(loopWorkersManager).toBeInstanceOf(LoopWorkersManager);
  });
});

describe('LoopWorkersConfig — Singleton Config', () => {
  it('singleton has default config', () => {
    const cfg = loopWorkersManager.getConfig();
    expect(cfg).toBeDefined();
    expect(typeof cfg).toBe('object');
  });
});
