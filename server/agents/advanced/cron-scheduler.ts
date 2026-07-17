import { randomUUID } from 'crypto';
import { z } from 'zod';
import { cronMatches } from '../../sop/engine';

// ─── Schemas ──────────────────────────────────────────────────────

export const CronTaskSpecSchema = z.object({
  taskId: z.string().optional(),
  name: z.string().min(1),
  agentId: z.string().min(1),
  cronExpression: z.string().min(1),
  input: z.record(z.string(), z.unknown()).default({}),
  maxRuns: z.number().int().nonnegative().optional(),
  enabled: z.boolean().default(true),
  metadata: z.record(z.string(), z.unknown()).default({}),
});
export type CronTaskSpec = z.input<typeof CronTaskSpecSchema>;

export const CronTaskRecordSchema = z.object({
  taskId: z.string(),
  name: z.string().min(1),
  agentId: z.string().min(1),
  cronExpression: z.string().min(1),
  input: z.record(z.string(), z.unknown()).default({}),
  maxRuns: z.number().int().nonnegative().nullable().default(null),
  enabled: z.boolean().default(true),
  runCount: z.number().int().nonnegative().default(0),
  lastRunAt: z.string().nullable().default(null),
  lastRunResult: z.string().nullable().default(null),
  createdAt: z.string(),
  updatedAt: z.string(),
  metadata: z.record(z.string(), z.unknown()).default({}),
});
export type CronTaskRecord = z.infer<typeof CronTaskRecordSchema>;

export const CronSchedulerConfigSchema = z.object({
  checkIntervalMs: z.number().int().positive().default(60000),
  maxTaskRuns: z.number().int().nonnegative().default(0),
});
export type CronSchedulerConfig = z.infer<typeof CronSchedulerConfigSchema>;

export const CronSchedulerStatsSchema = z.object({
  totalTasks: z.number().int().nonnegative(),
  enabledTasks: z.number().int().nonnegative(),
  totalRuns: z.number().int().nonnegative(),
  latestRunAt: z.string().nullable(),
  byAgent: z.record(z.string(), z.number().int().nonnegative()),
});
export type CronSchedulerStats = z.infer<typeof CronSchedulerStatsSchema>;

export const CronSchedulerHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'critical']),
  totalTasks: z.number().int().nonnegative(),
  enabledTasks: z.number().int().nonnegative(),
  activeTasks: z.number().int().nonnegative(),
  totalRuns: z.number().int().nonnegative(),
});
export type CronSchedulerHealth = z.infer<typeof CronSchedulerHealthSchema>;

// ─── Class ─────────────────────────────────────────────────────────

export class CronScheduler {
  private config: CronSchedulerConfig;
  private tasks: Map<string, CronTaskRecord> = new Map();
  private taskRunCount: number = 0;

  constructor(config?: Partial<CronSchedulerConfig>) {
    this.config = CronSchedulerConfigSchema.parse(config ?? {});
  }

  getConfig(): CronSchedulerConfig {
    return { ...this.config };
  }

  updateConfig(partial: Partial<CronSchedulerConfig>): CronSchedulerConfig {
    this.config = CronSchedulerConfigSchema.parse({ ...this.config, ...partial });
    return this.getConfig();
  }

  registerTask(spec: CronTaskSpec): CronTaskRecord {
    const parsed = CronTaskSpecSchema.parse(spec);
    const now = new Date().toISOString();
    const record: CronTaskRecord = {
      taskId: parsed.taskId ?? randomUUID(),
      name: parsed.name,
      agentId: parsed.agentId,
      cronExpression: parsed.cronExpression,
      input: parsed.input,
      maxRuns: parsed.maxRuns ?? null,
      enabled: parsed.enabled,
      runCount: 0,
      lastRunAt: null,
      lastRunResult: null,
      createdAt: now,
      updatedAt: now,
      metadata: parsed.metadata,
    };
    this.tasks.set(record.taskId, record);
    return { ...record };
  }

  removeTask(taskId: string): boolean {
    return this.tasks.delete(taskId);
  }

  getTask(taskId: string): CronTaskRecord | undefined {
    return this.tasks.get(taskId);
  }

  getAllTasks(): CronTaskRecord[] {
    return Array.from(this.tasks.values());
  }

  getEnabledTasks(): CronTaskRecord[] {
    return Array.from(this.tasks.values()).filter(t => t.enabled);
  }

  getDueTasks(now: Date = new Date()): CronTaskRecord[] {
    return this.getEnabledTasks().filter(task => {
      if (task.maxRuns !== null && task.runCount >= task.maxRuns) return false;
      return cronMatches(task.cronExpression, now);
    });
  }

  markTaskRun(taskId: string, result?: string): CronTaskRecord | undefined {
    const task = this.tasks.get(taskId);
    if (!task) return undefined;
    task.runCount += 1;
    task.lastRunAt = new Date().toISOString();
    task.lastRunResult = result ?? null;
    task.updatedAt = new Date().toISOString();
    this.taskRunCount += 1;
    if (task.maxRuns !== null && task.runCount >= task.maxRuns) {
      task.enabled = false;
    }
    return { ...task };
  }

  getStats(): CronSchedulerStats {
    const allTasks = this.getAllTasks();
    const byAgent: Record<string, number> = {};
    for (const t of allTasks) {
      byAgent[t.agentId] = (byAgent[t.agentId] || 0) + 1;
    }
    const dates = allTasks.map(t => t.lastRunAt).filter(Boolean) as string[];
    dates.sort();
    return {
      totalTasks: allTasks.length,
      enabledTasks: allTasks.filter(t => t.enabled).length,
      totalRuns: this.taskRunCount,
      latestRunAt: dates.length > 0 ? dates[dates.length - 1] : null,
      byAgent,
    };
  }

  getHealth(): CronSchedulerHealth {
    const all = this.getAllTasks();
    const enabled = all.filter(t => t.enabled);
    const active = enabled.filter(t => t.runCount > 0);
    const status: CronSchedulerHealth['status'] =
      all.length === 0 ? 'degraded' :
      enabled.length === 0 ? 'degraded' :
      'healthy';
    return {
      status,
      totalTasks: all.length,
      enabledTasks: enabled.length,
      activeTasks: active.length,
      totalRuns: this.taskRunCount,
    };
  }

  exportData(): { config: CronSchedulerConfig; tasks: CronTaskRecord[]; taskRunCount: number } {
    return {
      config: { ...this.config },
      tasks: this.getAllTasks().map(t => ({ ...t })),
      taskRunCount: this.taskRunCount,
    };
  }

  importData(data: { config?: CronSchedulerConfig; tasks?: CronTaskRecord[]; taskRunCount?: number }): { tasks: number } {
    let imported = 0;
    if (data.tasks) {
      for (const t of data.tasks) {
        const parsed = CronTaskRecordSchema.parse(t);
        this.tasks.set(parsed.taskId, parsed);
        imported++;
      }
    }
    if (data.config) {
      this.config = CronSchedulerConfigSchema.parse(data.config);
    }
    if (typeof data.taskRunCount === 'number') {
      this.taskRunCount = data.taskRunCount;
    }
    return { tasks: imported };
  }
}

export const cronScheduler = new CronScheduler();
