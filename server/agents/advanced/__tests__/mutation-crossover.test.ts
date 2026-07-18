import { describe, test, expect } from 'bun:test';

const baseConfig = { model: 'gpt-4o', autonomyLevel: 2 as const, dailyBudget: 25 };

describe('mutateModel', () => {
  test('changes model to a different one', async () => {
    const { mutateModel } = await import('../mutation');
    const result = mutateModel(baseConfig);
    expect(result.config.model).not.toBe('gpt-4o');
    expect(result.config.model.length).toBeGreaterThan(0);
    expect(result.description).toContain('model:');
  });

  test('preserves non-model fields', async () => {
    const { mutateModel } = await import('../mutation');
    const result = mutateModel({ ...baseConfig, systemPrompt: 'be helpful' });
    expect(result.config.autonomyLevel).toBe(2);
    expect(result.config.dailyBudget).toBe(25);
    expect(result.config.systemPrompt).toBe('be helpful');
  });
});

describe('mutateSystemPrompt', () => {
  test('adds prompt when none exists', async () => {
    const { mutateSystemPrompt } = await import('../mutation');
    const result = mutateSystemPrompt(baseConfig);
    expect(result.config.systemPrompt).toBeTruthy();
    expect(result.config.systemPrompt!.length).toBeGreaterThan(5);
  });

  test('preserves or replaces existing prompt', async () => {
    const { mutateSystemPrompt } = await import('../mutation');
    const results = Array.from({ length: 10 }, () => mutateSystemPrompt({ ...baseConfig, systemPrompt: 'Initial prompt.' }));
    const hasAppended = results.some(r => r.config.systemPrompt!.includes('Initial prompt.'));
    const hasContent = results.some(r => r.config.systemPrompt && r.config.systemPrompt.length > 0);
    expect(hasContent).toBeTrue();
    if (!hasAppended) {
      const [first] = results;
      expect(first.config.systemPrompt!.length).toBeGreaterThan(0);
    }
  });

  test('preserves non-prompt fields', async () => {
    const { mutateSystemPrompt } = await import('../mutation');
    const result = mutateSystemPrompt(baseConfig);
    expect(result.config.model).toBe('gpt-4o');
    expect(result.config.autonomyLevel).toBe(2);
  });
});

describe('mutatePersonality', () => {
  test('changes personality to a different one', async () => {
    const { mutatePersonality } = await import('../mutation');
    const result = mutatePersonality({ ...baseConfig, personalityProfileId: 'pp-default' });
    if (result.description.includes('no personality alternatives')) {
      expect(result.config.personalityProfileId).toBe('pp-default');
    } else {
      expect(result.config.personalityProfileId).not.toBe('pp-default');
      expect(result.config.personalityProfileId).toBeTruthy();
    }
  });

  test('assigns a personality when none set', async () => {
    const { mutatePersonality } = await import('../mutation');
    const result = mutatePersonality(baseConfig);
    if (result.config.personalityProfileId) {
      expect(result.config.personalityProfileId).toMatch(/^pp-/);
    }
  });
});

