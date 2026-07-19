import { describe, test, expect } from 'bun:test';

// ─── Sample Data ──────────────────────────────────────────────────

const sampleProgram = (id = 'prog-1') => ({
  id,
  name: 'Optimize Temperature',
  description: 'Find optimal temperature for code generation',
  parameters: [
    { name: 'temperature', type: 'float' as const, min: 0, max: 1, step: 0.1 },
    { name: 'topP', type: 'float' as const, min: 0, max: 1, step: 0.1 },
  ],
  searchStrategy: 'grid' as const,
  objectiveMetric: 'qualityScore',
  constraints: [],
  maxConfigs: 50,
});

const sampleConfig = (id = 'cfg-1') => ({
  id,
  programId: 'prog-1',
  params: { temperature: 0.3, topP: 0.9 },
  labels: { temperature: '0.3', topP: '0.9' },
});

const sampleRun = (id = 'run-1') => ({
  id,
  programId: 'prog-1',
  configId: 'cfg-1',
  experimentId: 'exp-1',
  config: sampleConfig(),
  abTestResult: {
    winner: 'new' as const,
    scoresBaseline: { quality: 70, cost: 0.002, latency: 1200, composite: 65 },
    scoresNew: { quality: 85, cost: 0.003, latency: 800, composite: 78 },
    confidence: 'medium' as const,
    breakdown: { quality: { baseline: 70, new: 85, diff: -15 }, cost: { baseline: 0.002, new: 0.003, diff: -0.001 }, latency: { baseline: 1200, new: 800, diff: 400 } },
    message: 'Config wins',
  },
  compositeScore: 78,
  durationMs: 5000,
});

const sampleConvergence = () => ({
  bestConfigId: 'cfg-3',
  bestScore: 92,
  iterationsWithoutImprovement: 0,
  stallLimit: 5,
  maxIterations: 20,
  iteration: 3,
  converged: false,
});

const sampleResearchConfig = () => ({
  maxParallelRuns: 4,
  convergenceThreshold: 1,
  stallLimit: 5,
  maxIterations: 20,
});

// ─── ResearchProgramSchema Tests ──────────────────────────────────

