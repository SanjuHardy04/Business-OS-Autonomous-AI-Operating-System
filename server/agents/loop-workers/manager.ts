import { logger } from '../../observability/logger';
import type { LoopWorkerMeta, LoopWorkersConfig, LoopWorkersHealth, LoopWorkersStats, LoopWorkerStatus } from './types';
import { DEFAULT_LOOP_WORKERS_CONFIG } from './types';

type WorkerTask = () => Promise<unknown>;

interface WorkerRegistration {
  name: string;
  task: WorkerTask;
  intervalMs: number;
  maxConsecutiveFailures: number;
  backoffMaxMs: number;
}

interface WorkerHandle {
  meta: LoopWorkerMeta;
  intervalId: ReturnType<typeof setInterval> | null;
  registration: WorkerRegistration;
  startedAt: number;
}

function backoffDelay(consecutiveFailures: number, maxMs: number): number {
  if (consecutiveFailures <= 0) return 0;
  const delay = Math.min(1000 * Math.pow(2, consecutiveFailures - 1), maxMs);
  return delay;
}

export class LoopWorkersManager {
  private workers = new Map<string, WorkerHandle>();
  private _startedAt: number | null = null;
  private _stopping = false;
  private config: LoopWorkersConfig = DEFAULT_LOOP_WORKERS_CONFIG;

  registerWorker(
    name: string,
    task: WorkerTask,
    intervalMs: number,
    maxConsecutiveFailures = 10,
    backoffMaxMs = 30_000,
  ): void {
    if (this.workers.has(name)) {
      logger.warn('LOOP-WORKERS', `Worker "${name}" already registered, skipping`);
      return;
    }
    this.workers.set(name, {
      meta: {
        name,
        intervalMs,
        status: 'stopped',
        consecutiveFailures: 0,
        totalTicks: 0,
        totalErrors: 0,
        lastTickAt: null,
        lastError: null,
        uptimeMs: 0,
        backoffDelayMs: 0,
      },
      intervalId: null,
      registration: { name, task, intervalMs, maxConsecutiveFailures, backoffMaxMs },
      startedAt: 0,
    });
  }

  start(): void {
    this._stopping = false;
    this._startedAt = Date.now();
    for (const [name, handle] of this.workers) {
      this.startWorkerInternal(name, handle);
    }
    logger.info('LOOP-WORKERS', `Started ${this.workers.size} workers`);
  }

  stop(): void {
    this._stopping = true;
    for (const [name, handle] of this.workers) {
      this.stopWorkerInternal(handle);
    }
    logger.info('LOOP-WORKERS', 'All workers stopped');
  }

  startWorker(name: string): boolean {
    const handle = this.workers.get(name);
    if (!handle) return false;
    if (handle.meta.status === 'running') return true;
    this.startWorkerInternal(name, handle);
    return true;
  }

  stopWorker(name: string): boolean {
    const handle = this.workers.get(name);
    if (!handle) return false;
    this.stopWorkerInternal(handle);
    return true;
  }

  restartWorker(name: string): boolean {
    const handle = this.workers.get(name);
    if (!handle) return false;
    this.stopWorkerInternal(handle);
    this.startWorkerInternal(name, handle);
    return true;
  }

  updateConfig(config: Partial<LoopWorkersConfig>): void {
    this.config = { ...this.config, ...config };
  }

  getConfig(): LoopWorkersConfig {
    return { ...this.config };
  }

  getHealth(): LoopWorkersHealth {
    const workers: Record<string, LoopWorkerMeta> = {};
    let degradedCount = 0;
    let criticalCount = 0;

    for (const [name, handle] of this.workers) {
      const h: LoopWorkerMeta = { ...handle.meta };
      if (handle.startedAt > 0) {
        h.uptimeMs = Date.now() - handle.startedAt;
      }
      workers[name] = h;
      if (h.status === 'failed') criticalCount++;
      else if (h.status === 'backoff') degradedCount++;
    }

    let overall: 'healthy' | 'degraded' | 'critical';
    if (criticalCount > 0) overall = 'critical';
    else if (degradedCount > 0) overall = 'degraded';
    else overall = 'healthy';

    return {
      overall,
      workers,
      startedAt: this._startedAt ? new Date(this._startedAt).toISOString() : null,
    };
  }