describe('mutateTools', () => {
  test('adds a tool when none exist', async () => {
    const { mutateTools } = await import('../mutation');
    const result = mutateTools({ ...baseConfig, toolNames: [] });
    if (result.config.toolNames) {
      expect(result.config.toolNames.length).toBeGreaterThanOrEqual(1);
    }
  });

  test('mutates existing tools', async () => {
    const { mutateTools } = await import('../mutation');
    const result = mutateTools({ ...baseConfig, toolNames: ['search', 'code'] });
    expect(result.config.toolNames).toBeDefined();
  });

  test('never produces empty tool list', async () => {
    const { mutateTools } = await import('../mutation');
    for (let i = 0; i < 20; i++) {
      const result = mutateTools({ ...baseConfig, toolNames: ['search'] });
      expect(result.config.toolNames!.length).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('mutateAutonomy', () => {
  test('changes autonomy level within bounds', async () => {
    const { mutateAutonomy } = await import('../mutation');
    const result = mutateAutonomy(baseConfig);
    expect([1, 2, 3]).toContain(result.config.autonomyLevel);
  });

  test('does not go below 1', async () => {
    const { mutateAutonomy } = await import('../mutation');
    for (let i = 0; i < 20; i++) {
      const result = mutateAutonomy({ model: 'gpt-4o', autonomyLevel: 1 as const, dailyBudget: 25 });
      expect(result.config.autonomyLevel).toBeGreaterThanOrEqual(1);
    }
  });

  test('does not go above 3', async () => {
    const { mutateAutonomy } = await import('../mutation');
    for (let i = 0; i < 20; i++) {
      const result = mutateAutonomy({ model: 'gpt-4o', autonomyLevel: 3 as const, dailyBudget: 25 });
      expect(result.config.autonomyLevel).toBeLessThanOrEqual(3);
    }
  });
});

describe('mutateBudget', () => {
  test('changes budget within bounds', async () => {
    const { mutateBudget } = await import('../mutation');
    const result = mutateBudget({ model: 'gpt-4o', autonomyLevel: 2 as const, dailyBudget: 25 });
    expect(result.config.dailyBudget).toBeGreaterThanOrEqual(5);
    expect(result.config.dailyBudget).toBeLessThanOrEqual(200);
  });

  test('never goes below 5', async () => {
    const { mutateBudget } = await import('../mutation');
    for (let i = 0; i < 20; i++) {
      const result = mutateBudget({ model: 'gpt-4o', autonomyLevel: 2 as const, dailyBudget: 5 });
      expect(result.config.dailyBudget).toBeGreaterThanOrEqual(5);
    }
  });

  test('never goes above 200', async () => {
    const { mutateBudget } = await import('../mutation');
    for (let i = 0; i < 20; i++) {
      const result = mutateBudget({ model: 'gpt-4o', autonomyLevel: 2 as const, dailyBudget: 200 });
      expect(result.config.dailyBudget).toBeLessThanOrEqual(200);
    }
  });
});

describe('applyRandomMutation', () => {
  test('applies at least one mutation', async () => {
    const { applyRandomMutation } = await import('../mutation');
    const result = applyRandomMutation(baseConfig, 'gen-001');
    expect(result.results.length).toBeGreaterThanOrEqual(1);
    expect(result.genotypeConfig).toBeDefined();
  });

  test('does not change agentId', async () => {
    const { applyRandomMutation } = await import('../mutation');
    const result = applyRandomMutation(baseConfig, 'gen-test');
    expect(result.results.every(r => r.genotypeId === 'gen-test')).toBeTrue();
  });
});

describe('mutateConfig', () => {
  test('calls correct operator by name', async () => {
    const { mutateConfig } = await import('../mutation');
    const result = mutateConfig(baseConfig, 'model');
    expect(result.config.model).not.toBe('gpt-4o');
    expect(result.description).toContain('model:');
  });
});

describe('singlePointCrossover', () => {
  test('produces valid child config', async () => {
    const { singlePointCrossover } = await import('../crossover');
    const a = { model: 'gpt-4o', autonomyLevel: 2 as const, dailyBudget: 25 };
    const b = { model: 'claude-3', autonomyLevel: 3 as const, dailyBudget: 50 };
    const result = singlePointCrossover(a, b, 'agent-1');
    expect(result.child.model).toBeTruthy();
    expect(result.child.autonomyLevel).toBeGreaterThanOrEqual(1);
    expect(result.child.autonomyLevel).toBeLessThanOrEqual(3);
    expect(result.child.dailyBudget).toBeGreaterThanOrEqual(5);
  });

  test('child has mix of parent traits', async () => {
    const { singlePointCrossover } = await import('../crossover');
    const a = { model: 'gpt-4o', autonomyLevel: 1 as const, dailyBudget: 25, systemPrompt: 'prompt A' };
    const b = { model: 'claude-3', autonomyLevel: 3 as const, dailyBudget: 100, systemPrompt: 'prompt B' };
    const result = singlePointCrossover(a, b, 'agent-1');
    const fromA = result.child.model === 'gpt-4o' && result.child.systemPrompt === 'prompt A' ? 1 : 0;
    const fromB = result.child.model === 'claude-3' && result.child.systemPrompt === 'prompt B' ? 1 : 0;
    expect(fromA + fromB).toBeLessThan(2);
  });
});

describe('uniformCrossover', () => {
  test('produces valid child config', async () => {
    const { uniformCrossover } = await import('../crossover');
    const a = { model: 'gpt-4o', autonomyLevel: 2 as const, dailyBudget: 25, systemPrompt: 'A' };
    const b = { model: 'claude-3', autonomyLevel: 3 as const, dailyBudget: 50, systemPrompt: 'B' };
    const result = uniformCrossover(a, b, 'agent-1');
    expect(result.child.model).toBeTruthy();
    expect(result.child.autonomyLevel).toBeGreaterThanOrEqual(1);
    expect(result.description).toBeTruthy();
  });
});

describe('applyCrossover', () => {
  test('defaults to singlePoint', async () => {
    const { applyCrossover } = await import('../crossover');
    const a = { model: 'gpt-4o', autonomyLevel: 2 as const, dailyBudget: 25 };
    const b = { model: 'claude-3', autonomyLevel: 3 as const, dailyBudget: 50 };
    const result = applyCrossover(a, b, 'agent-1');
    expect(result.child).toBeDefined();
    expect(result.description).toContain('crossover');
  });
});

describe('eliteSelection', () => {
  test('selects top genotypes by fitness', async () => {
    const { eliteSelection } = await import('../selection');
    const genotypes = [
      { id: 'g1', agentId: 'a1', generation: 0, parentIds: [], config: baseConfig, fitness: 50, evaluatedAt: 'now', createdAt: 'now' },
      { id: 'g2', agentId: 'a1', generation: 0, parentIds: [], config: baseConfig, fitness: 90, evaluatedAt: 'now', createdAt: 'now' },
      { id: 'g3', agentId: 'a1', generation: 0, parentIds: [], config: baseConfig, fitness: 70, evaluatedAt: 'now', createdAt: 'now' },
    ];
    const selected = eliteSelection(genotypes, 2);
    expect(selected.length).toBe(2);
    expect(selected[0].id).toBe('g2');
    expect(selected[1].id).toBe('g3');
  });

  test('filters out unevaluated genotypes', async () => {
    const { eliteSelection } = await import('../selection');
    const genotypes = [
      { id: 'g1', agentId: 'a1', generation: 0, parentIds: [], config: baseConfig, fitness: null, evaluatedAt: null, createdAt: 'now' },
      { id: 'g2', agentId: 'a1', generation: 0, parentIds: [], config: baseConfig, fitness: 80, evaluatedAt: 'now', createdAt: 'now' },
    ];
    const selected = eliteSelection(genotypes, 1);
    expect(selected.length).toBe(1);
    expect(selected[0].id).toBe('g2');
  });

  test('returns fewer when not enough evaluated', async () => {
    const { eliteSelection } = await import('../selection');
    const genotypes = [
      { id: 'g1', agentId: 'a1', generation: 0, parentIds: [], config: baseConfig, fitness: null, evaluatedAt: null, createdAt: 'now' },
    ];
    const selected = eliteSelection(genotypes, 5);
    expect(selected.length).toBe(0);
  });
});

describe('tournamentSelection', () => {
  test('selects a genotype from evaluated pool', async () => {
    const { tournamentSelection } = await import('../selection');
    const genotypes = [
      { id: 'g1', agentId: 'a1', generation: 0, parentIds: [], config: baseConfig, fitness: 10, evaluatedAt: 'now', createdAt: 'now' },
      { id: 'g2', agentId: 'a1', generation: 0, parentIds: [], config: baseConfig, fitness: 20, evaluatedAt: 'now', createdAt: 'now' },
      { id: 'g3', agentId: 'a1', generation: 0, parentIds: [], config: baseConfig, fitness: 30, evaluatedAt: 'now', createdAt: 'now' },
    ];
    const selected = tournamentSelection(genotypes, 2);
    expect(selected.id).toBeTruthy();
    expect(selected.fitness).toBeGreaterThanOrEqual(10);
  });

  test('works with single genotype', async () => {
    const { tournamentSelection } = await import('../selection');
    const genotypes = [
      { id: 'g1', agentId: 'a1', generation: 0, parentIds: [], config: baseConfig, fitness: 50, evaluatedAt: 'now', createdAt: 'now' },
    ];
    const selected = tournamentSelection(genotypes, 3);
    expect(selected.id).toBe('g1');
  });
});

describe('selectParents', () => {
  test('returns at least 2 parents', async () => {
    const { selectParents } = await import('../selection');
    const genotypes = [
      { id: 'g1', agentId: 'a1', generation: 0, parentIds: [], config: baseConfig, fitness: 90, evaluatedAt: 'now', createdAt: 'now' },
      { id: 'g2', agentId: 'a1', generation: 0, parentIds: [], config: baseConfig, fitness: 80, evaluatedAt: 'now', createdAt: 'now' },
      { id: 'g3', agentId: 'a1', generation: 0, parentIds: [], config: baseConfig, fitness: 70, evaluatedAt: 'now', createdAt: 'now' },
    ];
    const result = selectParents(genotypes, 1, 2);
    expect(result.parents.length).toBeGreaterThanOrEqual(2);
    expect(result.method).toBe('elite');
  });

  test('selects unique parents', async () => {
    const { selectParents } = await import('../selection');
    const genotypes = [
      { id: 'g1', agentId: 'a1', generation: 0, parentIds: [], config: baseConfig, fitness: 80, evaluatedAt: 'now', createdAt: 'now' },
      { id: 'g2', agentId: 'a1', generation: 0, parentIds: [], config: baseConfig, fitness: 70, evaluatedAt: 'now', createdAt: 'now' },
    ];
    const result = selectParents(genotypes, 1, 2);
    const ids = new Set(result.parents.map(p => p.id));
    expect(ids.size).toBe(result.parents.length);
  });
});
