import { randomUUID } from 'crypto';
import { z } from 'zod';

export const ParallelToolCallSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  args: z.record(z.string(), z.unknown()).default({}),
  timeoutMs: z.number().int().positive().optional(),
});
export type ParallelToolCall = z.input<typeof ParallelToolCallSchema>;
export type ParallelToolCallStored = z.infer<typeof ParallelToolCallSchema>;

export const ParallelToolResultSchema = z.object({
  id: z.string().min(1),
  toolName: z.string().min(1),
  input: z.record(z.string(), z.unknown()),
  output: z.unknown(),
  status: z.enum(['completed', 'failed', 'timeout']),
  durationMs: z.number().int().nonnegative(),
  error: z.string().optional(),
});
export type ParallelToolResult = z.infer<typeof ParallelToolResultSchema>;

export const ParallelToolExecutionConfigSchema = z.object({
  maxConcurrency: z.number().int().positive().default(10),
  defaultTimeoutMs: z.number().int().positive().default(30000),
  maxResults: z.number().int().positive().default(500),
});
export type ParallelToolExecutionConfig = z.infer<typeof ParallelToolExecutionConfigSchema>;

export const BatchResultSchema = z.object({
  id: z.string().min(1),
  results: z.array(ParallelToolResultSchema),
  totalDurationMs: z.number().int().nonnegative(),
  completedCount: z.number().int().nonnegative(),
  failedCount: z.number().int().nonnegative(),
  timeoutCount: z.number().int().nonnegative(),
  startedAt: z.string(),
  completedAt: z.string(),
});
export type BatchResult = z.infer<typeof BatchResultSchema>;

export const ParallelExecStatsSchema = z.object({
  totalBatches: z.number().int().nonnegative(),
  totalToolCalls: z.number().int().nonnegative(),
  completedCalls: z.number().int().nonnegative(),
  failedCalls: z.number().int().nonnegative(),
  timeoutCalls: z.number().int().nonnegative(),
  avgDurationMs: z.number().nonnegative(),
});
export type ParallelExecStats = z.infer<typeof ParallelExecStatsSchema>;

export const ParallelExecHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'critical']),
  totalBatches: z.number().int().nonnegative(),
  totalToolCalls: z.number().int().nonnegative(),
  successRate: z.number().min(0).max(1),
});
export type ParallelExecHealth = z.infer<typeof ParallelExecHealthSchema>;

export const DEFAULT_PARALLEL_TOOL_CONFIG: ParallelToolExecutionConfig = {
  maxConcurrency: 10,
  defaultTimeoutMs: 30000,
  maxResults: 500,
};

export type ToolExecutor = (
  toolName: string,
  args: Record<string, unknown>,
  signal?: AbortSignal,
) => Promise<unknown>;

export class ParallelToolExecutor {
  private results: BatchResult[] = [];
  private config: ParallelToolExecutionConfig;

  constructor(config?: Partial<ParallelToolExecutionConfig>) {
    this.config = ParallelToolExecutionConfigSchema.parse(config ?? {});
  }

  getConfig(): ParallelToolExecutionConfig {
    return { ...this.config };
  }

  updateConfig(partial: Partial<ParallelToolExecutionConfig>): ParallelToolExecutionConfig {
    this.config = ParallelToolExecutionConfigSchema.parse({ ...this.config, ...partial });
    return this.getConfig();
  }

  async executeBatch(
    calls: ParallelToolCall[],
    executor: ToolExecutor,
  ): Promise<BatchResult> {
    const startedAt = new Date().toISOString();
    const overallStart = Date.now();
    const results: ParallelToolResult[] = [];

    const chunks = this.chunk(calls, this.config.maxConcurrency);

    for (const chunk of chunks) {
      const settled = await Promise.allSettled(
        chunk.map(tc => this.executeSingle(tc, executor)),
      );
      for (const r of settled) {
        if (r.status === 'fulfilled') {
          results.push(r.value);
        } else {
          const errMsg = r.reason instanceof Error ? r.reason.message : String(r.reason);
          results.push({
            id: 'error',
            toolName: 'unknown',
            input: {},
            output: null,
            status: 'failed',
            durationMs: 0,
            error: errMsg,
          });
        }
      }
    }

    const completedCount = results.filter(r => r.status === 'completed').length;
    const failedCount = results.filter(r => r.status === 'failed').length;
    const timeoutCount = results.filter(r => r.status === 'timeout').length;

    const batch: BatchResult = {
      id: randomUUID(),
      results,
      totalDurationMs: Date.now() - overallStart,
      completedCount,
      failedCount,
      timeoutCount,
      startedAt,
      completedAt: new Date().toISOString(),
    };

    this.results.push(batch);
    this.pruneResults();
    return batch;
  }

