import { describe, it, expect, beforeEach, afterEach, mock } from 'bun:test';
import { mkdtempSync, writeFileSync, rmSync, existsSync, mkdirSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { CronScheduler } from '../../agents/advanced/cron-scheduler';
import { SchedulerFileStore, RunHistoryStore, MAX_RUN_HISTORY } from '../store';
import { SchedulerEngine, type JobExecutor } from '../engine';
import { RunEntrySchema, CronTaskRecordSchema } from '../types';
import { getDefaultSchedules } from '../seeds';

function createTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'scheduler-test-'));
  return dir;
}

function cleanupTempDir(dir: string): void {
  try { rmSync(dir, { recursive: true, force: true }); } catch {}
}

// ─── No-op executor for engine tests ─────────────────────────────

const noopExecutor: JobExecutor = async (task) => ({
  taskId: task.taskId,
  name: task.name,
  startedAt: new Date().toISOString(),
  finishedAt: new Date().toISOString(),
  durationMs: 1,
  success: true,
  error: null,
});

// ─── Helpers ─────────────────────────────────────────────────────

function createScheduler(tasks?: Array<{ name: string; agentId: string; cronExpression: string }>) {
  const s = new CronScheduler();
  if (tasks) {
    for (const t of tasks) s.registerTask(t);
  }
  return s;
}

function createEngine(scheduler: CronScheduler, executor?: JobExecutor) {
  const dir = createTempDir();
  const history = new RunHistoryStore(dir);
  const engine = new SchedulerEngine(scheduler, history, executor ?? noopExecutor);
  return { dir, history, engine, cleanup: () => cleanupTempDir(dir) };
}

// ─────────────────────────────────────────────────────────────────
// SchedulerFileStore Tests
// ─────────────────────────────────────────────────────────────────

describe('SchedulerFileStore', () => {
  let tempDir: string;

  beforeEach(() => { tempDir = createTempDir(); });
  afterEach(() => cleanupTempDir(tempDir));

  it('creates default data when file missing', () => {
    const store = new SchedulerFileStore({ dataDir: tempDir });
    const data = store.loadData();
    expect(data.tasks).toEqual([]);
    expect(data.taskRunCount).toBe(0);
    expect(data.config.checkIntervalMs).toBe(60000);
  });

  it('persists and reloads tasks', () => {
    const store1 = new SchedulerFileStore({ dataDir: tempDir });
    const s = createScheduler([{ name: 't1', agentId: 'a1', cronExpression: '* * * * *' }]);
    store1.saveData({
      tasks: s.getAllTasks(),
      taskRunCount: 1,
      config: s.getConfig(),
    });

    const store2 = new SchedulerFileStore({ dataDir: tempDir });
    const data2 = store2.loadData();
    expect(data2.tasks.length).toBe(1);
    expect(data2.tasks[0].name).toBe('t1');
    expect(data2.taskRunCount).toBe(1);
  });

  it('recovers from corrupt JSON', () => {
    const store = new SchedulerFileStore({ dataDir: tempDir });
    writeFileSync(store['filePath'], '{corrupt}', 'utf-8');
    const data = store.loadData();
    expect(data.tasks).toEqual([]);
    expect(data.config.checkIntervalMs).toBe(60000);
  });

  it('persists config changes', () => {
    const store1 = new SchedulerFileStore({ dataDir: tempDir });
    store1.saveData({ tasks: [], taskRunCount: 0, config: { checkIntervalMs: 30000, maxTaskRuns: 5 } });

    const store2 = new SchedulerFileStore({ dataDir: tempDir });
    const data = store2.loadData();
    expect(data.config.checkIntervalMs).toBe(30000);
    expect(data.config.maxTaskRuns).toBe(5);
  });
});

// ─────────────────────────────────────────────────────────────────
// RunHistoryStore Tests
// ─────────────────────────────────────────────────────────────────