describe('ResearchProgramSchema', () => {
  test('validates a complete program', async () => {
    const { ResearchProgramSchema } = await import('../research-agent');
    const p = ResearchProgramSchema.parse(sampleProgram());
    expect(p.id).toBe('prog-1');
    expect(p.parameters).toHaveLength(2);
    expect(p.searchStrategy).toBe('grid');
  });

  test('applies defaults for missing fields', async () => {
    const { ResearchProgramSchema } = await import('../research-agent');
    const p = ResearchProgramSchema.parse({ id: 'p1', name: 'Test', parameters: [{ name: 'temp', type: 'float', min: 0, max: 1, step: 0.1 }], objectiveMetric: 'qualityScore' });
    expect(p.description).toBe('');
    expect(p.constraints).toEqual([]);
    expect(p.maxConfigs).toBe(50);
    expect(p.searchStrategy).toBe('grid');
  });

  test('rejects empty id', async () => {
    const { ResearchProgramSchema } = await import('../research-agent');
    expect(() => ResearchProgramSchema.parse({ id: '', name: 'Test', parameters: [], objectiveMetric: 'score' })).toThrow();
  });

  test('rejects empty name', async () => {
    const { ResearchProgramSchema } = await import('../research-agent');
    expect(() => ResearchProgramSchema.parse({ id: 'p1', name: '', parameters: [], objectiveMetric: 'score' })).toThrow();
  });

  test('rejects invalid searchStrategy', async () => {
    const { ResearchProgramSchema } = await import('../research-agent');
    expect(() => ResearchProgramSchema.parse({ id: 'p1', name: 'Test', parameters: [{ name: 't', type: 'float', min: 0, max: 1, step: 0.1 }], objectiveMetric: 'score', searchStrategy: 'unknown' })).toThrow();
  });

  test('rejects maxConfigs less than 1', async () => {
    const { ResearchProgramSchema } = await import('../research-agent');
    expect(() => ResearchProgramSchema.parse({ ...sampleProgram(), maxConfigs: 0 })).toThrow();
  });

  test('rejects maxConfigs above 1000', async () => {
    const { ResearchProgramSchema } = await import('../research-agent');
    expect(() => ResearchProgramSchema.parse({ ...sampleProgram(), maxConfigs: 1001 })).toThrow();
  });

  test('rejects parameter with negative min when type is float', async () => {
    const { ResearchProgramSchema } = await import('../research-agent');
    expect(() => ResearchProgramSchema.parse({ ...sampleProgram(), parameters: [{ name: 't', type: 'float', min: -1, max: 1, step: 0.1 }] })).toThrow();
  });

  test('rejects parameter with min greater than max', async () => {
    const { ResearchProgramSchema } = await import('../research-agent');
    expect(() => ResearchProgramSchema.parse({ ...sampleProgram(), parameters: [{ name: 't', type: 'float', min: 0.8, max: 0.2, step: 0.1 }] })).toThrow();
  });

  test('accepts integer parameter type', async () => {
    const { ResearchProgramSchema } = await import('../research-agent');
    const p = ResearchProgramSchema.parse({ ...sampleProgram(), parameters: [{ name: 'batchSize', type: 'integer' as const, min: 1, max: 64, step: 1, values: null }] } as any);
    expect(p.parameters[0].type).toBe('integer');
  });

  test('accepts categorical parameter with values', async () => {
    const { ResearchProgramSchema } = await import('../research-agent');
    const p = ResearchProgramSchema.parse({ ...sampleProgram(), parameters: [{ name: 'model', type: 'categorical' as const, values: ['gpt-4o', 'claude-3', 'gemini-pro'] }] } as any);
    expect(p.parameters[0].type).toBe('categorical');
    expect(p.parameters[0].values).toHaveLength(3);
  });

  test('rejects categorical parameter without values', async () => {
    const { ResearchProgramSchema } = await import('../research-agent');
    expect(() => ResearchProgramSchema.parse({ ...sampleProgram(), parameters: [{ name: 'model', type: 'categorical' }] } as any)).toThrow();
  });
});

// ─── ExperimentConfigSchema Tests ──────────────────────────────────

describe('ExperimentConfigSchema', () => {
  test('validates a complete config', async () => {
    const { ExperimentConfigSchema } = await import('../research-agent');
    const c = ExperimentConfigSchema.parse(sampleConfig());
    expect(c.id).toBe('cfg-1');
    expect(c.params.temperature).toBe(0.3);
    expect(c.labels.temperature).toBe('0.3');
  });

  test('applies defaults for missing fields', async () => {
    const { ExperimentConfigSchema } = await import('../research-agent');
    const c = ExperimentConfigSchema.parse({ id: 'c1', programId: 'p1', params: { temp: 0.5 } });
    expect(c.labels).toEqual({});
  });

  test('rejects empty id', async () => {
    const { ExperimentConfigSchema } = await import('../research-agent');
    expect(() => ExperimentConfigSchema.parse({ id: '', programId: 'p1', params: { t: 1 } })).toThrow();
  });
});

// ─── ResearchRunSchema Tests ──────────────────────────────────────

describe('ResearchRunSchema', () => {
  test('validates a complete research run', async () => {
    const { ResearchRunSchema } = await import('../research-agent');
    const r = ResearchRunSchema.parse(sampleRun());
    expect(r.id).toBe('run-1');
    expect(r.compositeScore).toBe(78);
    expect(r.abTestResult!.winner).toBe('new');
  });

  test('applies defaults for missing fields', async () => {
    const { ResearchRunSchema } = await import('../research-agent');
    const r = ResearchRunSchema.parse({ id: 'r1', programId: 'p1', configId: 'c1', experimentId: 'e1', config: sampleConfig(), compositeScore: 0, durationMs: 0 });
    expect(r.compositeScore).toBe(0);
    expect(r.timestamp).toBeDefined();
  });
});

// ─── ConvergenceStateSchema Tests ─────────────────────────────────

