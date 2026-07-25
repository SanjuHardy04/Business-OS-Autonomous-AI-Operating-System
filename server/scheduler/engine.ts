import { logger } from '../observability/logger';
import { cronMatches } from '../sop/engine';
import type { CronScheduler, CronTaskRecord } from '../agents/advanced/cron-scheduler';
import type { RunHistoryStore } from './store';
import type { RunEntry, JobExecutionResult } from './types';

export type JobExecutor = (task: CronTaskRecord) => Promise<JobExecutionResult>;

export class SchedulerEngine {
  private scheduler: CronScheduler;
  private historyStore: RunHistoryStore;
  private executor: JobExecutor;
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private runningTasks: Set<string> = new Set();
  private startTime: number = 0;
  private checkIntervalMs: number;

  constructor(
    scheduler: CronScheduler,
    historyStore: RunHistoryStore,
    executor: JobExecutor,
    checkIntervalMs: number = 60000,
  ) {
    this.scheduler = scheduler;
    this.historyStore = historyStore;
    this.executor = executor;
    this.checkIntervalMs = checkIntervalMs;
  }

  get isRunning(): boolean {
    return this.intervalId !== null;
  }

  get uptimeMs(): number {
    if (!this.isRunning) return 0;
    return Date.now() - this.startTime;
  }

  start(): void {
    if (this.intervalId) return;
    this.startTime = Date.now();
    this.intervalId = setInterval(() => this.tick(), this.checkIntervalMs);
    logger.info('scheduler', 'Engine started', { checkIntervalMs: this.checkIntervalMs });
    process.nextTick(() => this.tick());
  }

  stop(): void {
    if (!this.intervalId) return;
    clearInterval(this.intervalId);
    this.intervalId = null;
    logger.info('scheduler', 'Engine stopped');
  }

  async tick(): Promise<void> {
    const now = new Date();
    const dueTasks = this.scheduler.getDueTasks(now);
    for (const task of dueTasks) {
      if (this.runningTasks.has(task.taskId)) continue;
      this.runningTasks.add(task.taskId);
      this.executeJob(task).finally(() => {
        this.runningTasks.delete(task.taskId);
      });
    }
  }

  private async executeJob(task: CronTaskRecord): Promise<void> {
    const startedAt = new Date().toISOString();
    const startMs = Date.now();

    try {
      const result = await this.executor(task);
      const entry: RunEntry = {
        taskId: task.taskId,
        name: task.name,
        agentId: task.agentId,
        startedAt,
        finishedAt: new Date().toISOString(),
        durationMs: Date.now() - startMs,
        success: result.success,
        error: result.error ?? null,
        triggeredBy: 'cron',
      };
      this.historyStore.append(entry);
      this.scheduler.markTaskRun(task.taskId, result.success ? 'success' : `error: ${result.error}`);
      logger.info('scheduler', 'Job executed', { taskId: task.taskId, name: task.name, success: result.success, durationMs: entry.durationMs });
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Unknown error';
      const entry: RunEntry = {
        taskId: task.taskId,
        name: task.name,
        agentId: task.agentId,
        startedAt,
        finishedAt: new Date().toISOString(),
        durationMs: Date.now() - startMs,
        success: false,
        error: errorMsg,
        triggeredBy: 'cron',
      };
      this.historyStore.append(entry);
      this.scheduler.markTaskRun(task.taskId, `error: ${errorMsg}`);
      logger.error('scheduler', 'Job failed', { taskId: task.taskId, name: task.name, error: errorMsg });
    }
  }

  getRunningTasks(): string[] {
    return Array.from(this.runningTasks);
  }

  health(): {
    isRunning: boolean;
    uptimeMs: number;
    runningTasks: number;
    historyCount: number;
  } {
    return {
      isRunning: this.isRunning,
      uptimeMs: this.uptimeMs,
      runningTasks: this.runningTasks.size,
      historyCount: this.historyStore.health().entryCount,
    };
  }

  computeNextRunTime(task: CronTaskRecord): Date | null {
    if (!task.enabled) return null;
    if (task.maxRuns !== null && task.runCount >= task.maxRuns) return null;
    const now = new Date();
    for (let i = 0; i < 525600; i++) {
      const candidate = new Date(now.getTime() + i * 60000);
      candidate.setSeconds(0, 0);
      if (candidate <= now) continue;
      if (candidate.getTime() - now.getTime() > 365 * 24 * 60 * 60000) break;
      if (cronMatches(task.cronExpression, candidate)) return candidate;
    }
    return null;
  }
}
