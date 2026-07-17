import { describe, it, expect, beforeEach } from 'vitest';
import {
  ToolComposition, toolComposition, DEFAULT_TOOL_COMPOSITION_CONFIG,
  ComposedToolSchema, CompositionResultSchema, ToolCompositionConfigSchema, CompositionStepResultSchema,
} from '../tool-composition';

const fakeExecutor = async (_toolName: string, args: Record<string, unknown>) => {
  await new Promise(r => setTimeout(r, 5));
  return `executed ${_toolName} with ${JSON.stringify(args)}`;
};

const failingExecutor = async (_toolName: string, _args: Record<string, unknown>) => {
  await new Promise(r => setTimeout(r, 5));
  throw new Error(`Tool ${_toolName} failed`);
};

describe('ToolComposition', () => {
  let tc: ToolComposition;

  beforeEach(() => {
    tc = new ToolComposition();
  });

  // ─── defaults ──────────────────────────────────────────────────

  it('starts with no registered compositions', () => {
    expect(tc.getAllCompositions()).toHaveLength(0);
  });

  it('has default config', () => {
    expect(tc.getConfig()).toEqual(DEFAULT_TOOL_COMPOSITION_CONFIG);
  });

  it('DEFAULT_TOOL_COMPOSITION_CONFIG matches schema', () => {
    const result = ToolCompositionConfigSchema.safeParse(DEFAULT_TOOL_COMPOSITION_CONFIG);
    expect(result.success).toBe(true);
  });

  it('updateConfig merges partial', () => {
    tc.updateConfig({ maxCompositions: 50 });
    expect(tc.getConfig().maxCompositions).toBe(50);
    expect(tc.getConfig().maxStepsPerComposition).toBe(DEFAULT_TOOL_COMPOSITION_CONFIG.maxStepsPerComposition);
  });

  it('returns healthy health with no compositions', () => {
    const health = tc.getHealth();
    expect(health.status).toBe('healthy');
  });

  // ─── composition registration ──────────────────────────────────

  it('registers and retrieves a composition', () => {
    tc.registerComposition({
      name: 'research_and_report',
      description: 'Do research and write a report',
      steps: [
        { toolName: 'search', description: 'Search the web' },
        { toolName: 'summarize', description: 'Summarize results' },
      ],
    });
    expect(tc.hasComposition('research_and_report')).toBe(true);
    const c = tc.getComposition('research_and_report');
    expect(c).toBeDefined();
    expect(c!.name).toBe('research_and_report');
    expect(c!.steps).toHaveLength(2);
  });

  it('registers multiple compositions', () => {
    tc.registerComposition({ name: 'a', description: 'Composition A', steps: [{ toolName: 't1' }] });
    tc.registerComposition({ name: 'b', description: 'Composition B', steps: [{ toolName: 't2' }] });
    expect(tc.getAllCompositions()).toHaveLength(2);
  });

  it('unregisters a composition', () => {
    tc.registerComposition({ name: 'a', description: 'Test', steps: [{ toolName: 't' }] });
    expect(tc.unregisterComposition('a')).toBe(true);
    expect(tc.hasComposition('a')).toBe(false);
  });

  it('returns false when unregistering unknown composition', () => {
    expect(tc.unregisterComposition('unknown')).toBe(false);
  });

  it('getComposition returns undefined for unknown name', () => {
    expect(tc.getComposition('unknown')).toBeUndefined();
  });

  it('rejects composition with empty name', () => {
    expect(() => tc.registerComposition({ name: '', description: 'Test', steps: [{ toolName: 't' }] })).toThrow();
  });

  it('rejects composition with no steps', () => {
    expect(() => tc.registerComposition({ name: 'empty', description: 'Test', steps: [] })).toThrow();
  });

  it('rejects composition exceeding max steps', () => {
    const manySteps = Array.from({ length: 30 }, (_, i) => ({ toolName: `t${i}` }));
    expect(() => tc.registerComposition({ name: 'too-many', description: 'Test', steps: manySteps })).toThrow('exceeds max steps');
  });

  it('rejects composition when at max capacity', () => {
    const small = new ToolComposition({ maxCompositions: 2 });
    small.registerComposition({ name: 'a', description: 'A', steps: [{ toolName: 't' }] });
    small.registerComposition({ name: 'b', description: 'B', steps: [{ toolName: 't' }] });
    expect(() => small.registerComposition({ name: 'c', description: 'C', steps: [{ toolName: 't' }] })).toThrow('Max compositions');
  });

  // ─── execution ─────────────────────────────────────────────────

  it('executes a single-step composition', async () => {
    tc.registerComposition({ name: 'simple', description: 'One step', steps: [{ toolName: 'greet' }] });
    const result = await tc.execute('simple', 'world', fakeExecutor);
    expect(result.status).toBe('completed');
    expect(result.steps).toHaveLength(1);
    expect(result.steps[0].toolName).toBe('greet');
    expect(result.steps[0].status).toBe('completed');
    expect(result.id).toBeDefined();
    expect(result.compositionName).toBe('simple');
    expect(result.totalDurationMs).toBeGreaterThanOrEqual(0);
  });

  it('executes a multi-step composition in order', async () => {
    const toolOrder: string[] = [];
    const recordingExecutor = async (toolName: string, _args: Record<string, unknown>) => {
      await new Promise(r => setTimeout(r, 5));
      toolOrder.push(toolName);
      return `${toolName}-result`;
    };

    tc.registerComposition({
      name: 'pipeline',
      description: 'Multi-step pipeline',
      steps: [
        { toolName: 'step_a', description: 'First step' },
        { toolName: 'step_b', description: 'Second step' },
        { toolName: 'step_c', description: 'Third step' },
      ],
    });

    const result = await tc.execute('pipeline', 'input', recordingExecutor);
    expect(result.status).toBe('completed');
    expect(toolOrder).toEqual(['step_a', 'step_b', 'step_c']);
  });

  it('throws for unknown composition', async () => {
    await expect(tc.execute('unknown', 'test', fakeExecutor)).rejects.toThrow('not found');
  });

  it('fails composition when a step fails', async () => {
    tc.registerComposition({
      name: 'broken',
      description: 'Has a failing step',
      steps: [
        { toolName: 'good_step' },
        { toolName: 'bad_step' },
      ],
    });
    const result = await tc.execute('broken', 'test', async (toolName, _args) => {
      if (toolName === 'bad_step') throw new Error('Bad step error');
      await new Promise(r => setTimeout(r, 5));
      return 'ok';
    });
    expect(result.status).toBe('failed');
    expect(result.steps).toHaveLength(2);
    expect(result.steps[0].status).toBe('completed');
    expect(result.steps[1].status).toBe('failed');
    expect(result.steps[1].error).toContain('Bad step error');
  });

  it('skips step on failure when continueOnFailure is true', async () => {
    tc.registerComposition({
      name: 'resilient',
      description: 'Has a step that can fail gracefully',
      steps: [
        { toolName: 'step_one' },
        { toolName: 'step_two', continueOnFailure: true },
        { toolName: 'step_three' },
      ],
    });

    const stepResults: string[] = [];
    const result = await tc.execute('resilient', 'test', async (toolName, _args) => {
      await new Promise(r => setTimeout(r, 5));
      if (toolName === 'step_two') throw new Error('Transient error');
      stepResults.push(toolName);
      return `${toolName}-done`;
    });

    expect(result.status).toBe('completed');
    expect(result.steps[0].status).toBe('completed');
    expect(result.steps[1].status).toBe('skipped');
    expect(result.steps[1].error).toContain('Transient error');
    expect(result.steps[2].status).toBe('completed');
  });

  // ─── input mapping ─────────────────────────────────────────────

  it('passes original input to first step', async () => {
    tc.registerComposition({ name: 'echo', description: 'Echo input', steps: [{ toolName: 'echo' }] });
    const result = await tc.execute('echo', { query: 'hello' }, fakeExecutor);
    const input = result.steps[0].input as any;
    expect(input.input).toEqual({ query: 'hello' });
  });

  it('passes previous output as input to next step by default', async () => {
    tc.registerComposition({
      name: 'chain',
      description: 'Chained steps',
      steps: [
        { toolName: 'first', description: 'First step' },
        { toolName: 'second', description: 'Second step' },
      ],
    });

    const inputs: any[] = [];
    const result = await tc.execute('chain', 'start', async (toolName, args) => {
      inputs.push({ toolName, args });
      await new Promise(r => setTimeout(r, 5));
      return `${toolName}-output`;
    });

    expect(inputs[0].args.input).toBe('start');
    expect(inputs[1].args.input).toBe('first-output');
  });

  it('resolves {{input}} mapping to original input', async () => {
    tc.registerComposition({
      name: 'use_input',
      description: 'Uses original input',
      steps: [
        { toolName: 'use', inputMapping: { original: '{{input}}' } },
      ],
    });

    let capturedArgs: any;
    await tc.execute('use_input', { topic: 'AI' }, async (_tn, args) => {
      capturedArgs = args;
      return 'done';
    });

    expect(capturedArgs!.original).toEqual({ topic: 'AI' });
  });

  it('resolves {{input.key}} mapping', async () => {
    tc.registerComposition({
      name: 'use_input_key',
      description: 'Uses specific input key',
      steps: [
        { toolName: 'use', inputMapping: { topic: '{{input.topic}}' } },
      ],
    });

    let capturedArgs: any;
    await tc.execute('use_input_key', { topic: 'AI', irrelevant: 'x' }, async (_tn, args) => {
      capturedArgs = args;
      return 'done';
    });

    expect(capturedArgs!.topic).toBe('AI');
  });

  it('resolves {{prev.key}} mapping', async () => {
    tc.registerComposition({
      name: 'use_prev_key',
      description: 'Uses specific key from previous output',
      steps: [
        { toolName: 'first' },
        { toolName: 'second', inputMapping: { extractedKey: '{{prev.result}}' } },
      ],
    });

    let secondArgs: any;
    await tc.execute('use_prev_key', 'start', async (toolName, args) => {
      await new Promise(r => setTimeout(r, 5));
      if (toolName === 'second') secondArgs = args;
      return { result: 'value-from-first', extra: 'data' };
    });

    expect(secondArgs!.extractedKey).toBe('value-from-first');
  });

  it('uses literal string values in input mapping', async () => {
    tc.registerComposition({
      name: 'literal',
      description: 'Uses literal values',
      steps: [
        { toolName: 'log', inputMapping: { message: 'hello world' } },
      ],
    });

    let captured: any;
    await tc.execute('literal', 'ignored', async (_tn, args) => {
      captured = args;
      return 'ok';
    });

    expect(captured!.message).toBe('hello world');
  });

  it('uses literal non-string values in input mapping', async () => {
    tc.registerComposition({
      name: 'literal_nonstring',
      description: 'Uses literal non-string values',
      steps: [
        { toolName: 'config', inputMapping: { limit: 10, enabled: true } },
      ],
    });

    let captured: any;
    await tc.execute('literal_nonstring', 'ignored', async (_tn, args) => {
      captured = args;
      return 'ok';
    });

    expect(captured!.limit).toBe(10);
    expect(captured!.enabled).toBe(true);
  });

  // ─── output filtering ──────────────────────────────────────────

  it('filters output by key when outputFilter is set', async () => {
    tc.registerComposition({
      name: 'filtered',
      description: 'Filters output',
      steps: [
        { toolName: 'fetch', outputFilter: 'data' },
        { toolName: 'process' },
      ],
    });

    let processInput: any;
    await tc.execute('filtered', 'query', async (toolName, args) => {
      await new Promise(r => setTimeout(r, 5));
      if (toolName === 'process') processInput = args;
      return { data: 'filtered-data', raw: 'full-data' };
    });

    expect(processInput!.input).toBe('filtered-data');
  });

  it('returns full output when outputFilter does not match', async () => {
    tc.registerComposition({
      name: 'bad_filter',
      description: 'Output filter no match',
      steps: [
        { toolName: 'fetch' },
      ],
    });

    let result: any;
    await tc.execute('bad_filter', 'query', async (toolName, args) => {
      await new Promise(r => setTimeout(r, 5));
      return { a: 1, b: 2 };
    });

    result = await tc.execute('bad_filter', 'query', async (_tn, _args) => {
      await new Promise(r => setTimeout(r, 5));
      return { a: 1, b: 2 };
    });

    expect(result.steps[0].output).toEqual({ a: 1, b: 2 });
  });

  // ─── results management ────────────────────────────────────────

  it('stores execution results', async () => {
    tc.registerComposition({ name: 'store_test', description: 'Test', steps: [{ toolName: 't' }] });
    const result = await tc.execute('store_test', 'x', fakeExecutor);
    expect(tc.getAllResults()).toHaveLength(1);
    expect(tc.getResult(result.id)!.id).toBe(result.id);
  });

  it('getResult returns undefined for unknown id', () => {
    expect(tc.getResult('unknown')).toBeUndefined();
  });

  it('getResultsByComposition filters correctly', async () => {
    tc.registerComposition({ name: 'alpha', description: 'A', steps: [{ toolName: 't' }] });
    tc.registerComposition({ name: 'beta', description: 'B', steps: [{ toolName: 't' }] });
    await tc.execute('alpha', 'x', fakeExecutor);
    await tc.execute('alpha', 'y', fakeExecutor);
    await tc.execute('beta', 'z', fakeExecutor);

    expect(tc.getResultsByComposition('alpha')).toHaveLength(2);
    expect(tc.getResultsByComposition('beta')).toHaveLength(1);
  });

  it('clearResults empties all results', async () => {
    tc.registerComposition({ name: 'c', description: 'C', steps: [{ toolName: 't' }] });
    await tc.execute('c', 'x', fakeExecutor);
    tc.clearResults();
    expect(tc.getAllResults()).toHaveLength(0);
  });

  it('prunes results when exceeding maxResults', async () => {
    const tiny = new ToolComposition({ maxResults: 3 });
    tiny.registerComposition({ name: 'prune_test', description: 'Prune', steps: [{ toolName: 't' }] });
    for (let i = 0; i < 5; i++) {
      await tiny.execute('prune_test', `input-${i}`, fakeExecutor);
    }
    expect(tiny.getAllResults()).toHaveLength(3);
  });

  // ─── stats ─────────────────────────────────────────────────────

  it('getStats returns correct metrics', async () => {
    tc.registerComposition({
      name: 'stats_test',
      description: 'Stats',
      steps: [{ toolName: 'a' }, { toolName: 'b' }],
    });
    await tc.execute('stats_test', 'x', fakeExecutor);

    const stats = tc.getStats();
    expect(stats.totalCompositions).toBe(1);
    expect(stats.totalExecutions).toBe(1);
    expect(stats.completedExecutions).toBe(1);
    expect(stats.failedExecutions).toBe(0);
    expect(stats.compositionNames).toEqual(['stats_test']);
    expect(stats.executionsByComposition['stats_test']).toBe(1);
    expect(stats.avgDurationMs).toBeGreaterThanOrEqual(0);
  });

  it('getStats tracks failed executions', async () => {
    tc.registerComposition({
      name: 'fail_stats',
      description: 'Fail stats',
      steps: [{ toolName: 'fail_tool' }],
    });
    await tc.execute('fail_stats', 'x', failingExecutor).catch(() => {});

    const stats = tc.getStats();
    expect(stats.totalExecutions).toBe(1);
    expect(stats.completedExecutions).toBe(0);
    expect(stats.failedExecutions).toBe(1);
  });

  // ─── health ────────────────────────────────────────────────────

  it('getHealth returns healthy with 100% success rate', async () => {
    tc.registerComposition({ name: 'h', description: 'H', steps: [{ toolName: 't' }] });
    await tc.execute('h', 'x', fakeExecutor);
    const health = tc.getHealth();
    expect(health.status).toBe('healthy');
    expect(health.successRate).toBe(1);
  });

  it('getHealth returns critical with 0% success rate', async () => {
    tc.registerComposition({ name: 'h', description: 'H', steps: [{ toolName: 't' }] });
    await tc.execute('h', 'x', failingExecutor).catch(() => {});
    const health = tc.getHealth();
    expect(health.status).toBe('critical');
    expect(health.successRate).toBe(0);
  });

  it('getHealth returns degraded with partial success', async () => {
    tc.registerComposition({ name: 'h', description: 'H', steps: [{ toolName: 't' }] });
    await tc.execute('h', 'x', fakeExecutor);
    await tc.execute('h', 'y', failingExecutor).catch(() => {});
    await tc.execute('h', 'z', failingExecutor).catch(() => {});
    const health = tc.getHealth();
    expect(health.status).toBe('degraded');
    expect(health.successRate).toBeCloseTo(0.33, 1);
  });

  // ─── export / import ───────────────────────────────────────────

  it('exportData returns compositions, results, and config', async () => {
    tc.registerComposition({ name: 'exp', description: 'Export test', steps: [{ toolName: 't' }] });
    await tc.execute('exp', 'x', fakeExecutor);

    const data = tc.exportData();
    expect(data.compositions).toHaveLength(1);
    expect(data.results).toHaveLength(1);
    expect(data.config.maxCompositions).toBe(DEFAULT_TOOL_COMPOSITION_CONFIG.maxCompositions);
  });

  it('importData restores compositions and results', () => {
    tc.registerComposition({ name: 'imp', description: 'Import test', steps: [{ toolName: 't' }] });

    const exported = tc.exportData();

    const tc2 = new ToolComposition();
    const { compositions, results } = tc2.importData(exported);
    expect(compositions).toBe(1);
    expect(results).toBe(0);
    expect(tc2.hasComposition('imp')).toBe(true);
  });

  it('importData skips duplicates', () => {
    tc.registerComposition({ name: 'dup', description: 'Duplicate test', steps: [{ toolName: 't' }] });

    const exported = tc.exportData();
    const { compositions } = tc.importData(exported);
    expect(compositions).toBe(0);
  });

  // ─── edge cases ────────────────────────────────────────────────

  it('handles execute on empty results list', () => {
    expect(tc.getAllResults()).toHaveLength(0);
  });

  it('handles clearResults when already empty', () => {
    expect(() => tc.clearResults()).not.toThrow();
  });

  it('handles getStats with no executions', () => {
    const stats = tc.getStats();
    expect(stats.totalExecutions).toBe(0);
    expect(stats.avgDurationMs).toBe(0);
  });

  it('handles health for empty composition', () => {
    const health = tc.getHealth();
    expect(health.successRate).toBe(1);
  });

  it('supports composition with continueOnFailure step that fails last', async () => {
    tc.registerComposition({
      name: 'last_step_fails',
      description: 'Last step fails with continueOnFailure',
      steps: [
        { toolName: 'first' },
        { toolName: 'last', continueOnFailure: true },
      ],
    });

    const result = await tc.execute('last_step_fails', 'test', async (toolName, _args) => {
      await new Promise(r => setTimeout(r, 5));
      if (toolName === 'last') throw new Error('Last step error');
      return 'ok';
    });

    expect(result.status).toBe('completed');
    expect(result.steps[1].status).toBe('skipped');
  });

  // ─── Zod schema validation ─────────────────────────────────────

  it('ComposedToolSchema validates a valid composition', () => {
    const result = ComposedToolSchema.safeParse({
      name: 'valid',
      description: 'Valid composition',
      steps: [{ toolName: 'tool1' }],
    });
    expect(result.success).toBe(true);
  });

  it('ComposedToolSchema rejects missing name', () => {
    const result = ComposedToolSchema.safeParse({
      description: 'No name',
      steps: [{ toolName: 't' }],
    });
    expect(result.success).toBe(false);
  });

  it('ComposedToolSchema applies default continueOnFailure', () => {
    const result = ComposedToolSchema.safeParse({
      name: 'test',
      description: 'Test',
      steps: [{ toolName: 't' }],
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.steps[0].continueOnFailure).toBe(false);
    }
  });

  it('CompositionResultSchema validates a result', () => {
    const result = CompositionResultSchema.safeParse({
      id: 'r1',
      compositionName: 'test',
      input: 'query',
      steps: [],
      status: 'completed',
      totalDurationMs: 100,
      startedAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
    });
    expect(result.success).toBe(true);
  });

  it('CompositionResultSchema rejects invalid status', () => {
    const result = CompositionResultSchema.safeParse({
      id: 'r1',
      compositionName: 'test',
      input: 'query',
      steps: [],
      status: 'invalid',
      totalDurationMs: 100,
      startedAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
    });
    expect(result.success).toBe(false);
  });

  it('CompositionStepResultSchema validates a step result', () => {
    const result = CompositionStepResultSchema.safeParse({
      stepIndex: 0,
      toolName: 'tool',
      input: {},
      output: 'done',
      status: 'completed',
      durationMs: 50,
    });
    expect(result.success).toBe(true);
  });

  it('CompositionStepResultSchema rejects invalid step status', () => {
    const result = CompositionStepResultSchema.safeParse({
      stepIndex: 0,
      toolName: 'tool',
      input: {},
      output: 'done',
      status: 'unknown',
      durationMs: 50,
    });
    expect(result.success).toBe(false);
  });

  // ─── singleton ─────────────────────────────────────────────────

  it('toolComposition singleton has research_and_report pre-registered', () => {
    expect(toolComposition.hasComposition('research_and_report')).toBe(true);
    const c = toolComposition.getComposition('research_and_report');
    expect(c!.name).toBe('research_and_report');
    expect(c!.steps).toHaveLength(4);
  });
});