  private async executeSingle(
    tc: ParallelToolCall,
    executor: ToolExecutor,
  ): Promise<ParallelToolResult> {
    const timeoutMs = tc.timeoutMs ?? this.config.defaultTimeoutMs;
    const start = Date.now();

    try {
      const output = await this.withTimeout(
        executor(tc.name, tc.args),
        timeoutMs,
      );
      return {
        id: tc.id,
        toolName: tc.name,
        input: tc.args,
        output,
        status: 'completed',
        durationMs: Date.now() - start,
      };
    } catch (e: any) {
      return {
        id: tc.id,
        toolName: tc.name,
        input: tc.args,
        output: null,
        status: e.name === 'TimeoutError' ? 'timeout' : 'failed',
        durationMs: Date.now() - start,
        error: e.message ?? String(e),
      };
    }
  }

  private withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    return Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        setTimeout(() => {
          const err = new Error(`Timed out after ${ms}ms`);
          err.name = 'TimeoutError';
          reject(err);
        }, ms);
      }),
    ]);
  }

  private chunk<T>(arr: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < arr.length; i += size) {
      chunks.push(arr.slice(i, i + size));
    }
    return chunks;
  }

  getResult(id: string): BatchResult | undefined {
    return this.results.find(r => r.id === id);
  }

  getAllResults(): BatchResult[] {
    return [...this.results];
  }

  clearResults(): void {
    this.results = [];
  }

  private pruneResults(): void {
    if (this.results.length > this.config.maxResults) {
      this.results = this.results.slice(this.results.length - this.config.maxResults);
    }
  }

  getStats(): ParallelExecStats {
    const totalBatches = this.results.length;
    const totalToolCalls = this.results.reduce((sum, r) => sum + r.results.length, 0);
    const completedCalls = this.results.reduce((sum, r) => sum + r.completedCount, 0);
    const failedCalls = this.results.reduce((sum, r) => sum + r.failedCount, 0);
    const timeoutCalls = this.results.reduce((sum, r) => sum + r.timeoutCount, 0);
    const totalDuration = this.results.reduce((sum, r) => sum + r.totalDurationMs, 0);
    const avgDurationMs = totalBatches > 0 ? totalDuration / totalBatches : 0;

    return {
      totalBatches,
      totalToolCalls,
      completedCalls,
      failedCalls,
      timeoutCalls,
      avgDurationMs,
    };
  }

  getHealth(): ParallelExecHealth {
    const stats = this.getStats();
    const totalFinished = stats.completedCalls + stats.failedCalls + stats.timeoutCalls;
    const successRate = totalFinished > 0 ? stats.completedCalls / totalFinished : 1;

    const status: ParallelExecHealth['status'] =
      stats.totalBatches === 0 ? 'healthy' :
      successRate === 0 ? 'critical' :
      successRate < 0.5 ? 'degraded' : 'healthy';

    return {
      status,
      totalBatches: stats.totalBatches,
      totalToolCalls: stats.totalToolCalls,
      successRate,
    };
  }

  exportData(): {
    results: BatchResult[];
    config: ParallelToolExecutionConfig;
  } {
    return {
      results: this.results.map(r => ({
        ...r,
        results: r.results.map(sr => ({ ...sr })),
      })),
      config: { ...this.config },
    };
  }

  importData(data: {
    results: BatchResult[];
    config: ParallelToolExecutionConfig;
  }): { results: number } {
    let results = 0;
    for (const r of data.results) {
      if (this.results.some(existing => existing.id === r.id)) continue;
      this.results.push(BatchResultSchema.parse(r));
      results++;
    }
    this.pruneResults();
    return { results };
  }
}

export const parallelToolExecutor = new ParallelToolExecutor();
