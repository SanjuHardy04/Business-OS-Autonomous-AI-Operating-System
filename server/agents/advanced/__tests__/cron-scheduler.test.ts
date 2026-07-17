import { describe, it, expect } from 'bun:test';
import { CronScheduler, cronScheduler, CronTaskSpecSchema, CronTaskRecordSchema, CronSchedulerConfigSchema, CronSchedulerStatsSchema, CronSchedulerHealthSchema } from '../cron-scheduler';

function createScheduler(config?: any) {
  return new CronScheduler(config);
}

describe('CronScheduler — Zod Schemas', () => {
  it('validates CronTaskSpec with defaults', () => {
    const result = CronTaskSpecSchema.parse({ name: 'test-task', agentId: 'agent-1', cronExpression: '* * * * *' });
    expect(result.name).toBe('test-task');
    expect(result.enabled).toBe(true);
    expect(result.input).toEqual({});
    expect(result.metadata).toEqual({});
  });

  it('validates CronTaskSpec with overrides', () => {
    const result = CronTaskSpecSchema.parse({ name: 'nightly', agentId: 'agent-2', cronExpression: '0 0 * * *', maxRuns: 10, enabled: false });
    expect(result.name).toBe('nightly');
    expect(result.maxRuns).toBe(10);
    expect(result.enabled).toBe(false);
  });

  it('validates CronTaskRecord', () => {
    const result = CronTaskRecordSchema.parse({
      taskId: 't1', name: 'test', agentId: 'a1', cronExpression: '* * * * *',
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    });
    expect(result.taskId).toBe('t1');
    expect(result.runCount).toBe(0);
  });

  it('validates CronSchedulerConfig with defaults', () => {
    const result = CronSchedulerConfigSchema.parse({});
    expect(result.checkIntervalMs).toBe(60000);
    expect(result.maxTaskRuns).toBe(0);
  });

  it('validates CronSchedulerStats', () => {
    const result = CronSchedulerStatsSchema.parse({ totalTasks: 5, enabledTasks: 3, totalRuns: 10, latestRunAt: null, byAgent: {} });
    expect(result.totalTasks).toBe(5);
  });

  it('validates CronSchedulerHealth', () => {
    const result = CronSchedulerHealthSchema.parse({ status: 'healthy', totalTasks: 5, enabledTasks: 3, activeTasks: 2, totalRuns: 10 });
    expect(result.status).toBe('healthy');
  });
});

describe('CronScheduler — Config', () => {
  it('creates with default config', () => {
    const s = createScheduler();
    const cfg = s.getConfig();
    expect(cfg.checkIntervalMs).toBe(60000);
  });

  it('creates with custom config', () => {
    const s = createScheduler({ checkIntervalMs: 30000 });
    expect(s.getConfig().checkIntervalMs).toBe(30000);
  });

  it('updates config', () => {
    const s = createScheduler();
    s.updateConfig({ checkIntervalMs: 120000 });
    expect(s.getConfig().checkIntervalMs).toBe(120000);
  });
});

describe('CronScheduler — Task Management', () => {
  it('registers a task', () => {
    const s = createScheduler();
    const task = s.registerTask({ name: 'test', agentId: 'a1', cronExpression: '* * * * *' });
    expect(task.name).toBe('test');
    expect(task.taskId).toBeDefined();
    expect(task.runCount).toBe(0);
    expect(task.enabled).toBe(true);
  });

  it('gets all tasks', () => {
    const s = createScheduler();
    s.registerTask({ name: 't1', agentId: 'a1', cronExpression: '* * * * *' });
    s.registerTask({ name: 't2', agentId: 'a2', cronExpression: '0 * * * *' });
    expect(s.getAllTasks().length).toBe(2);
  });

  it('gets task by id', () => {
    const s = createScheduler();
    const t = s.registerTask({ name: 'test', agentId: 'a1', cronExpression: '* * * * *' });
    expect(s.getTask(t.taskId)?.name).toBe('test');
  });

  it('returns undefined for unknown task', () => {
    const s = createScheduler();
    expect(s.getTask('nonexistent')).toBeUndefined();
  });

  it('removes a task', () => {
    const s = createScheduler();
    const t = s.registerTask({ name: 'test', agentId: 'a1', cronExpression: '* * * * *' });
    expect(s.removeTask(t.taskId)).toBe(true);
    expect(s.getAllTasks().length).toBe(0);
  });

  it('returns false when removing nonexistent task', () => {
    const s = createScheduler();
    expect(s.removeTask('nonexistent')).toBe(false);
  });

  it('lists only enabled tasks', () => {
    const s = createScheduler();
    s.registerTask({ name: 't1', agentId: 'a1', cronExpression: '* * * * *' });
    s.registerTask({ name: 't2', agentId: 'a2', cronExpression: '* * * * *', enabled: false });
    expect(s.getEnabledTasks().length).toBe(1);
  });
});

describe('CronScheduler — Due Tasks', () => {
  it('returns due tasks based on cron expression', () => {
    const s = createScheduler();
    s.registerTask({ name: 'every-minute', agentId: 'a1', cronExpression: '* * * * *' });
    s.registerTask({ name: 'daily', agentId: 'a2', cronExpression: '0 0 * * *' });
    const due = s.getDueTasks(new Date('2026-07-07T10:30:00Z'));
    expect(due.length).toBe(1);
    expect(due[0].name).toBe('every-minute');
  });

  it('does not return disabled tasks', () => {
    const s = createScheduler();
    s.registerTask({ name: 'disabled-task', agentId: 'a1', cronExpression: '* * * * *', enabled: false });
    expect(s.getDueTasks(new Date()).length).toBe(0);
  });

  it('does not return tasks past maxRuns', () => {
    const s = createScheduler();
    const t = s.registerTask({ name: 'limited', agentId: 'a1', cronExpression: '* * * * *', maxRuns: 1 });
    s.markTaskRun(t.taskId);
    expect(s.getDueTasks(new Date()).length).toBe(0);
  });
});

