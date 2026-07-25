import { logger } from '../observability/logger';
import { getSubDir } from '../config';
import { cronScheduler } from '../agents/advanced/cron-scheduler';
import type { CronTaskRecord } from '../agents/advanced/cron-scheduler';
import { SchedulerFileStore, RunHistoryStore } from './store';
import { SchedulerEngine, type JobExecutor } from './engine';
import { getDefaultSchedules } from './seeds';

let fileStore: SchedulerFileStore | null = null;
let historyStore: RunHistoryStore | null = null;
let engine: SchedulerEngine | null = null;

export function getFileStore(): SchedulerFileStore | null {
  return fileStore;
}

export function getHistoryStore(): RunHistoryStore | null {
  return historyStore;
}

export function getEngine(): SchedulerEngine | null {
  return engine;
}

export function initScheduler(executor?: JobExecutor): { engine: SchedulerEngine; store: SchedulerFileStore; history: RunHistoryStore } {
  const baseDir = getSubDir('scheduler');

  fileStore = new SchedulerFileStore({ dataDir: baseDir });
  const data = fileStore.loadData();

  cronScheduler.updateConfig(data.config);
  for (const task of data.tasks) {
    cronScheduler.registerTask(task);
  }
  cronScheduler.importData({ taskRunCount: data.taskRunCount });

  if (data.tasks.length === 0) {
    const defaults = getDefaultSchedules();
    for (const spec of defaults) {
      cronScheduler.registerTask(spec);
    }
    logger.info('scheduler', `Auto-seeded ${defaults.length} default schedules`);
  }

  historyStore = new RunHistoryStore(baseDir);

  const defaultExecutor: JobExecutor = async (task: CronTaskRecord) => {
    return {
      taskId: task.taskId,
      name: task.name,
      startedAt: new Date().toISOString(),
      finishedAt: new Date().toISOString(),
      durationMs: 0,
      success: true,
      error: null,
    };
  };

  engine = new SchedulerEngine(
    cronScheduler,
    historyStore,
    executor ?? defaultExecutor,
    data.config.checkIntervalMs,
  );

  return { engine, store: fileStore, history: historyStore };
}

export function persistSchedulerState(): void {
  if (!fileStore) return;
  const tasks = cronScheduler.getAllTasks();
  const config = cronScheduler.getConfig();
  const exported = cronScheduler.exportData();
  fileStore.saveData({
    tasks,
    taskRunCount: exported.taskRunCount,
    config,
  });
}

export function shutdownScheduler(): void {
  if (engine) {
    engine.stop();
  }
  persistSchedulerState();
  logger.info('scheduler', 'Scheduler shut down');
}
