import { z } from 'zod';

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

export const RunEntrySchema = z.object({
  taskId: z.string(),
  name: z.string(),
  agentId: z.string(),
  startedAt: z.string(),
  finishedAt: z.string(),
  durationMs: z.number().int().nonnegative(),
  success: z.boolean(),
  error: z.string().nullable().default(null),
  triggeredBy: z.string().default('cron'),
});
export type RunEntry = z.infer<typeof RunEntrySchema>;

export const SchedulerDataSchema = z.object({
  tasks: z.array(CronTaskRecordSchema),
  taskRunCount: z.number().int().nonnegative(),
  config: CronSchedulerConfigSchema,
});
export type SchedulerData = z.infer<typeof SchedulerDataSchema>;

export const SchedulerStatsSchema = z.object({
  totalTasks: z.number().int().nonnegative(),
  enabledTasks: z.number().int().nonnegative(),
  totalRuns: z.number().int().nonnegative(),
  latestRunAt: z.string().nullable(),
  byAgent: z.record(z.string(), z.number().int().nonnegative()),
  isRunning: z.boolean(),
  uptimeMs: z.number().int().nonnegative(),
  historyCount: z.number().int().nonnegative(),
});
export type SchedulerStats = z.infer<typeof SchedulerStatsSchema>;

export const SchedulerHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'critical']),
  totalTasks: z.number().int().nonnegative(),
  enabledTasks: z.number().int().nonnegative(),
  activeTasks: z.number().int().nonnegative(),
  totalRuns: z.number().int().nonnegative(),
  isRunning: z.boolean(),
  historyCount: z.number().int().nonnegative(),
});
export type SchedulerHealth = z.infer<typeof SchedulerHealthSchema>;

export const JobExecutionResultSchema = z.object({
  taskId: z.string(),
  name: z.string(),
  startedAt: z.string(),
  finishedAt: z.string(),
  durationMs: z.number().int().nonnegative(),
  success: z.boolean(),
  error: z.string().nullable().default(null),
});
export type JobExecutionResult = z.infer<typeof JobExecutionResultSchema>;