describe('ConvergenceStateSchema', () => {
  test('validates a complete convergence state', async () => {
    const { ConvergenceStateSchema } = await import('../research-agent');
    const c = ConvergenceStateSchema.parse(sampleConvergence());
    expect(c.bestScore).toBe(92);
    expect(c.converged).toBe(false);
  });

  test('applies defaults', async () => {
    const { ConvergenceStateSchema } = await import('../research-agent');
    const c = ConvergenceStateSchema.parse({ bestConfigId: 'c1', bestScore: 80, stallLimit: 5, maxIterations: 20 });
    expect(c.iteration).toBe(0);
    expect(c.iterationsWithoutImprovement).toBe(0);
    expect(c.converged).toBe(false);
  });

  test('marks converged when iterationsWithoutImprovement >= stallLimit', async () => {
    const { ConvergenceStateSchema } = await import('../research-agent');
    const c = ConvergenceStateSchema.parse({ bestConfigId: 'c1', bestScore: 80, iterationsWithoutImprovement: 5, stallLimit: 5, maxIterations: 20, iteration: 10 });
    expect(c.converged).toBe(true);
  });

  test('marks converged when iteration >= maxIterations', async () => {
    const { ConvergenceStateSchema } = await import('../research-agent');
    const c = ConvergenceStateSchema.parse({ bestConfigId: 'c1', bestScore: 80, iterationsWithoutImprovement: 2, stallLimit: 5, maxIterations: 20, iteration: 20 });
    expect(c.converged).toBe(true);
  });
});

// ─── ResearchAgentConfigSchema Tests ──────────────────────────────

describe('ResearchAgentConfigSchema', () => {
  test('validates a complete config', async () => {
    const { ResearchAgentConfigSchema } = await import('../research-agent');
    const c = ResearchAgentConfigSchema.parse(sampleResearchConfig());
    expect(c.maxParallelRuns).toBe(4);
    expect(c.convergenceThreshold).toBe(1);
  });

  test('applies defaults', async () => {
    const { ResearchAgentConfigSchema } = await import('../research-agent');
    const c = ResearchAgentConfigSchema.parse({});
    expect(c.maxParallelRuns).toBe(4);
    expect(c.convergenceThreshold).toBe(1);
    expect(c.stallLimit).toBe(5);
    expect(c.maxIterations).toBe(20);
  });

  test('rejects maxParallelRuns less than 1', async () => {
    const { ResearchAgentConfigSchema } = await import('../research-agent');
    expect(() => ResearchAgentConfigSchema.parse({ maxParallelRuns: 0 })).toThrow();
  });

  test('rejects maxIterations less than 1', async () => {
    const { ResearchAgentConfigSchema } = await import('../research-agent');
    expect(() => ResearchAgentConfigSchema.parse({ maxIterations: 0 })).toThrow();
  });
});

// ─── ResearchAgentStats/Health Schema Tests ───────────────────────

describe('ResearchAgentStatsSchema', () => {
  test('validates stats', async () => {
    const { ResearchAgentStatsSchema } = await import('../research-agent');
    const s = ResearchAgentStatsSchema.parse({
      totalPrograms: 5,
      totalRuns: 20,
      totalExperiments: 10,
      completedPrograms: 3,
      convergedPrograms: 2,
      avgIterationsPerProgram: 4.5,
      bestScoreEver: 95,
    });
    expect(s.totalPrograms).toBe(5);
    expect(s.convergedPrograms).toBe(2);
  });
});

describe('ResearchAgentHealthSchema', () => {
  test('validates health', async () => {
    const { ResearchAgentHealthSchema } = await import('../research-agent');
    const h = ResearchAgentHealthSchema.parse({
      status: 'healthy',
      totalPrograms: 3,
      activePrograms: 1,
      convergedPrograms: 2,
      totalExperiments: 15,
    });
    expect(h.status).toBe('healthy');
  });

  test('rejects invalid status', async () => {
    const { ResearchAgentHealthSchema } = await import('../research-agent');
    expect(() => ResearchAgentHealthSchema.parse({ status: 'unknown', totalPrograms: 1, activePrograms: 0, convergedPrograms: 1, totalExperiments: 0 })).toThrow();
  });
});

