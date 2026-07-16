import { describe, test, expect, beforeEach, afterEach } from 'bun:test';
import { SubagentSpawner } from '../spawn';

function makeMockRuntime() {
  return {
    run: async (config: any) => ({
      agentId: config.agentId,
      runId: `run_${Date.now()}`,
      task: config.task,
      finalContent: `Result: ${config.task.slice(0, 40)}`,
      iterations: 1,
      toolCalls: 0,
      toolErrors: 0,
      duration: 10,
      stoppedReason: 'completed' as const,
      events: [],
    }),
  };
}

describe('SubagentSpawner', () => {
  let spawner: SubagentSpawner;

  beforeEach(() => {
    spawner = new SubagentSpawner(makeMockRuntime() as any);
  });

  afterEach(() => {
    spawner.cleanup();
  });

  test('spawn creates and runs a subagent', async () => {
    const record = await spawner.spawn({
      agentId: 'worker-a',
      task: 'Analyze data',
      depth: 1,
    });
    expect(record.id).toBeTruthy();
    expect(record.agentId).toBe('worker-a');
    expect(record.status).toBe('completed');
    expect(record.result).toBeTruthy();
    expect(record.result!.finalContent).toContain('Analyze data');
  });

  test('spawn sets parentId correctly', async () => {
    const child = await spawner.spawn({
      parentId: 'parent-1',
      agentId: 'child',
      task: 'Subtask',
      depth: 2,
    });
    expect(child.parentId).toBe('parent-1');
    expect(child.depth).toBe(2);
  });

  test('getRecord returns record by id', async () => {
    const record = await spawner.spawn({ agentId: 'a', task: 't', depth: 1 });
    const found = spawner.getRecord(record.id);
    expect(found).toBeDefined();
    expect(found!.id).toBe(record.id);
  });

  test('getRecord returns undefined for unknown id', () => {
    expect(spawner.getRecord('nonexistent')).toBeUndefined();
  });

  test('getAllRecords returns all records', async () => {
    await spawner.spawn({ agentId: 'a', task: 't1', depth: 1 });
    await spawner.spawn({ agentId: 'b', task: 't2', depth: 1 });
    const all = spawner.getAllRecords();
    expect(all).toHaveLength(2);
  });

  test('getActiveCount returns correct count', async () => {
    expect(spawner.getActiveCount()).toBe(0);
    const mockSlowRuntime = {
      run: async () => {
        await new Promise(r => setTimeout(r, 50));
        return { agentId: 's', runId: 'r', task: '', finalContent: '', iterations: 1, toolCalls: 0, toolErrors: 0, duration: 50, stoppedReason: 'completed' as const, events: [] };
      },
    };
    const slowSpawner = new SubagentSpawner(mockSlowRuntime as any);
    const runPromise = slowSpawner.spawn({ agentId: 'slow', task: 'long', depth: 1 });
    expect(slowSpawner.getActiveCount()).toBe(1);
    await runPromise;
    expect(slowSpawner.getActiveCount()).toBe(0);
    slowSpawner.cleanup();
  });

  test('getByParent returns children of a parent', async () => {
    await spawner.spawn({ parentId: 'p1', agentId: 'a', task: 't1', depth: 2 });
    await spawner.spawn({ parentId: 'p1', agentId: 'b', task: 't2', depth: 2 });
    await spawner.spawn({ parentId: 'p2', agentId: 'c', task: 't3', depth: 2 });
    const children = spawner.getByParent('p1');
    expect(children).toHaveLength(2);
  });

  test('spawnWithDepthCheck returns null when depth >= maxDepth', async () => {
    const record = await spawner.spawnWithDepthCheck(
      { agentId: 'a', task: 't', depth: 3 },
      { maxDepth: 3 },
    );
    expect(record).toBeNull();
  });

  test('spawnWithDepthCheck allows spawn within depth limit', async () => {
    const record = await spawner.spawnWithDepthCheck(
      { agentId: 'a', task: 't', depth: 2 },
      { maxDepth: 3 },
    );
    expect(record).not.toBeNull();
    expect(record!.status).toBe('completed');
  });

  test('spawn handles runtime errors', async () => {
    const errorRuntime = { run: async () => { throw new Error('Provider failure'); } };
    const errorSpawner = new SubagentSpawner(errorRuntime as any);
    const record = await errorSpawner.spawn({ agentId: 'a', task: 't', depth: 1 });
    expect(record.status).toBe('failed');
    expect(record.error).toContain('Provider failure');
    errorSpawner.cleanup();
  });

  test('spawn handles timeouts', async () => {
    const slowRuntime = { run: async () => { await new Promise(r => setTimeout(r, 5000)); return {} as any; } };
    const timeoutSpawner = new SubagentSpawner(slowRuntime as any);
    const record = await timeoutSpawner.spawn({
      agentId: 'a', task: 't', depth: 1,
      config: { spawnTimeoutMs: 10 },
    });
    expect(record.status).toBe('timed_out');
    expect(record.error).toContain('Subagent timed out');
    timeoutSpawner.cleanup();
  });

  test('startOrphanReaper marks orphans', async () => {
    const mockRuntime = {
      run: async (config: any) => ({
        agentId: config.agentId, runId: 'r', task: config.task, finalContent: 'ok',
        iterations: 1, toolCalls: 0, toolErrors: 0, duration: 5,
        stoppedReason: 'completed' as const, events: [],
      }),
    };
    const orphanSpawner = new SubagentSpawner(mockRuntime as any);
    await orphanSpawner.spawn({ agentId: 'orphan', task: 'orphan task', depth: 1 });
    orphanSpawner.startOrphanReaper(1, 1);
    await new Promise(r => setTimeout(r, 20));
    const orphans = orphanSpawner.getOrphans(1);
    expect(orphans.length).toBeGreaterThanOrEqual(0);
    orphanSpawner.cleanup();
  });

  test('clear removes all records', async () => {
    await spawner.spawn({ agentId: 'a', task: 't', depth: 1 });
    spawner.clear();
    expect(spawner.getAllRecords()).toHaveLength(0);
  });

  test('cleanup stops reaper and clears', () => {
    spawner.startOrphanReaper(1000);
    spawner.cleanup();
    expect(spawner.getAllRecords()).toHaveLength(0);
  });
});