describe('RunHistoryStore', () => {
  let tempDir: string;

  beforeEach(() => { tempDir = createTempDir(); });
  afterEach(() => cleanupTempDir(tempDir));

  it('starts empty', () => {
    const store = new RunHistoryStore(tempDir);
    expect(store.getAll()).toEqual([]);
  });

  it('appends and retrieves entries', () => {
    const store = new RunHistoryStore(tempDir);
    store.append({
      taskId: 't1', name: 'test', agentId: 'a1',
      startedAt: '2026-01-01T00:00:00Z', finishedAt: '2026-01-01T00:01:00Z',
      durationMs: 60000, success: true, error: null, triggeredBy: 'cron',
    });
    expect(store.getAll().length).toBe(1);
    expect(store.getAll()[0].taskId).toBe('t1');
    expect(store.getAll()[0].success).toBe(true);
  });

  it('persists across instances', () => {
    const store1 = new RunHistoryStore(tempDir);
    store1.append({ taskId: 't1', name: 'test', agentId: 'a1', startedAt: new Date().toISOString(), finishedAt: new Date().toISOString(), durationMs: 100, success: true, error: null, triggeredBy: 'cron' });

    const store2 = new RunHistoryStore(tempDir);
    expect(store2.getAll().length).toBe(1);
    expect(store2.getAll()[0].taskId).toBe('t1');
  });

  it('evicts old entries beyond MAX_RUN_HISTORY', { timeout: 30000 }, () => {
    const store = new RunHistoryStore(tempDir);
    for (let i = 0; i < MAX_RUN_HISTORY + 50; i++) {
      store.append({ taskId: `t${i}`, name: `test-${i}`, agentId: 'a1', startedAt: new Date().toISOString(), finishedAt: new Date().toISOString(), durationMs: i, success: true, error: null, triggeredBy: 'cron' });
    }
    expect(store.getAll().length).toBe(MAX_RUN_HISTORY);
    expect(store.getAll()[0].taskId).toBe('t50');
  });

  it('returns recent N entries', () => {
    const store = new RunHistoryStore(tempDir);
    for (let i = 0; i < 10; i++) {
      store.append({ taskId: `t${i}`, name: `test-${i}`, agentId: 'a1', startedAt: new Date().toISOString(), finishedAt: new Date().toISOString(), durationMs: i, success: true, error: null, triggeredBy: 'cron' });
    }
    expect(store.getRecent(3).length).toBe(3);
    expect(store.getRecent(3)[0].taskId).toBe('t7');
  });

  it('filters by taskId', () => {
    const store = new RunHistoryStore(tempDir);
    store.append({ taskId: 't1', name: 'test', agentId: 'a1', startedAt: new Date().toISOString(), finishedAt: new Date().toISOString(), durationMs: 100, success: true, error: null, triggeredBy: 'cron' });
    store.append({ taskId: 't2', name: 'test2', agentId: 'a2', startedAt: new Date().toISOString(), finishedAt: new Date().toISOString(), durationMs: 200, success: true, error: null, triggeredBy: 'cron' });
    expect(store.getByTaskId('t1').length).toBe(1);
    expect(store.getByTaskId('nonexistent').length).toBe(0);
  });

  it('clears all entries', () => {
    const store = new RunHistoryStore(tempDir);
    store.append({ taskId: 't1', name: 'test', agentId: 'a1', startedAt: new Date().toISOString(), finishedAt: new Date().toISOString(), durationMs: 100, success: true, error: null, triggeredBy: 'cron' });
    store.clear();
    expect(store.getAll().length).toBe(0);
  });

  it('handles corrupt lines gracefully', () => {
    const filePath = join(tempDir, 'run-history.jsonl');
    writeFileSync(filePath, '{corrupt}\n{"taskId":"valid","name":"ok","agentId":"a1","startedAt":"2026-01-01T00:00:00Z","finishedAt":"2026-01-01T00:01:00Z","durationMs":1000,"success":true,"error":null}\n', 'utf-8');
    const store = new RunHistoryStore(tempDir);
    expect(store.getAll().length).toBe(1);
    expect(store.getAll()[0].taskId).toBe('valid');
  });

  it('returns health info', () => {
    const store = new RunHistoryStore(tempDir);
    store.append({ taskId: 't1', name: 'test', agentId: 'a1', startedAt: new Date().toISOString(), finishedAt: new Date().toISOString(), durationMs: 100, success: true, error: null, triggeredBy: 'cron' });
    const health = store.health();
    expect(health.entryCount).toBe(1);
    expect(health.filePath).toContain('run-history.jsonl');
  });
});