// ─── generateConfigs — Grid Search ─────────────────────────────────

describe('generateConfigs — grid search', () => {
  test('generates all combinations for 2 float params with step', async () => {
    const { generateConfigs } = await import('../research-agent');
    const program = sampleProgram('prog-grid');
    const configs = generateConfigs(program);
    expect(configs).toHaveLength(50);
    expect(configs[0].programId).toBe('prog-grid');
    expect(configs[0].params).toBeDefined();
    expect(configs[0].labels).toBeDefined();
  });

  test('respects maxConfigs cap', async () => {
    const { generateConfigs } = await import('../research-agent');
    const program = { ...sampleProgram('prog-cap'), maxConfigs: 10 };
    const configs = generateConfigs(program);
    expect(configs.length).toBeLessThanOrEqual(10);
  });

  test('generates correct values for float parameter', async () => {
    const { generateConfigs } = await import('../research-agent');
    const program = {
      id: 'prog-float',
      name: 'Float Test',
      parameters: [
        { name: 'temp', type: 'float' as const, min: 0, max: 0.5, step: 0.1 },
      ],
      searchStrategy: 'grid' as const,
      objectiveMetric: 'score',
      constraints: [],
      maxConfigs: 50,
    };
    const configs = generateConfigs(program);
    expect(configs).toHaveLength(6);
    expect(configs[0].params.temp).toBe(0);
    expect(configs[1].params.temp).toBe(0.1);
    expect(configs[5].params.temp).toBe(0.5);
  });

  test('generates correct values for integer parameter', async () => {
    const { generateConfigs } = await import('../research-agent');
    const program = {
      id: 'prog-int',
      name: 'Int Test',
      parameters: [
        { name: 'batch', type: 'integer' as const, min: 1, max: 4, step: 1 },
      ],
      searchStrategy: 'grid' as const,
      objectiveMetric: 'score',
      constraints: [],
      maxConfigs: 50,
    };
    const configs = generateConfigs(program);
    expect(configs).toHaveLength(4);
    expect(configs.map(c => c.params.batch)).toEqual([1, 2, 3, 4]);
  });

  test('generates correct values for categorical parameter', async () => {
    const { generateConfigs } = await import('../research-agent');
    const program = {
      id: 'prog-cat',
      name: 'Cat Test',
      parameters: [
        { name: 'model', type: 'categorical' as const, values: ['gpt-4o', 'claude-3', 'gemini-pro'] },
      ],
      searchStrategy: 'grid' as const,
      objectiveMetric: 'score',
      constraints: [],
      maxConfigs: 50,
    };
    const configs = generateConfigs(program);
    expect(configs).toHaveLength(3);
    expect(configs.map(c => c.params.model)).toEqual(['gpt-4o', 'claude-3', 'gemini-pro']);
  });

  test('generates labels for float values', async () => {
    const { generateConfigs } = await import('../research-agent');
    const program = {
      id: 'prog-label',
      name: 'Label Test',
      parameters: [
        { name: 'temp', type: 'float' as const, min: 0, max: 1, step: 0.5 },
      ],
      searchStrategy: 'grid' as const,
      objectiveMetric: 'score',
      constraints: [],
      maxConfigs: 50,
    };
    const configs = generateConfigs(program);
    expect(configs[0].labels.temp).toBe('0');
    expect(configs[1].labels.temp).toBe('0.5');
    expect(configs[2].labels.temp).toBe('1');
  });

  test('throws for program with no parameters', async () => {
    const { generateConfigs } = await import('../research-agent');
    const program = {
      id: 'prog-empty',
      name: 'Empty',
      parameters: [],
      searchStrategy: 'grid' as const,
      objectiveMetric: 'score',
      constraints: [],
      maxConfigs: 50,
    };
    expect(() => generateConfigs(program)).toThrow();
  });
});

// ─── generateConfigs — Random Search ──────────────────────────────

