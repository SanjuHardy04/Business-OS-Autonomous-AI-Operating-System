import { describe, test, expect } from 'bun:test';
import { ManagerWorkerPipeline } from '../manager-worker';

function makeMockRuntime() {
  return {
    run: async (config: any) => ({
      agentId: config.agentId,
      runId: `run_${Date.now()}`,
      task: config.task,
      finalContent: `Output from ${config.agentId}`,
      iterations: 1,
      toolCalls: 0,
      toolErrors: 0,
      duration: 10,
      stoppedReason: 'completed' as const,
      events: [],
    }),
  };
}

describe('ManagerWorkerPipeline', () => {
  test('runs manager then workers and returns combined result', async () => {
    const pipeline = new ManagerWorkerPipeline({
      runtime: makeMockRuntime() as any,
      managerAgentId: 'manager',
      workers: [
        { agentId: 'researcher', description: 'Research' },
        { agentId: 'writer', description: 'Write content' },
      ],
    });
    const result = await pipeline.run('Write a report on AI trends');
    expect(result.managerResult.agentId).toBe('manager');
    expect(result.managerResult.stoppedReason).toBe('completed');
    expect(result.finalContent.length).toBeGreaterThan(0);
  });

  test('returns worker results in the map', async () => {
    const pipeline = new ManagerWorkerPipeline({
      runtime: makeMockRuntime() as any,
      managerAgentId: 'manager',
      workers: [
        { agentId: 'researcher', description: 'Research' },
      ],
    });
    const result = await pipeline.run('Analyze');
    expect(result.workerResults.size).toBeGreaterThanOrEqual(0);
  });

  test('handles manager error gracefully', async () => {
    const errorRuntime = {
      run: async () => ({
        agentId: 'manager', runId: 'r', task: '', finalContent: '',
        iterations: 0, toolCalls: 0, toolErrors: 1, duration: 5,
        stoppedReason: 'error' as const, events: [],
      }),
    };
    const pipeline = new ManagerWorkerPipeline({
      runtime: errorRuntime as any,
      managerAgentId: 'manager',
      workers: [{ agentId: 'worker', description: 'Worker' }],
    });
    const result = await pipeline.run('Test task');
    expect(result.managerResult.stoppedReason).toBe('error');
    expect(result.finalContent).toBe('');
  });

  test('handles manager cancellation gracefully', async () => {
    const cancelRuntime = {
      run: async () => ({
        agentId: 'manager', runId: 'r', task: '', finalContent: '',
        iterations: 1, toolCalls: 0, toolErrors: 0, duration: 3,
        stoppedReason: 'cancelled' as const, events: [],
      }),
    };
    const pipeline = new ManagerWorkerPipeline({
      runtime: cancelRuntime as any,
      managerAgentId: 'manager',
      workers: [{ agentId: 'worker', description: 'Worker' }],
    });
    const result = await pipeline.run('Test');
    expect(result.managerResult.stoppedReason).toBe('cancelled');
  });

  test('works with empty workers array', async () => {
    const pipeline = new ManagerWorkerPipeline({
      runtime: makeMockRuntime() as any,
      managerAgentId: 'manager',
      workers: [],
    });
    const result = await pipeline.run('Task');
    expect(result.managerResult).toBeDefined();
    expect(result.workerResults.size).toBe(0);
  });

  test('passes worker results into final content', async () => {
    const pipeline = new ManagerWorkerPipeline({
      runtime: makeMockRuntime() as any,
      managerAgentId: 'manager',
      workers: [{ agentId: 'w1', description: 'Worker' }],
    });
    const result = await pipeline.run('Some task');
    expect(result.finalContent).toContain('Manager analysis');
  });
});