describe('CronScheduler — Mark Task Run', () => {
  it('increments runCount on mark', () => {
    const s = createScheduler();
    const t = s.registerTask({ name: 'test', agentId: 'a1', cronExpression: '* * * * *' });
    s.markTaskRun(t.taskId);
    expect(s.getTask(t.taskId)?.runCount).toBe(1);
  });

  it('disables task when maxRuns reached', () => {
    const s = createScheduler();
    const t = s.registerTask({ name: 'limited', agentId: 'a1', cronExpression: '* * * * *', maxRuns: 2 });
    s.markTaskRun(t.taskId);
    s.markTaskRun(t.taskId);
    expect(s.getTask(t.taskId)?.enabled).toBe(false);
  });

  it('stores lastRunResult', () => {
    const s = createScheduler();
    const t = s.registerTask({ name: 'test', agentId: 'a1', cronExpression: '* * * * *' });
    s.markTaskRun(t.taskId, 'completed');
    expect(s.getTask(t.taskId)?.lastRunResult).toBe('completed');
  });

  it('returns undefined for unknown task', () => {
    const s = createScheduler();
    expect(s.markTaskRun('nonexistent')).toBeUndefined();
  });
});

describe('CronScheduler — Stats & Health', () => {
  it('reports zero stats initially', () => {
    const s = createScheduler();
    const stats = s.getStats();
    expect(stats.totalTasks).toBe(0);
    expect(stats.totalRuns).toBe(0);
  });

  it('tracks total tasks', () => {
    const s = createScheduler();
    s.registerTask({ name: 't1', agentId: 'a1', cronExpression: '* * * * *' });
    s.registerTask({ name: 't2', agentId: 'a2', cronExpression: '0 * * * *' });
    expect(s.getStats().totalTasks).toBe(2);
  });

  it('reports health as degraded with zero tasks', () => {
    const s = createScheduler();
    expect(s.getHealth().status).toBe('degraded');
  });

  it('reports healthy with registered tasks', () => {
    const s = createScheduler();
    s.registerTask({ name: 't1', agentId: 'a1', cronExpression: '* * * * *' });
    expect(s.getHealth().status).toBe('healthy');
  });

  it('tracks byAgent in stats', () => {
    const s = createScheduler();
    s.registerTask({ name: 't1', agentId: 'agent-x', cronExpression: '* * * * *' });
    s.registerTask({ name: 't2', agentId: 'agent-x', cronExpression: '0 * * * *' });
    const stats = s.getStats();
    expect(stats.byAgent['agent-x']).toBe(2);
  });
});

describe('CronScheduler — Export/Import', () => {
  it('exports full state', () => {
    const s = createScheduler();
    const t = s.registerTask({ name: 'export-test', agentId: 'a1', cronExpression: '* * * * *' });
    s.markTaskRun(t.taskId);
    const data = s.exportData();
    expect(data.tasks.length).toBe(1);
    expect(data.taskRunCount).toBe(1);
  });

  it('imports tasks and state', () => {
    const s1 = createScheduler();
    const t = s1.registerTask({ name: 'import-test', agentId: 'a1', cronExpression: '* * * * *' });
    const data = s1.exportData();

    const s2 = createScheduler();
    const result = s2.importData(data);
    expect(result.tasks).toBe(1);
    expect(s2.getTask(t.taskId)?.name).toBe('import-test');
  });

  it('import preserves config', () => {
    const s1 = createScheduler({ checkIntervalMs: 99999 });
    const data = s1.exportData();

    const s2 = createScheduler();
    s2.importData(data);
    expect(s2.getConfig().checkIntervalMs).toBe(99999);
  });
});

describe('CronScheduler — Singleton', () => {
  it('is an instance of CronScheduler', () => {
    expect(cronScheduler).toBeInstanceOf(CronScheduler);
  });
});

describe('CronScheduler — Edge Cases', () => {
  it('generates unique taskId when not provided', () => {
    const s = createScheduler();
    const t1 = s.registerTask({ name: 't1', agentId: 'a1', cronExpression: '* * * * *' });
    const t2 = s.registerTask({ name: 't2', agentId: 'a1', cronExpression: '* * * * *' });
    expect(t1.taskId).not.toBe(t2.taskId);
  });

  it('preserves provided taskId', () => {
    const s = createScheduler();
    const t = s.registerTask({ name: 'test', agentId: 'a1', cronExpression: '* * * * *', taskId: 'my-custom-id' });
    expect(t.taskId).toBe('my-custom-id');
  });

  it('handles empty task list gracefully', () => {
    const s = createScheduler();
    expect(s.getDueTasks()).toEqual([]);
    expect(s.getStats().totalTasks).toBe(0);
    expect(s.getHealth().totalTasks).toBe(0);
  });

  it('handles multiple runs across tasks', () => {
    const s = createScheduler();
    const t1 = s.registerTask({ name: 't1', agentId: 'a1', cronExpression: '* * * * *' });
    const t2 = s.registerTask({ name: 't2', agentId: 'a2', cronExpression: '* * * * *' });
    s.markTaskRun(t1.taskId);
    s.markTaskRun(t1.taskId);
    s.markTaskRun(t2.taskId);
    expect(s.getStats().totalRuns).toBe(3);
  });
});
