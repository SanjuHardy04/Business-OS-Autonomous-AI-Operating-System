import { describe, test, expect } from 'bun:test';

const sampleVariantA = { label: 'GPT-4o', model: 'gpt-4o', systemPrompt: 'You are helpful.', tools: ['search'] };
const sampleVariantB = { label: 'Claude 3.5', model: 'claude-3-5-sonnet', systemPrompt: 'You are concise.', tools: ['search', 'code'] };

const sampleExperimentInput = (id = 'exp-1') => ({
  id,
  name: 'Code Generation Test',
  description: 'Compare code output quality',
  variantA: sampleVariantA,
  variantB: sampleVariantB,
});

const sampleRun = (experimentId: string, testCaseId: string, variantLabel: string, overrides = {}) => ({
  id: `run-${variantLabel}-${testCaseId}`,
  experimentId,
  testCaseId,
  variantLabel,
  output: 'Generated code',
  tokensIn: 100,
  tokensOut: 50,
  cost: 0.002,
  latencyMs: 1200,
  qualityScore: 85,
  status: 'completed' as const,
  ...overrides,
});

describe('VariantConfigSchema', () => {
  test('validates a complete variant config', async () => {
    const { VariantConfigSchema } = await import('../ab-testing');
    const v = VariantConfigSchema.parse(sampleVariantA);
    expect(v.label).toBe('GPT-4o');
    expect(v.model).toBe('gpt-4o');
    expect(v.tools).toEqual(['search']);
  });

  test('applies defaults for missing fields', async () => {
    const { VariantConfigSchema } = await import('../ab-testing');
    const v = VariantConfigSchema.parse({ label: 'Min', model: 'm' });
    expect(v.systemPrompt).toBe('');
    expect(v.personalityProfileRef).toBe('');
    expect(v.tools).toEqual([]);
    expect(v.metadata).toEqual({});
  });

  test('rejects empty label', async () => {
    const { VariantConfigSchema } = await import('../ab-testing');
    expect(() => VariantConfigSchema.parse({ label: '', model: 'm' })).toThrow();
  });
});

describe('TestCaseSchema', () => {
  test('validates a complete test case', async () => {
    const { TestCaseSchema } = await import('../ab-testing');
    const tc = TestCaseSchema.parse({ id: 'tc-1', description: 'Hello world', taskInput: 'Write hello world' });
    expect(tc.id).toBe('tc-1');
    expect(tc.taskInput).toBe('Write hello world');
  });

  test('applies defaults', async () => {
    const { TestCaseSchema } = await import('../ab-testing');
    const tc = TestCaseSchema.parse({ id: 'tc-1', taskInput: 'Hi' });
    expect(tc.description).toBe('');
    expect(tc.expectedOutput).toBe('');
    expect(tc.metadata).toEqual({});
  });
});

describe('TestRunSchema', () => {
  test('validates a complete test run', async () => {
    const { TestRunSchema } = await import('../ab-testing');
    const r = TestRunSchema.parse(sampleRun('e1', 'tc-1', 'GPT-4o'));
    expect(r.status).toBe('completed');
    expect(r.qualityScore).toBe(85);
  });

  test('applies defaults', async () => {
    const { TestRunSchema } = await import('../ab-testing');
    const r = TestRunSchema.parse({ id: 'r1', experimentId: 'e1', testCaseId: 'tc-1', variantLabel: 'A' });
    expect(r.output).toBe('');
    expect(r.tokensIn).toBe(0);
    expect(r.tokensOut).toBe(0);
    expect(r.cost).toBe(0);
    expect(r.status).toBe('completed');
  });

  test('rejects qualityScore over 100', async () => {
    const { TestRunSchema } = await import('../ab-testing');
    expect(() => TestRunSchema.parse({ id: 'r1', experimentId: 'e1', testCaseId: 'tc-1', variantLabel: 'A', qualityScore: 101 })).toThrow();
  });
});