// ─────────────────────────────────────────────────────────────────
// SchedulerEngine Tests
// ─────────────────────────────────────────────────────────────────

describe('SchedulerEngine', () => {
  it('starts not running initially', () => {
    const f = createEngine(createScheduler());
    expect(f.engine.isRunning).toBe(false);
    expect(f.engine.uptimeMs).toBe(0);
    f.cleanup();
  });

  it('start sets isRunning true', () => {
    const f = createEngine(createScheduler());
    f.engine.start();
    expect(f.engine.isRunning).toBe(true);
    f.engine.stop();
    f.cleanup();
  });

  it('stop sets isRunning false', () => {
    const f = createEngine(createScheduler());
    f.engine.start();
    expect(f.engine.isRunning).toBe(true);
    f.engine.stop();
    expect(f.engine.isRunning).toBe(false);
    f.cleanup();
  });

  it('tick executes due tasks and records history', async () => {
    const s = createScheduler([{ name: 'every-minute', agentId: 'a1', cronExpression: '* * * * *' }]);
    const f = createEngine(s);
    await f.engine.tick();
    expect(f.history.getAll().length).toBe(1);
    expect(f.history.getAll()[0].name).toBe('every-minute');
    expect(f.history.getAll()[0].success).toBe(true);
    f.cleanup();
  });

  it('does not execute disabled tasks', async () => {
    const s = createScheduler();
    s.registerTask({ name: 'disabled', agentId: 'a1', cronExpression: '* * * * *', enabled: false });
    const f = createEngine(s);
    await f.engine.tick();
    expect(f.history.getAll().length).toBe(0);
    f.cleanup();
  });

  it('skips currently running task', async () => {
    const s = createScheduler([{ name: 'every-minute', agentId: 'a1', cronExpression: '* * * * *' }]);
    const f = createEngine(s);
    f.engine['runningTasks'].add(s.getAllTasks()[0].taskId);
    await f.engine.tick();
    expect(f.history.getAll().length).toBe(0);
    f.cleanup();
  });

  it('records failure when executor throws', async () => {
    const s = createScheduler([{ name: 'failing-task', agentId: 'a1', cronExpression: '* * * * *' }]);
    const failingExecutor: JobExecutor = async () => { throw new Error('Intentional failure'); };
    const f = createEngine(s, failingExecutor);
    await f.engine.tick();
    expect(f.history.getAll().length).toBe(1);
    expect(f.history.getAll()[0].success).toBe(false);
    expect(f.history.getAll()[0].error).toContain('Intentional failure');
    f.cleanup();
  });

  it('tracks running task IDs', () => {
    const s = createScheduler([{ name: 't1', agentId: 'a1', cronExpression: '* * * * *' }]);
    const f = createEngine(s);
    const taskId = s.getAllTasks()[0].taskId;
    expect(f.engine.getRunningTasks()).toEqual([]);
    f.engine['runningTasks'].add(taskId);
    expect(f.engine.getRunningTasks()).toEqual([taskId]);
    f.cleanup();
  });

  it('health returns correct state', () => {
    const f = createEngine(createScheduler());
    const h = f.engine.health();
    expect(h.isRunning).toBe(false);
    expect(h.runningTasks).toBe(0);
    expect(h.historyCount).toBe(0);
    f.cleanup();
  });

  it('computes next run time for daily task', () => {
    const s = createScheduler([{ name: 'daily', agentId: 'a1', cronExpression: '0 6 * * *' }]);
    const f = createEngine(s);
    const task = s.getAllTasks()[0];
    const next = f.engine.computeNextRunTime(task);
    expect(next).not.toBeNull();
    expect(next!.getUTCHours()).toBe(6);
    expect(next!.getUTCMinutes()).toBe(0);
    f.cleanup();
  });

  it('returns null for disabled task next run', () => {
    const s = createScheduler();
    s.registerTask({ name: 'disabled', agentId: 'a1', cronExpression: '* * * * *', enabled: false });
    const f = createEngine(s);
    const task = s.getAllTasks()[0];
    expect(f.engine.computeNextRunTime(task)).toBeNull();
    f.cleanup();
  });

  it('returns null for maxed-out task next run', () => {
    const s = createScheduler();
    const t = s.registerTask({ name: 'limited', agentId: 'a1', cronExpression: '* * * * *', maxRuns: 1 });
    s.markTaskRun(t.taskId);
    const f = createEngine(s);
    expect(f.engine.computeNextRunTime(s.getTask(t.taskId)!)).toBeNull();
    f.cleanup();
  });

  it('start runs tick immediately', async () => {
    const s = createScheduler([{ name: 'every-minute', agentId: 'a1', cronExpression: '* * * * *' }]);
    const f = createEngine(s);
    f.engine.start();
    await new Promise(r => setTimeout(r, 50));
    f.engine.stop();
    expect(f.history.getAll().length).toBeGreaterThanOrEqual(1);
    f.cleanup();
  });
});

