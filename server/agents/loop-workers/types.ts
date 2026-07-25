import { z } from 'zod';

export const LoopWorkerStatusSchema = z.enum(['running', 'stopped', 'failed', 'backoff']);
export type LoopWorkerStatus = z.infer<typeof LoopWorkerStatusSchema>;

export const WorkerRunHistoryEntrySchema = z.object({
  startedAt: z.string(),
  finishedAt: z.string(),
  durationMs: z.number().nonnegative(),
  success: z.boolean(),
  error: z.string().nullable(),
});
export type WorkerRunHistoryEntry = z.infer<typeof WorkerRunHistoryEntrySchema>;

export interface LoopWorkerMeta {
  name: string;
  intervalMs: number;
  status: LoopWorkerStatus;
  consecutiveFailures: number;
  totalTicks: number;
  totalErrors: number;
  lastTickAt: string | null;
  lastError: string | null;
  uptimeMs: number;
  backoffDelayMs: number;
}

export interface LoopWorkersConfig {
  monitoringLoop: {
    enabled: boolean;
    intervalMs: number;
    maxConsecutiveFailures: number;
    backoffMaxMs: number;
  };
  queueProcessor: {
    enabled: boolean;
    pollIntervalMs: number;
    maxConcurrent: number;
    maxConsecutiveFailures: number;
    backoffMaxMs: number;
  };
  anomalyDetector: {
    enabled: boolean;
    intervalMs: number;
    maxConsecutiveFailures: number;
    backoffMaxMs: number;
  };
  agentHeartbeat: {
    enabled: boolean;
    intervalMs: number;
    maxConsecutiveFailures: number;
    backoffMaxMs: number;
  };
}

export const DEFAULT_LOOP_WORKERS_CONFIG: LoopWorkersConfig = {
  monitoringLoop: {
    enabled: true,
    intervalMs: 30_000,
    maxConsecutiveFailures: 10,
    backoffMaxMs: 30_000,
  },
  queueProcessor: {
    enabled: true,
    pollIntervalMs: 500,
    maxConcurrent: 5,
    maxConsecutiveFailures: 10,
    backoffMaxMs: 30_000,
  },
  anomalyDetector: {
    enabled: true,
    intervalMs: 60_000,
    maxConsecutiveFailures: 10,
    backoffMaxMs: 30_000,
  },
  agentHeartbeat: {
    enabled: true,
    intervalMs: 10_000,
    maxConsecutiveFailures: 10,
    backoffMaxMs: 30_000,
  },
};

export interface LoopWorkersHealth {
  overall: 'healthy' | 'degraded' | 'critical';
  workers: Record<string, LoopWorkerMeta>;
  startedAt: string | null;
}

export interface LoopWorkersStats {
  totalTicks: number;
  totalErrors: number;
  workers: Record<string, {
    totalTicks: number;
    totalErrors: number;
    consecutiveFailures: number;
    uptimeMs: number;
    status: LoopWorkerStatus;
  }>;
}

export const WorkerTaskSchema = z.object({
  id: z.string(),
  name: z.string(),
  status: z.enum(['queued', 'running', 'completed', 'failed']),
  startedAt: z.string().optional(),
  completedAt: z.string().optional(),
  error: z.string().optional(),
});
export type WorkerTask = z.infer<typeof WorkerTaskSchema>;