describe('generateConfigs — random search', () => {
  test('generates requested number of random configs', async () => {
    const { generateConfigs } = await import('../research-agent');
    const program = {
      id: 'prog-rand',
      name: 'Random Test',
      parameters: [
        { name: 'temp', type: 'float' as const, min: 0, max: 1, step: 0.01 },
        { name: 'topP', type: 'float' as const, min: 0, max: 1, step: 0.01 },
      ],
      searchStrategy: 'random' as const,
      objectiveMetric: 'score',
      constraints: [],
      maxConfigs: 10,
    };
    const configs = generateConfigs(program);
    expect(configs).toHaveLength(10);
    for (const c of configs) {
      expect(typeof c.params.temp).toBe('number');
      expect(c.params.temp).toBeGreaterThanOrEqual(0);
      expect(c.params.temp).toBeLessThanOrEqual(1);
    }
  });

  test('generates unique configs', async () => {
    const { generateConfigs } = await import('../research-agent');
    const program = {
      id: 'prog-uniq',
      name: 'Unique Test',
      parameters: [
        { name: 'temp', type: 'float' as const, min: 0, max: 1, step: 0.01 },
        { name: 'topP', type: 'float' as const, min: 0, max: 1, step: 0.01 },
        { name: 'model', type: 'categorical' as const, values: ['gpt-4o', 'claude-3', 'gemini-pro'] },
      ],
      searchStrategy: 'random' as const,
      objectiveMetric: 'score',
      constraints: [],
      maxConfigs: 5,
    };
    const configs = generateConfigs(program);
    const ids = configs.map(c => c.id);
    expect(new Set(ids).size).toBe(5);
  });

  test('handles categorical params in random search', async () => {
    const { generateConfigs } = await import('../research-agent');
    const program = {
      id: 'prog-rcat',
      name: 'Cat Random',
      parameters: [
        { name: 'model', type: 'categorical' as const, values: ['gpt-4o', 'claude-3', 'gemini-pro'] },
      ],
      searchStrategy: 'random' as const,
      objectiveMetric: 'score',
      constraints: [],
      maxConfigs: 10,
    };
    const configs = generateConfigs(program);
    expect(configs.length).toBeGreaterThanOrEqual(1);
    expect(configs.length).toBeLessThanOrEqual(3);
    for (const c of configs) {
      expect(['gpt-4o', 'claude-3', 'gemini-pro']).toContain(c.params.model);
    }
  });
});

// ─── ResearchAgentEngine ──────────────────────────────────────────