// ─────────────────────────────────────────────────────────────────
// Seeds Tests
// ─────────────────────────────────────────────────────────────────

describe('Seeds', () => {
  it('returns 9 default schedules', () => {
    const seeds = getDefaultSchedules();
    expect(seeds.length).toBe(9);
  });

  it('all seeds have valid cron expressions', () => {
    const seeds = getDefaultSchedules();
    for (const s of seeds) {
      expect(s.cronExpression.split(' ').length).toBe(5);
      expect(s.name).toBeTruthy();
      expect(s.agentId).toBeTruthy();
    }
  });

  it('includes all expected schedule names', () => {
    const seeds = getDefaultSchedules();
    const names = seeds.map(s => s.name);
    expect(names).toContain('morning-briefing');
    expect(names).toContain('revenue-sync');
    expect(names).toContain('backup');
    expect(names).toContain('health-check');
    expect(names).toContain('seo-content');
    expect(names).toContain('customer-followup');
    expect(names).toContain('anomaly-scan');
    expect(names).toContain('cost-scan');
    expect(names).toContain('cleanup-stale-sessions');
  });
});

// ─────────────────────────────────────────────────────────────────
// Type Validation Tests
// ─────────────────────────────────────────────────────────────────

describe('RunEntry Schema', () => {
  it('validates a valid entry', () => {
    const result = RunEntrySchema.parse({
      taskId: 't1', name: 'test', agentId: 'a1',
      startedAt: '2026-01-01T00:00:00Z', finishedAt: '2026-01-01T00:01:00Z',
      durationMs: 60000, success: true,
    });
    expect(result.taskId).toBe('t1');
    expect(result.error).toBeNull();
    expect(result.triggeredBy).toBe('cron');
  });

  it('rejects missing required fields', () => {
    expect(() => RunEntrySchema.parse({})).toThrow();
  });

  it('accepts optional error and custom trigger', () => {
    const result = RunEntrySchema.parse({
      taskId: 't1', name: 'test', agentId: 'a1',
      startedAt: '2026-01-01T00:00:00Z', finishedAt: '2026-01-01T00:01:00Z',
      durationMs: 60000, success: false, error: 'timeout', triggeredBy: 'manual',
    });
    expect(result.error).toBe('timeout');
    expect(result.triggeredBy).toBe('manual');
  });
});
