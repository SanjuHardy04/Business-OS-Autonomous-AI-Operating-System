import { describe, test, expect } from 'bun:test';
import { SwarmPipeline } from '../swarm';

function makeMockRuntime() {
  const responses: Record<string, string> = {
    'data-analyst': 'Data analysis: positive growth trend of 15%',
    'market-expert': 'Market analysis: increasing demand in APAC region',
    'risk-advisor': 'Risk assessment: moderate risk from currency fluctuations',
    'aggregator': 'Final synthesis combining all perspectives.',
  };
  return {
    run: async (config: any) => ({
      agentId: config.agentId,
      runId: `run_${Date.now()}`,
      task: config.task,
      finalContent: responses[config.agentId] || `Output from ${config.agentId}`,
      iterations: 1,
      toolCalls: 0,
      toolErrors: 0,
      duration: 10,
      stoppedReason: 'completed' as const,
      events: [],
    }),
  };
}

describe('SwarmPipeline', () => {
  test('runs all workers in parallel and aggregates results', async () => {
    const pipeline = new SwarmPipeline({
      runtime: makeMockRuntime() as any,
      aggregatorAgentId: 'aggregator',
      workers: [
        { agentId: 'data-analyst', systemPrompt: 'You are a data analyst' },
        { agentId: 'market-expert', systemPrompt: 'You are a market expert' },
        { agentId: 'risk-advisor', systemPrompt: 'You are a risk advisor' },
      ],
    });
    const result = await pipeline.run('Assess market opportunity for product launch');
    expect(result.workerResults).toHaveLength(3);
    expect(result.aggregatorResult.agentId).toBe('aggregator');
    expect(result.finalContent).toBeTruthy();
  });

  test('includes all worker-specific perspectives', async () => {
    const pipeline = new SwarmPipeline({
      runtime: makeMockRuntime() as any,
      aggregatorAgentId: 'aggregator',
      workers: [
        { agentId: 'data-analyst', systemPrompt: 'You are a data analyst' },
        { agentId: 'market-expert', systemPrompt: 'You are a market expert' },
        { agentId: 'risk-advisor', systemPrompt: 'You are a risk advisor' },
      ],
    });
    const result = await pipeline.run('Evaluate expansion strategy');
    const workerOutputs = result.workerResults.map(r => r.finalContent).join(' ');
    expect(workerOutputs).toContain('Data analysis');
    expect(workerOutputs).toContain('Market analysis');
    expect(workerOutputs).toContain('Risk assessment');
  });

  test('aggregator receives all worker outputs', async () => {
    const pipeline = new SwarmPipeline({
      runtime: makeMockRuntime() as any,
      aggregatorAgentId: 'aggregator',
      workers: [
        { agentId: 'data-analyst', systemPrompt: 'You are a data analyst' },
      ],
    });
    const result = await pipeline.run('Strategy analysis');
    expect(result.aggregatorResult.task).toContain('Original task');
    expect(result.aggregatorResult.task).toContain('Worker responses');
  });

  test('single worker swarm works', async () => {
    const pipeline = new SwarmPipeline({
      runtime: makeMockRuntime() as any,
      aggregatorAgentId: 'aggregator',
      workers: [{ agentId: 'solo-worker', systemPrompt: 'You are a solo worker' }],
    });
    const result = await pipeline.run('Simple task');
    expect(result.workerResults).toHaveLength(1);
    expect(result.finalContent).toBeTruthy();
  });

  test('handles zero workers gracefully', async () => {
    const pipeline = new SwarmPipeline({
      runtime: makeMockRuntime() as any,
      aggregatorAgentId: 'aggregator',
      workers: [],
    });
    const result = await pipeline.run('Task');
    expect(result.workerResults).toHaveLength(0);
    expect(result.finalContent).toBeDefined();
  });

  test('reports total duration', async () => {
    const pipeline = new SwarmPipeline({
      runtime: makeMockRuntime() as any,
      aggregatorAgentId: 'aggregator',
      workers: [
        { agentId: 'data-analyst', systemPrompt: 'You are a data analyst' },
      ],
    });
    const result = await pipeline.run('Performance test');
    expect(result.totalDuration).toBeGreaterThanOrEqual(0);
  });
});