describe('ResearchAgentEngine', () => {
  async function makeEngine() {
    const { ABTestingFramework } = await import('../ab-testing');
    const { ResearchAgentEngine } = await import('../research-agent');
    return new ResearchAgentEngine(new ABTestingFramework());
  }

  test('starts empty', async () => {
    const engine = await makeEngine();
    expect(engine.listPrograms()).toEqual([]);
    expect(engine.getRuns()).toEqual([]);
  });

  test('setProgram stores a program', async () => {
    const engine = await makeEngine();
    const p = engine.setProgram(sampleProgram('prog-1'));
    expect(p.id).toBe('prog-1');
    expect(engine.getProgram('prog-1')).toBeDefined();
  });

  test('setProgram updates existing program', async () => {
    const engine = await makeEngine();
    engine.setProgram({ ...sampleProgram('prog-1'), description: 'v1' });
    engine.setProgram({ ...sampleProgram('prog-1'), description: 'v2' });
    const p = engine.getProgram('prog-1');
    expect(p!.description).toBe('v2');
  });

  test('getProgram returns undefined for unknown id', async () => {
    const engine = await makeEngine();
    expect(engine.getProgram('nope')).toBeUndefined();
  });

  test('removeProgram deletes a program', async () => {
    const engine = await makeEngine();
    engine.setProgram(sampleProgram('prog-1'));
    expect(engine.removeProgram('prog-1')).toBe(true);
    expect(engine.getProgram('prog-1')).toBeUndefined();
  });

  test('listPrograms returns all programs', async () => {
    const engine = await makeEngine();
    engine.setProgram({ ...sampleProgram('p1') });
    engine.setProgram({ ...sampleProgram('p2') });
    expect(engine.listPrograms()).toHaveLength(2);
  });

  test('run generates configs and records a run for each', async () => {
    const engine = await makeEngine();
    engine.setProgram({
      id: 'prog-run',
      name: 'Run Test',
      parameters: [
        { name: 'temp', type: 'float' as const, min: 0, max: 0.5, step: 0.5 },
      ],
      searchStrategy: 'grid' as const,
      objectiveMetric: 'score',
      constraints: [],
      maxConfigs: 50,
    });

    const runs = await engine.run('prog-run');
    expect(runs).toHaveLength(2);
    expect(engine.getRuns()).toHaveLength(2);
    expect(engine.getRun(runs[0].id)).toBeDefined();
  });

  test('run throws for unknown program', async () => {
    const engine = await makeEngine();
    await expect(engine.run('nope')).rejects.toThrow('not found');
  });

  test('analyze ranks configs and updates convergence', async () => {
    const engine = await makeEngine();
    engine.setProgram(sampleProgram('prog-analyze'));

    const runs = await engine.run('prog-analyze');
    const config1 = runs[0].config;
    const config2 = runs[1].config;

    engine.recordResult('prog-analyze', config1.id, {
      winner: 'new',
      scoresBaseline: { quality: 50, cost: 0.002, latency: 1000, composite: 50 },
      scoresNew: { quality: 70, cost: 0.002, latency: 1000, composite: 70 },
      confidence: 'medium',
      breakdown: { quality: { baseline: 50, new: 70, diff: 20 }, cost: { baseline: 0.002, new: 0.002, diff: 0 }, latency: { baseline: 1000, new: 1000, diff: 0 } },
      message: 'Config improves quality',
    });

    engine.recordResult('prog-analyze', config2.id, {
      winner: 'new',
      scoresBaseline: { quality: 50, cost: 0.002, latency: 1000, composite: 50 },
      scoresNew: { quality: 90, cost: 0.002, latency: 1000, composite: 90 },
      confidence: 'high',
      breakdown: { quality: { baseline: 50, new: 90, diff: 40 }, cost: { baseline: 0.002, new: 0.002, diff: 0 }, latency: { baseline: 1000, new: 1000, diff: 0 } },
      message: 'Config significantly improves quality',
    });

    const result = engine.analyze('prog-analyze');
    expect(result.bestConfigId).toBe(config2.id);
    expect(result.bestScore).toBe(90);
    expect(result.iteration).toBe(1);
  });

  test('getOptimalConfig returns best config', async () => {
    const engine = await makeEngine();
    engine.setProgram(sampleProgram('prog-opt'));
    await engine.run('prog-opt');
    expect(engine.getOptimalConfig('prog-opt')).toBeNull();
  });

  test('getConvergence returns convergence state', async () => {
    const engine = await makeEngine();
    engine.setProgram(sampleProgram('prog-cv'));
    const c = engine.getConvergence('prog-cv');
    expect(c.bestScore).toBe(0);
    expect(c.converged).toBe(false);
  });

  test('getHealth returns degraded when no programs', async () => {
    const engine = await makeEngine();
    const h = engine.getHealth();
    expect(h.status).toBe('degraded');
  });

  test('getStats returns correct aggregates', async () => {
    const engine = await makeEngine();
    engine.setProgram(sampleProgram('prog-stats'));
    await engine.run('prog-stats');
    const s = engine.getStats();
    expect(s.totalPrograms).toBe(1);
    expect(s.totalRuns).toBeGreaterThan(0);
  });

  test('exportData and importData round-trip', async () => {
    const engine1 = await makeEngine();
    engine1.setProgram(sampleProgram('prog-exp'));
    await engine1.run('prog-exp');
    const data = engine1.exportData();

    const engine2 = await makeEngine();
    engine2.importData(data);
    expect(engine2.listPrograms()).toHaveLength(1);
    expect(engine2.getRuns().length).toBeGreaterThan(0);
  });
});
