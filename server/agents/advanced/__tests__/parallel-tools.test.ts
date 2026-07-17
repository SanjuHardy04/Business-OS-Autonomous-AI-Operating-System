import { describe, it, expect, beforeEach } from 'vitest';
import {
  ParallelToolExecutor, parallelToolExecutor, DEFAULT_PARALLEL_TOOL_CONFIG,
  ParallelToolExecutionConfigSchema, ParallelToolCallSchema, ParallelToolResultSchema,
  BatchResultSchema, ParallelExecStatsSchema, ParallelExecHealthSchema,
} from '../parallel-tools';

const fakeExecutor = async (_toolName: string, args: Record<string, unknown>) => {
  await new Promise(r => setTimeout(r, 5));
  return `executed ${_toolName} with ${JSON.stringify(args)}`;
};

const failingExecutor = async (_toolName: string, _args: Record<string, unknown>) => {
  await new Promise(r => setTimeout(r, 5));
  throw new Error(`Tool ${_toolName} failed`);
};

const slowExecutor = async (_toolName: string, _args: Record<string, unknown>) => {
  await new Promise(r => setTimeout(r, 500));
  return 'slow result';
};

describe('ParallelToolExecutor', () => {
  let exec: ParallelToolExecutor;

  beforeEach(() => {
    exec = new ParallelToolExecutor();
  });

  // ─── defaults ──────────────────────────────────────────────────

  it('starts with no results', () => {
    expect(exec.getAllResults()).toHaveLength(0);
  });

  it('has default config', () => {
    expect(exec.getConfig()).toEqual(DEFAULT_PARALLEL_TOOL_CONFIG);
  });

  it('DEFAULT_PARALLEL_TOOL_CONFIG matches schema', () => {
    const result = ParallelToolExecutionConfigSchema.safeParse(DEFAULT_PARALLEL_TOOL_CONFIG);
    expect(result.success).toBe(true);
  });

  it('updateConfig merges partial', () => {
    exec.updateConfig({ maxConcurrency: 5 });
    expect(exec.getConfig().maxConcurrency).toBe(5);
    expect(exec.getConfig().defaultTimeoutMs).toBe(DEFAULT_PARALLEL_TOOL_CONFIG.defaultTimeoutMs);
  });

  it('returns healthy health with no executions', () => {
    const health = exec.getHealth();
    expect(health.status).toBe('healthy');
  });

  // ─── config ────────────────────────────────────────────────────

  it('updateConfig validates maxConcurrency must be positive', () => {
    expect(() => exec.updateConfig({ maxConcurrency: -1 })).toThrow();
  });

  it('constructor accepts partial config', () => {
    const custom = new ParallelToolExecutor({ maxConcurrency: 3, defaultTimeoutMs: 5000, maxResults: 100 });
    expect(custom.getConfig().maxConcurrency).toBe(3);
    expect(custom.getConfig().defaultTimeoutMs).toBe(5000);
    expect(custom.getConfig().maxResults).toBe(100);
  });

  it('constructor uses defaults when config is empty', () => {
    const custom = new ParallelToolExecutor({});
    expect(custom.getConfig()).toEqual(DEFAULT_PARALLEL_TOOL_CONFIG);
  });

  // ─── basic execution ───────────────────────────────────────────

  it('executes a single tool call', async () => {
    const batch = await exec.executeBatch(
      [{ id: '1', name: 'search', args: { query: 'hello' } }],
      fakeExecutor,
    );
    expect(batch.results).toHaveLength(1);
    expect(batch.results[0].status).toBe('completed');
    expect(batch.results[0].toolName).toBe('search');
    expect(batch.results[0].id).toBe('1');
    expect(batch.totalDurationMs).toBeGreaterThanOrEqual(0);
  });

  it('executes multiple tool calls in parallel', async () => {
    const calls = [
      { id: '1', name: 'search', args: { query: 'a' } },
      { id: '2', name: 'read', args: { url: 'b' } },
      { id: '3', name: 'summarize', args: { text: 'c' } },
    ];
    const batch = await exec.executeBatch(calls, fakeExecutor);
    expect(batch.results).toHaveLength(3);
    expect(batch.results.every(r => r.status === 'completed')).toBe(true);
  });

  it('returns results in input order', async () => {
    const calls = [
      { id: '1', name: 'tool_a', args: {} },
      { id: '2', name: 'tool_b', args: {} },
      { id: '3', name: 'tool_c', args: {} },
    ];
    const batch = await exec.executeBatch(calls, fakeExecutor);
    expect(batch.results[0].toolName).toBe('tool_a');
    expect(batch.results[1].toolName).toBe('tool_b');
    expect(batch.results[2].toolName).toBe('tool_c');
  });

  it('passes args to executor', async () => {
    const batch = await exec.executeBatch(
      [{ id: '1', name: 'search', args: { query: 'test', limit: 10 } }],
      fakeExecutor,
    );
    expect(batch.results[0].status).toBe('completed');
    expect(batch.results[0].input).toEqual({ query: 'test', limit: 10 });
  });

  // ─── concurrency limit ─────────────────────────────────────────

  it('respects maxConcurrency limit', async () => {
    exec.updateConfig({ maxConcurrency: 2 });
    const calls = Array.from({ length: 5 }, (_, i) => ({
      id: `${i}`,
      name: `tool_${i}`,
      args: {},
    }));
    const batch = await exec.executeBatch(calls, fakeExecutor);
    expect(batch.results).toHaveLength(5);
    expect(batch.results.every(r => r.status === 'completed')).toBe(true);
  });

  it('processes large batches with concurrency limit of 1 (sequential)', async () => {
    exec.updateConfig({ maxConcurrency: 1 });
    const calls = Array.from({ length: 4 }, (_, i) => ({
      id: `${i}`,
      name: `tool_${i}`,
      args: {},
    }));
    const batch = await exec.executeBatch(calls, fakeExecutor);
    expect(batch.results).toHaveLength(4);
    expect(batch.completedCount).toBe(4);
  });

  // ─── error isolation ───────────────────────────────────────────

  it('isolates errors — one failing tool does not stop others', async () => {
    const executor = async (name: string, _args: Record<string, unknown>) => {
      await new Promise(r => setTimeout(r, 5));
      if (name === 'search') throw new Error('Search failed');
      return `${name} ok`;
    };
    const calls = [
      { id: '1', name: 'search', args: {} },
      { id: '2', name: 'read', args: {} },
      { id: '3', name: 'summarize', args: {} },
    ];
    const batch = await exec.executeBatch(calls, executor);
    expect(batch.results).toHaveLength(3);
    expect(batch.results[0].status).toBe('failed');
    expect(batch.results[1].status).toBe('completed');
    expect(batch.results[2].status).toBe('completed');
    expect(batch.failedCount).toBe(1);
    expect(batch.completedCount).toBe(2);
  });

  it('isolates errors — all tools can fail independently', async () => {
    const calls = [
      { id: '1', name: 'a', args: {} },
      { id: '2', name: 'b', args: {} },
    ];
    const batch = await exec.executeBatch(calls, failingExecutor);
    expect(batch.results).toHaveLength(2);
    expect(batch.results.every(r => r.status === 'failed')).toBe(true);
    expect(batch.failedCount).toBe(2);
  });

  it('captures error message on failure', async () => {
    const batch = await exec.executeBatch(
      [{ id: '1', name: 'fail', args: {} }],
      failingExecutor,
    );
    expect(batch.results[0].error).toBe('Tool fail failed');
  });

  // ─── timeout ───────────────────────────────────────────────────

  it('times out a call that exceeds timeoutMs', async () => {
    const batch = await exec.executeBatch(
      [{ id: '1', name: 'slow', args: {}, timeoutMs: 50 }],
      slowExecutor,
    );
    expect(batch.results[0].status).toBe('timeout');
    expect(batch.timeoutCount).toBe(1);
  });

  it('uses defaultTimeoutMs when per-call timeout is not set', async () => {
    exec.updateConfig({ defaultTimeoutMs: 50 });
    const batch = await exec.executeBatch(
      [{ id: '1', name: 'slow', args: {} }],
      slowExecutor,
    );
    expect(batch.results[0].status).toBe('timeout');
  });

  it('completes before timeout when call is fast enough', async () => {
    exec.updateConfig({ defaultTimeoutMs: 5000 });
    const batch = await exec.executeBatch(
      [{ id: '1', name: 'fast', args: {} }],
      fakeExecutor,
    );
    expect(batch.results[0].status).toBe('completed');
    expect(batch.timeoutCount).toBe(0);
  });

  it('mixes timeout, completed, and failed in one batch', async () => {
    const executor = async (name: string, _args: Record<string, unknown>) => {
      if (name === 'fail') throw new Error('fail');
      if (name === 'slow') await new Promise(r => setTimeout(r, 200));
      return 'ok';
    };
    const calls = [
      { id: '1', name: 'fast', args: {}, timeoutMs: 2000 },
      { id: '2', name: 'fail', args: {}, timeoutMs: 2000 },
      { id: '3', name: 'slow', args: {}, timeoutMs: 50 },
    ];
    const batch = await exec.executeBatch(calls, executor);
    expect(batch.results[0].status).toBe('completed');
    expect(batch.results[1].status).toBe('failed');
    expect(batch.results[2].status).toBe('timeout');
    expect(batch.completedCount).toBe(1);
    expect(batch.failedCount).toBe(1);
    expect(batch.timeoutCount).toBe(1);
  });

  // ─── results management ────────────────────────────────────────

  it('stores batch results and retrieves by id', async () => {
    const batch = await exec.executeBatch(
      [{ id: '1', name: 'tool', args: {} }],
      fakeExecutor,
    );
    const retrieved = exec.getResult(batch.id);
    expect(retrieved).toBeDefined();
    expect(retrieved!.id).toBe(batch.id);
  });

  it('getResult returns undefined for unknown id', () => {
    expect(exec.getResult('nonexistent')).toBeUndefined();
  });

  it('getAllResults returns all batches', async () => {
    await exec.executeBatch([{ id: '1', name: 't1', args: {} }], fakeExecutor);
    await exec.executeBatch([{ id: '2', name: 't2', args: {} }], fakeExecutor);
    expect(exec.getAllResults()).toHaveLength(2);
  });

  it('clearResults empties all stored results', async () => {
    await exec.executeBatch([{ id: '1', name: 't', args: {} }], fakeExecutor);
    exec.clearResults();
    expect(exec.getAllResults()).toHaveLength(0);
  });

  it('prunes results when maxResults exceeded', async () => {
    exec.updateConfig({ maxResults: 2 });
    await exec.executeBatch([{ id: '1', name: 't1', args: {} }], fakeExecutor);
    await exec.executeBatch([{ id: '2', name: 't2', args: {} }], fakeExecutor);
    await exec.executeBatch([{ id: '3', name: 't3', args: {} }], fakeExecutor);
    expect(exec.getAllResults()).toHaveLength(2);
    expect(exec.getAllResults()[0].id).toBeDefined();
  });

  // ─── stats ─────────────────────────────────────────────────────

  it('getStats returns zeroes when no executions', () => {
    const stats = exec.getStats();
    expect(stats.totalBatches).toBe(0);
    expect(stats.totalToolCalls).toBe(0);
    expect(stats.completedCalls).toBe(0);
    expect(stats.failedCalls).toBe(0);
    expect(stats.timeoutCalls).toBe(0);
  });

  it('getStats reflects completed executions', async () => {
    await exec.executeBatch([{ id: '1', name: 't', args: {} }], fakeExecutor);
    const stats = exec.getStats();
    expect(stats.totalBatches).toBe(1);
    expect(stats.totalToolCalls).toBe(1);
    expect(stats.completedCalls).toBe(1);
  });

  it('getStats reflects mixed outcomes', async () => {
    await exec.executeBatch([
      { id: '1', name: 'fast', args: {}, timeoutMs: 2000 },
      { id: '2', name: 'fail', args: {} },
    ], async (name, _args) => {
      if (name === 'fail') throw new Error('fail');
      return 'ok';
    });
    const stats = exec.getStats();
    expect(stats.totalBatches).toBe(1);
    expect(stats.totalToolCalls).toBe(2);
    expect(stats.completedCalls).toBe(1);
    expect(stats.failedCalls).toBe(1);
  });

  it('getStats aggregates across multiple batches', async () => {
    const good = async () => 'ok';
    await exec.executeBatch([{ id: '1', name: 'a', args: {} }], good);
    await exec.executeBatch([{ id: '2', name: 'b', args: {} }], good);
    await exec.executeBatch([{ id: '3', name: 'c', args: {} }], good);
    const stats = exec.getStats();
    expect(stats.totalBatches).toBe(3);
    expect(stats.totalToolCalls).toBe(3);
    expect(stats.completedCalls).toBe(3);
  });

  // ─── health ────────────────────────────────────────────────────

  it('getHealth returns healthy when no executions', () => {
    expect(exec.getHealth().status).toBe('healthy');
  });

  it('getHealth returns healthy when all succeed', async () => {
    await exec.executeBatch([{ id: '1', name: 't', args: {} }], fakeExecutor);
    expect(exec.getHealth().status).toBe('healthy');
  });

  it('getHealth returns degraded when success rate is between 0 and 0.5', async () => {
    await exec.executeBatch([
      { id: '1', name: 'good', args: {} },
      { id: '2', name: 'bad', args: {} },
      { id: '3', name: 'bad2', args: {} },
    ], async (name, _args) => {
      if (name !== 'good') throw new Error('fail');
      return 'ok';
    });
    const health = exec.getHealth();
    expect(health.successRate).toBeCloseTo(1 / 3);
    expect(health.status).toBe('degraded');
  });

  it('getHealth returns critical when all calls fail', async () => {
    await exec.executeBatch(
      [{ id: '1', name: 'f', args: {} }, { id: '2', name: 'f', args: {} }],
      failingExecutor,
    );
    expect(exec.getHealth().status).toBe('critical');
  });

  // ─── export / import ───────────────────────────────────────────

  it('exportData returns results and config', async () => {
    await exec.executeBatch([{ id: '1', name: 't', args: {} }], fakeExecutor);
    const data = exec.exportData();
    expect(data.results).toHaveLength(1);
    expect(data.config.maxConcurrency).toBe(DEFAULT_PARALLEL_TOOL_CONFIG.maxConcurrency);
  });

  it('importData restores previously exported data', async () => {
    await exec.executeBatch([{ id: '1', name: 't', args: {} }], fakeExecutor);
    const data = exec.exportData();
    const fresh = new ParallelToolExecutor();
    const result = fresh.importData(data);
    expect(result.results).toBe(1);
    expect(fresh.getAllResults()).toHaveLength(1);
    expect(fresh.getAllResults()[0].completedCount).toBe(1);
  });

  it('importData skips duplicate IDs', async () => {
    await exec.executeBatch([{ id: '1', name: 't', args: {} }], fakeExecutor);
    const data = exec.exportData();
    exec.importData(data);
    expect(exec.getAllResults()).toHaveLength(1);
  });

  it('importData validates data with BatchResultSchema', async () => {
    const fresh = new ParallelToolExecutor();
    expect(() => fresh.importData({ results: [{ id: '' }] as any, config: DEFAULT_PARALLEL_TOOL_CONFIG })).toThrow();
  });

  it('export/import round-trip preserves stats', async () => {
    await exec.executeBatch([{ id: '1', name: 't', args: {} }], fakeExecutor);
    const data = exec.exportData();
    const fresh = new ParallelToolExecutor();
    fresh.importData(data);
    expect(fresh.getStats().completedCalls).toBe(exec.getStats().completedCalls);
  });

  // ─── edge cases ────────────────────────────────────────────────

  it('handles empty tool call array', async () => {
    const batch = await exec.executeBatch([], fakeExecutor);
    expect(batch.results).toHaveLength(0);
    expect(batch.completedCount).toBe(0);
    expect(batch.totalDurationMs).toBeGreaterThanOrEqual(0);
  });

  it('handles single tool call', async () => {
    const batch = await exec.executeBatch(
      [{ id: '1', name: 'single', args: { key: 'val' } }],
      fakeExecutor,
    );
    expect(batch.results).toHaveLength(1);
    expect(batch.results[0].status).toBe('completed');
  });

  it('handles executor that returns null', async () => {
    const nullExecutor = async () => null;
    const batch = await exec.executeBatch(
      [{ id: '1', name: 'null', args: {} }],
      nullExecutor,
    );
    expect(batch.results[0].output).toBeNull();
    expect(batch.results[0].status).toBe('completed');
  });

  it('handles executor that returns undefined', async () => {
    const undefExecutor = async () => undefined;
    const batch = await exec.executeBatch(
      [{ id: '1', name: 'undef', args: {} }],
      undefExecutor,
    );
    expect(batch.results[0].output).toBeUndefined();
    expect(batch.results[0].status).toBe('completed');
  });

  // ─── Batch result counts ───────────────────────────────────────

  it('reports correct completed/failed/timeout counts', async () => {
    const executor = async (name: string, _args: Record<string, unknown>) => {
      if (name === 'fail') throw new Error('fail');
      if (name === 'slow') await new Promise(r => setTimeout(r, 200));
      return 'ok';
    };
    const batch = await exec.executeBatch([
      { id: '1', name: 'ok', args: {}, timeoutMs: 2000 },
      { id: '2', name: 'fail', args: {}, timeoutMs: 2000 },
      { id: '3', name: 'slow', args: {}, timeoutMs: 50 },
    ], executor);
    expect(batch.completedCount).toBe(1);
    expect(batch.failedCount).toBe(1);
    expect(batch.timeoutCount).toBe(1);
  });

  // ─── Zod validation ────────────────────────────────────────────

  it('ParallelToolCallSchema validates correct input', () => {
    const result = ParallelToolCallSchema.safeParse({ id: '1', name: 'search', args: { q: 'hi' } });
    expect(result.success).toBe(true);
  });

  it('ParallelToolCallSchema rejects empty id', () => {
    const result = ParallelToolCallSchema.safeParse({ id: '', name: 'search' });
    expect(result.success).toBe(false);
  });

  it('ParallelToolCallSchema rejects empty name', () => {
    const result = ParallelToolCallSchema.safeParse({ id: '1', name: '' });
    expect(result.success).toBe(false);
  });

  it('ParallelToolResultSchema validates correct result', () => {
    const result = ParallelToolResultSchema.safeParse({
      id: '1', toolName: 'search', input: {}, output: 'ok',
      status: 'completed', durationMs: 50,
    });
    expect(result.success).toBe(true);
  });

  it('ParallelToolResultSchema rejects invalid status', () => {
    const result = ParallelToolResultSchema.safeParse({
      id: '1', toolName: 'search', input: {}, output: null,
      status: 'unknown', durationMs: 50,
    });
    expect(result.success).toBe(false);
  });

  it('BatchResultSchema validates correct batch', () => {
    const result = BatchResultSchema.safeParse({
      id: 'batch-1', results: [],
      totalDurationMs: 100, completedCount: 0, failedCount: 0, timeoutCount: 0,
      startedAt: '2025-01-01T00:00:00Z', completedAt: '2025-01-01T00:00:00Z',
    });
    expect(result.success).toBe(true);
  });

  it('ParallelExecStatsSchema validates stats', () => {
    const result = ParallelExecStatsSchema.safeParse({
      totalBatches: 1, totalToolCalls: 5, completedCalls: 3, failedCalls: 1, timeoutCalls: 1, avgDurationMs: 100,
    });
    expect(result.success).toBe(true);
  });

  it('ParallelExecHealthSchema validates health', () => {
    const result = ParallelExecHealthSchema.safeParse({
      status: 'healthy', totalBatches: 5, totalToolCalls: 20, successRate: 0.95,
    });
    expect(result.success).toBe(true);
  });

  // ─── singleton ─────────────────────────────────────────────────

  it('parallelToolExecutor singleton exists', () => {
    expect(parallelToolExecutor).toBeInstanceOf(ParallelToolExecutor);
    expect(parallelToolExecutor.getConfig()).toEqual(DEFAULT_PARALLEL_TOOL_CONFIG);
  });
});