describe('ExperimentSchema', () => {
  test('validates a complete experiment', async () => {
    const { ExperimentSchema } = await import('../ab-testing');
    const e = ExperimentSchema.parse(sampleExperimentInput());
    expect(e.id).toBe('exp-1');
    expect(e.variantA.label).toBe('GPT-4o');
    expect(e.status).toBe('draft');
  });

  test('applies defaults', async () => {
    const { ExperimentSchema } = await import('../ab-testing');
    const e = ExperimentSchema.parse({ id: 'min', name: 'Min', variantA: sampleVariantA, variantB: sampleVariantB });
    expect(e.description).toBe('');
    expect(e.cases).toEqual([]);
    expect(e.runs).toEqual([]);
    expect(e.scoringWeights.quality).toBe(50);
    expect(e.scoringWeights.cost).toBe(30);
    expect(e.scoringWeights.latency).toBe(20);
    expect(e.status).toBe('draft');
  });
});

describe('ABTestingFramework', () => {
  test('starts empty', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine = new ABTestingFramework();
    expect(engine.listExperiments()).toEqual([]);
  });

  test('createExperiment adds an experiment', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine = new ABTestingFramework();
    const e = engine.createExperiment(sampleExperimentInput());
    expect(e.id).toBe('exp-1');
    expect(e.name).toBe('Code Generation Test');
  });

  test('createExperiment throws on duplicate id', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine = new ABTestingFramework();
    engine.createExperiment(sampleExperimentInput());
    expect(() => engine.createExperiment(sampleExperimentInput())).toThrow('already exists');
  });

  test('getExperiment returns by id', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine = new ABTestingFramework();
    engine.createExperiment(sampleExperimentInput());
    const e = engine.getExperiment('exp-1');
    expect(e).toBeDefined();
    expect(e!.name).toBe('Code Generation Test');
  });

  test('getExperiment returns undefined for unknown id', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine = new ABTestingFramework();
    expect(engine.getExperiment('nope')).toBeUndefined();
  });

  test('listExperiments returns all', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine = new ABTestingFramework();
    engine.createExperiment(sampleExperimentInput('e1'));
    engine.createExperiment(sampleExperimentInput('e2'));
    const all = engine.listExperiments();
    expect(all).toHaveLength(2);
  });

  test('removeExperiment deletes an experiment', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine = new ABTestingFramework();
    engine.createExperiment(sampleExperimentInput());
    expect(engine.removeExperiment('exp-1')).toBe(true);
    expect(engine.getExperiment('exp-1')).toBeUndefined();
  });

  test('removeExperiment throws on unknown', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine = new ABTestingFramework();
    expect(() => engine.removeExperiment('nope')).toThrow('not found');
  });

  test('updateExperiment modifies fields', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine = new ABTestingFramework();
    engine.createExperiment(sampleExperimentInput());
    const updated = engine.updateExperiment('exp-1', { name: 'Updated Name', description: 'New desc' });
    expect(updated.name).toBe('Updated Name');
    expect(updated.description).toBe('New desc');
  });

  test('updateExperiment throws on unknown', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine = new ABTestingFramework();
    expect(() => engine.updateExperiment('nope', { name: 'X' })).toThrow('not found');
  });

  test('addCase adds to experiment', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine = new ABTestingFramework();
    engine.createExperiment(sampleExperimentInput());
    const tc = engine.addCase('exp-1', { id: 'tc-1', taskInput: 'Write code' });
    expect(tc.id).toBe('tc-1');
    expect(engine.getCases('exp-1')).toHaveLength(1);
  });

  test('addCase throws on duplicate case id', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine = new ABTestingFramework();
    engine.createExperiment(sampleExperimentInput());
    engine.addCase('exp-1', { id: 'tc-1', taskInput: 'Hi' });
    expect(() => engine.addCase('exp-1', { id: 'tc-1', taskInput: 'Hi again' })).toThrow('already exists');
  });

  test('addCase throws on unknown experiment', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine = new ABTestingFramework();
    expect(() => engine.addCase('nope', { id: 'tc-1', taskInput: 'Hi' })).toThrow('not found');
  });

  test('removeCase removes a test case', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine = new ABTestingFramework();
    engine.createExperiment(sampleExperimentInput());
    engine.addCase('exp-1', { id: 'tc-1', taskInput: 'Hi' });
    expect(engine.removeCase('exp-1', 'tc-1')).toBe(true);
    expect(engine.getCases('exp-1')).toHaveLength(0);
  });

  test('removeCase throws on unknown case', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine = new ABTestingFramework();
    engine.createExperiment(sampleExperimentInput());
    expect(() => engine.removeCase('exp-1', 'nope')).toThrow('not found');
  });

  test('recordRun adds a run', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine = new ABTestingFramework();
    engine.createExperiment(sampleExperimentInput());
    const run = engine.recordRun('exp-1', sampleRun('exp-1', 'tc-1', 'GPT-4o'));
    expect(run.id).toBe('run-GPT-4o-tc-1');
    expect(run.qualityScore).toBe(85);
  });

  test('getRuns returns all runs for experiment', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine = new ABTestingFramework();
    engine.createExperiment(sampleExperimentInput());
    engine.recordRun('exp-1', sampleRun('exp-1', 'tc-1', 'GPT-4o'));
    engine.recordRun('exp-1', sampleRun('exp-1', 'tc-1', 'Claude 3.5'));
    expect(engine.getRuns('exp-1')).toHaveLength(2);
  });

  test('getRunsByVariant filters by variant label', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine = new ABTestingFramework();
    engine.createExperiment(sampleExperimentInput());
    engine.recordRun('exp-1', sampleRun('exp-1', 'tc-1', 'GPT-4o'));
    engine.recordRun('exp-1', sampleRun('exp-1', 'tc-1', 'Claude 3.5'));
    expect(engine.getRunsByVariant('exp-1', 'GPT-4o')).toHaveLength(1);
  });

  test('compare returns a WinnerResult', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine = new ABTestingFramework();
    engine.createExperiment(sampleExperimentInput());
    engine.addCase('exp-1', { id: 'tc-1', taskInput: 'Write factorial' });
    engine.recordRun('exp-1', sampleRun('exp-1', 'tc-1', 'GPT-4o', { qualityScore: 90, cost: 0.003, latencyMs: 800 }));
    engine.recordRun('exp-1', sampleRun('exp-1', 'tc-1', 'Claude 3.5', { qualityScore: 80, cost: 0.001, latencyMs: 1500 }));
    const result = engine.compare('exp-1');
    expect(['A', 'B', 'tie']).toContain(result.winner);
    expect(result.scoresA).toBeDefined();
    expect(result.scoresB).toBeDefined();
    expect(result.breakdown.quality).toBeDefined();
    expect(result.confidence).toBe('low');
  });

  test('compare with 20+ runs gives high confidence', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine = new ABTestingFramework();
    engine.createExperiment(sampleExperimentInput());
    engine.addCase('exp-1', { id: 'tc-1', taskInput: 'Test' });
    for (let i = 0; i < 10; i++) {
      engine.recordRun('exp-1', sampleRun('exp-1', 'tc-1', 'GPT-4o', { id: `ra${i}`, qualityScore: 90 }));
      engine.recordRun('exp-1', sampleRun('exp-1', 'tc-1', 'Claude 3.5', { id: `rb${i}`, qualityScore: 80 }));
    }
    const result = engine.compare('exp-1');
    expect(result.confidence).toBe('high');
  });

  test('compare with 10+ runs gives medium confidence', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine = new ABTestingFramework();
    engine.createExperiment(sampleExperimentInput());
    engine.addCase('exp-1', { id: 'tc-1', taskInput: 'Test' });
    for (let i = 0; i < 5; i++) {
      engine.recordRun('exp-1', sampleRun('exp-1', 'tc-1', 'GPT-4o', { id: `ra${i}`, qualityScore: 90 }));
      engine.recordRun('exp-1', sampleRun('exp-1', 'tc-1', 'Claude 3.5', { id: `rb${i}`, qualityScore: 80 }));
    }
    const result = engine.compare('exp-1');
    expect(result.confidence).toBe('medium');
  });

  test('declareWinner sets status to completed and stores winner', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine = new ABTestingFramework();
    engine.createExperiment(sampleExperimentInput());
    engine.addCase('exp-1', { id: 'tc-1', taskInput: 'Test' });
    engine.recordRun('exp-1', sampleRun('exp-1', 'tc-1', 'GPT-4o', { qualityScore: 90 }));
    engine.recordRun('exp-1', sampleRun('exp-1', 'tc-1', 'Claude 3.5', { qualityScore: 70 }));
    const result = engine.declareWinner('exp-1');
    expect(result.winner).toBeDefined();
    const exp = engine.getExperiment('exp-1')!;
    expect(exp.status).toBe('completed');
    expect(exp.winner).toBe(result.winner);
  });

  test('getStats returns correct aggregates', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine = new ABTestingFramework();
    engine.createExperiment(sampleExperimentInput('e1'));
    engine.createExperiment({ ...sampleExperimentInput('e2'), status: 'completed' });
    engine.addCase('e1', { id: 'tc-1', taskInput: 'Hi' });
    engine.recordRun('e1', sampleRun('e1', 'tc-1', 'GPT-4o', { cost: 0.002, latencyMs: 1000, qualityScore: 80 }));
    engine.recordRun('e1', sampleRun('e1', 'tc-1', 'Claude 3.5', { cost: 0.001, latencyMs: 2000, qualityScore: 90 }));
    const stats = engine.getStats();
    expect(stats.totalExperiments).toBe(2);
    expect(stats.totalRuns).toBe(2);
    expect(stats.byStatus.draft).toBe(1);
    expect(stats.byStatus.completed).toBe(1);
    expect(stats.avgQualityScore).toBeGreaterThan(0);
    expect(stats.avgCost).toBeGreaterThan(0);
  });

  test('getHealth returns healthy when experiments exist', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine = new ABTestingFramework();
    engine.createExperiment(sampleExperimentInput());
    const health = engine.getHealth();
    expect(health.status).toBe('healthy');
    expect(health.totalExperiments).toBe(1);
  });

  test('getHealth returns degraded when no experiments', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine = new ABTestingFramework();
    const health = engine.getHealth();
    expect(health.status).toBe('degraded');
    expect(health.totalExperiments).toBe(0);
  });

  test('exportData returns all experiments', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine = new ABTestingFramework();
    engine.createExperiment(sampleExperimentInput('e1'));
    engine.createExperiment(sampleExperimentInput('e2'));
    const data = engine.exportData();
    expect(data.experiments).toHaveLength(2);
  });

  test('importData restores experiments', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine1 = new ABTestingFramework();
    engine1.createExperiment(sampleExperimentInput());
    const data = engine1.exportData();
    const engine2 = new ABTestingFramework();
    const imported = data.experiments.map(e => ({ ...e, id: `imported-${e.id}` }));
    engine2.importData({ experiments: imported });
    expect(engine2.getExperiment('imported-exp-1')).toBeDefined();
    expect(engine2.listExperiments()).toHaveLength(1);
  });

  test('experiments have timestamps', async () => {
    const { ABTestingFramework } = await import('../ab-testing');
    const engine = new ABTestingFramework();
    engine.createExperiment(sampleExperimentInput());
    const e = engine.getExperiment('exp-1')!;
    expect(e.createdAt).toBeDefined();
    expect(e.updatedAt).toBeDefined();
  });
});

describe('singleton', () => {
  test('abTestingFramework is an ABTestingFramework instance', async () => {
    const { abTestingFramework, ABTestingFramework } = await import('../ab-testing');
    expect(abTestingFramework).toBeInstanceOf(ABTestingFramework);
  });

  test('singleton starts empty', async () => {
    const { abTestingFramework } = await import('../ab-testing');
    expect(abTestingFramework.listExperiments()).toEqual([]);
  });
});