  getStats(): LoopWorkersStats {
    const workers: LoopWorkersStats['workers'] = {};
    for (const [name, handle] of this.workers) {
      workers[name] = {
        totalTicks: handle.meta.totalTicks,
        totalErrors: handle.meta.totalErrors,
        consecutiveFailures: handle.meta.consecutiveFailures,
        uptimeMs: handle.startedAt > 0 ? Date.now() - handle.startedAt : 0,
        status: handle.meta.status,
      };
    }
    const allStats = Object.values(workers);
    return {
      totalTicks: allStats.reduce((s, w) => s + w.totalTicks, 0),
      totalErrors: allStats.reduce((s, w) => s + w.totalErrors, 0),
      workers,
    };
  }

  isRunning(name: string): boolean {
    return this.workers.get(name)?.meta.status === 'running';
  }

  getWorkerCount(): number {
    return this.workers.size;
  }

  clear(): void {
    this.stop();
    this.workers.clear();
    this._startedAt = null;
  }

  private startWorkerInternal(name: string, handle: WorkerHandle): void {
    if (handle.intervalId !== null) {
      clearInterval(handle.intervalId);
    }
    handle.startedAt = Date.now();
    handle.meta.status = 'running';
    handle.meta.consecutiveFailures = 0;
    handle.meta.backoffDelayMs = 0;

    const run = async () => {
      if (this._stopping) return;
      try {
        await handle.registration.task();
        handle.meta.totalTicks++;
        handle.meta.consecutiveFailures = 0;
        handle.meta.backoffDelayMs = 0;
        handle.meta.lastTickAt = new Date().toISOString();
        if (handle.meta.status === 'backoff' || handle.meta.status === 'failed') {
          handle.meta.status = 'running';
        }
      } catch (err) {
        handle.meta.totalErrors++;
        handle.meta.consecutiveFailures++;
        const errMsg = (err as Error)?.message ?? String(err);
        handle.meta.lastError = errMsg;
        handle.meta.lastTickAt = new Date().toISOString();
        handle.meta.backoffDelayMs = backoffDelay(handle.meta.consecutiveFailures, handle.registration.backoffMaxMs);

        if (handle.meta.consecutiveFailures >= handle.registration.maxConsecutiveFailures) {
          handle.meta.status = 'failed';
          logger.error('LOOP-WORKERS', `Worker "${name}" failed after ${handle.meta.consecutiveFailures} consecutive errors`, { error: errMsg });
        } else {
          handle.meta.status = 'backoff';
          logger.warn('LOOP-WORKERS', `Worker "${name}" error (${handle.meta.consecutiveFailures}/${handle.registration.maxConsecutiveFailures})`, { error: errMsg, backoffMs: handle.meta.backoffDelayMs });
        }
      }
    };

    if (handle.registration.intervalMs > 0) {
      handle.intervalId = setInterval(run, handle.registration.intervalMs);
      run().catch((err) => {
        logger.error('LOOP-WORKERS', `Worker "${name}" first-run error`, { error: (err as Error)?.message });
      });
    }
  }

  private stopWorkerInternal(handle: WorkerHandle): void {
    if (handle.intervalId !== null) {
      clearInterval(handle.intervalId);
      handle.intervalId = null;
    }
    handle.meta.status = 'stopped';
    if (handle.startedAt > 0) {
      handle.meta.uptimeMs = Date.now() - handle.startedAt;
    }
    handle.startedAt = 0;
  }
}

export const loopWorkersManager = new LoopWorkersManager();
