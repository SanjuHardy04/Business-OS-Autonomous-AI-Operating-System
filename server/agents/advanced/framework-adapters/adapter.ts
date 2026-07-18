import { randomUUID } from 'crypto';
import type {
  FrameworkAdapter, AdapterTask, AdapterResult, AdapterInfo,
  AethosAgentProxy, AdapterFramework,
} from './types';

export abstract class BaseFrameworkAdapter implements FrameworkAdapter {
  abstract readonly framework: AdapterFramework;
  protected startTime = Date.now();
  protected totalTasks = 0;
  protected completedTasks = 0;
  protected failedTasks = 0;
  protected totalDurationMs = 0;
  protected lastError: string | undefined;

  abstract getInfo(): AdapterInfo;

  abstract run(task: AdapterTask, signal?: AbortSignal): Promise<AdapterResult>;

  getHealth(): import('./types').AdapterHealth {
    const totalFinished = this.completedTasks + this.failedTasks;
    const successRate = totalFinished > 0 ? this.completedTasks / totalFinished : 1;
    const avgLatencyMs = this.totalTasks > 0 ? this.totalDurationMs / this.totalTasks : 0;

    const status: 'healthy' | 'degraded' | 'unavailable' =
      successRate < 0.5 ? 'unavailable' :
      successRate < 0.8 ? 'degraded' : 'healthy';

    return {
      framework: this.framework,
      status,
      uptimeMs: Date.now() - this.startTime,
      totalTasks: this.totalTasks,
      successRate,
      avgLatencyMs,
      lastError: this.lastError,
    };
  }

  getStats(): import('./types').AdapterStats {
    const totalFinished = this.completedTasks + this.failedTasks;
    return {
      framework: this.framework,
      totalTasks: this.totalTasks,
      completedTasks: this.completedTasks,
      failedTasks: this.failedTasks,
      successRate: totalFinished > 0 ? this.completedTasks / totalFinished : 1,
      avgDurationMs: this.totalTasks > 0 ? this.totalDurationMs / this.totalTasks : 0,
      totalDurationMs: this.totalDurationMs,
    };
  }

  protected trackResult(durationMs: number, success: boolean, error?: string): void {
    this.totalTasks++;
    this.totalDurationMs += durationMs;
    if (success) {
      this.completedTasks++;
    } else {
      this.failedTasks++;
      this.lastError = error;
    }
  }

  protected buildResult(
    taskId: string,
    output: string,
    status: 'completed' | 'failed',
    durationMs: number,
    startedAt: string,
    error?: string,
    metadata?: Record<string, unknown>,
  ): AdapterResult {
    return {
      taskId,
      framework: this.framework,
      output,
      status,
      durationMs,
      error,
      startedAt,
      completedAt: new Date().toISOString(),
      metadata,
    };
  }

  protected async simulateWork(
    task: AdapterTask,
    signal?: AbortSignal,
    minDelay = 50,
    maxDelay = 200,
    steps = 1,
  ): Promise<void> {
    const delay = Math.min(minDelay + Math.floor(Math.random() * (maxDelay - minDelay)), maxDelay);
    for (let i = 0; i < steps; i++) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      await new Promise<void>(r => setTimeout(r, Math.floor(delay / steps)));
    }
  }

  protected handleRunError(e: unknown, taskId: string, startedAt: string): AdapterResult {
    const errorMsg = e instanceof DOMException && e.name === 'AbortError'
      ? 'Task timed out'
      : e instanceof Error ? e.message : String(e);
    const durationMs = Date.now() - new Date(startedAt).getTime();
    this.trackResult(durationMs, false, errorMsg);
    return this.buildResult(taskId, '', 'failed', durationMs, startedAt, errorMsg);
  }
}

export function wrapAsAethosAgent(
  adapter: FrameworkAdapter,
  name?: string,
): AethosAgentProxy {
  const id = `adapter-${adapter.framework}-${randomUUID().slice(0, 8)}`;
  const agentName = name ?? `${adapter.getInfo().displayName} Agent`;

  return {
    id,
    framework: adapter.framework,
    name: agentName,
    async run(input: string, config?: Record<string, unknown>): Promise<AdapterResult> {
      const task: AdapterTask = {
        id: randomUUID(),
        input,
        config,
      };
      return adapter.run(task);
    },
    getInfo(): AdapterInfo {
      return adapter.getInfo();
    },
    getHealth(): import('./types').AdapterHealth {
      return adapter.getHealth();
    },
  };
}
