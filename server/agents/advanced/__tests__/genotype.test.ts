import { describe, test, expect } from 'bun:test';

describe('GenotypeConfigSchema', () => {
  test('validates a complete genotype config', async () => {
    const { GenotypeConfigSchema } = await import('../evolution-types');
    const gc = GenotypeConfigSchema.parse({
      model: 'gpt-4o',
      systemPrompt: 'You are helpful.',
      personalityProfileId: 'pp-1',
      toolNames: ['search', 'code'],
      autonomyLevel: 2,
      dailyBudget: 50,
    });
    expect(gc.model).toBe('gpt-4o');
    expect(gc.autonomyLevel).toBe(2);
    expect(gc.dailyBudget).toBe(50);
    expect(gc.toolNames).toEqual(['search', 'code']);
  });

  test('applies default dailyBudget', async () => {
    const { GenotypeConfigSchema } = await import('../evolution-types');
    const gc = GenotypeConfigSchema.parse({ model: 'gpt-4o', autonomyLevel: 1 as const, dailyBudget: 25 });
    expect(gc.dailyBudget).toBe(25);
  });

  test('allows optional fields to be omitted', async () => {
    const { GenotypeConfigSchema } = await import('../evolution-types');
    const gc = GenotypeConfigSchema.parse({ model: 'gpt-4o', autonomyLevel: 3 as const, dailyBudget: 25 });
    expect(gc.systemPrompt).toBeUndefined();
    expect(gc.personalityProfileId).toBeUndefined();
    expect(gc.toolNames).toBeUndefined();
  });

  test('rejects invalid autonomy level', async () => {
    const { GenotypeConfigSchema } = await import('../evolution-types');
    expect(() => GenotypeConfigSchema.parse({ model: 'gpt-4o', autonomyLevel: 0, dailyBudget: 25 })).toThrow();
    expect(() => GenotypeConfigSchema.parse({ model: 'gpt-4o', autonomyLevel: 4, dailyBudget: 25 })).toThrow();
  });

  test('rejects empty model', async () => {
    const { GenotypeConfigSchema } = await import('../evolution-types');
    expect(() => GenotypeConfigSchema.parse({ model: '', autonomyLevel: 1, dailyBudget: 25 })).toThrow();
  });
});

describe('GenotypeSchema', () => {
  test('validates a complete genotype', async () => {
    const { GenotypeSchema } = await import('../evolution-types');
    const g = GenotypeSchema.parse({
      id: 'gen-001',
      agentId: 'agent-1',
      generation: 0,
      parentIds: [],
      config: { model: 'gpt-4o', autonomyLevel: 2, dailyBudget: 25 },
      fitness: null,
      evaluatedAt: null,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    expect(g.id).toBe('gen-001');
    expect(g.fitness).toBeNull();
    expect(g.config.model).toBe('gpt-4o');
  });

  test('defaults parentIds to empty array', async () => {
    const { GenotypeSchema } = await import('../evolution-types');
    const g = GenotypeSchema.parse({
      id: 'gen-001',
      agentId: 'agent-1',
      generation: 1,
      config: { model: 'claude-3', autonomyLevel: 1, dailyBudget: 25 },
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    expect(g.parentIds).toEqual([]);
  });

  test('accepts evaluated genotype', async () => {
    const { GenotypeSchema } = await import('../evolution-types');
    const g = GenotypeSchema.parse({
      id: 'gen-002',
      agentId: 'agent-1',
      generation: 3,
      config: { model: 'gpt-4o', autonomyLevel: 2, dailyBudget: 25 },
      fitness: 85,
      evaluatedAt: '2026-06-01T00:00:00.000Z',
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    expect(g.fitness).toBe(85);
  });
});

describe('EvolutionConfigSchema', () => {
  test('validates default config', async () => {
    const { EvolutionConfigSchema } = await import('../evolution-types');
    const c = EvolutionConfigSchema.parse({});
    expect(c.populationSize).toBe(6);
    expect(c.mutationRate).toBe(0.3);
    expect(c.crossoverRate).toBe(0.2);
    expect(c.tournamentSize).toBe(3);
    expect(c.eliteCount).toBe(1);
    expect(c.maxGenerations).toBe(20);
    expect(c.stagnationLimit).toBe(3);
    expect(c.convergenceThreshold).toBe(95);
  });

  test('rejects populationSize below 2', async () => {
    const { EvolutionConfigSchema } = await import('../evolution-types');
    expect(() => EvolutionConfigSchema.parse({ populationSize: 1 })).toThrow();
  });

  test('rejects mutationRate above 1', async () => {
    const { EvolutionConfigSchema } = await import('../evolution-types');
    expect(() => EvolutionConfigSchema.parse({ mutationRate: 1.5 })).toThrow();
  });
});

describe('genotypeConfigFromAgentConfig', () => {
  test('converts AgentConfig to GenotypeConfig', async () => {
    const { genotypeConfigFromAgentConfig } = await import('../genotype');
    const gc = genotypeConfigFromAgentConfig({
      id: 'agent-1',
      name: 'Test',
      role: 'helper',
      model: 'gpt-4o',
      autonomyLevel: 2,
      tier: 'worker',
      departmentId: 'engineering',
      dailyBudget: 50,
      icon: '🤖',
      accentColor: 'teal',
      useSystemKey: true,
      systemPrompt: 'Be helpful.',
      personalityProfileId: 'pp-1',
      toolNames: ['search', 'code'],
    });
    expect(gc.model).toBe('gpt-4o');
    expect(gc.autonomyLevel).toBe(2);
    expect(gc.dailyBudget).toBe(50);
    expect(gc.systemPrompt).toBe('Be helpful.');
    expect(gc.personalityProfileId).toBe('pp-1');
    expect(gc.toolNames).toEqual(['search', 'code']);
  });

  test('handles minimal AgentConfig', async () => {
    const { genotypeConfigFromAgentConfig } = await import('../genotype');
    const gc = genotypeConfigFromAgentConfig({
      id: 'agent-1',
      name: 'Minimal',
      role: 'helper',
      model: 'claude-3',
      autonomyLevel: 1,
      tier: 'worker',
      dailyBudget: 10,
      icon: '🤖',
      accentColor: 'teal',
      useSystemKey: true,
    });
    expect(gc.model).toBe('claude-3');
    expect(gc.systemPrompt).toBeUndefined();
  });
});

describe('createGenotype', () => {
  test('creates genotype with auto-generated id', async () => {
    const { createGenotype } = await import('../genotype');
    const g = createGenotype('agent-1', { model: 'gpt-4o', autonomyLevel: 2, dailyBudget: 25 });
    expect(g.agentId).toBe('agent-1');
    expect(g.generation).toBe(0);
    expect(g.parentIds).toEqual([]);
    expect(g.fitness).toBeNull();
    expect(g.id).toMatch(/^gen-/);
  });

  test('accepts overrides', async () => {
    const { createGenotype } = await import('../genotype');
    const g = createGenotype('agent-1', { model: 'gpt-4o', autonomyLevel: 2, dailyBudget: 30 }, { generation: 5, parentIds: ['gen-abc'], id: 'gen-custom' });
    expect(g.id).toBe('gen-custom');
    expect(g.generation).toBe(5);
    expect(g.parentIds).toEqual(['gen-abc']);
  });
});

describe('cloneGenotype', () => {
  test('clones with incremented generation', async () => {
    const { createGenotype, cloneGenotype } = await import('../genotype');
    const parent = createGenotype('agent-1', { model: 'gpt-4o', autonomyLevel: 2, dailyBudget: 25 }, { id: 'parent-id', generation: 2 });
    const child = cloneGenotype(parent);
    expect(child.generation).toBe(3);
    expect(child.parentIds).toEqual(['parent-id']);
    expect(child.id).toMatch(/^gen-/);
    expect(child.config.model).toBe('gpt-4o');
  });

  test('supports custom overrides', async () => {
    const { createGenotype, cloneGenotype } = await import('../genotype');
    const parent = createGenotype('agent-1', { model: 'gpt-4o', autonomyLevel: 2, dailyBudget: 25 });
    const child = cloneGenotype(parent, { generation: 10, parentIds: ['p1', 'p2'] });
    expect(child.generation).toBe(10);
    expect(child.parentIds).toEqual(['p1', 'p2']);
  });
});

describe('genotypeConfigDiff', () => {
  test('detects all differences', async () => {
    const { genotypeConfigDiff } = await import('../genotype');
    const a = { model: 'gpt-4o' as const, autonomyLevel: 2 as const, dailyBudget: 25 };
    const b = { model: 'claude-3' as const, autonomyLevel: 3 as const, dailyBudget: 50 };
    const diffs = genotypeConfigDiff(a, b);
    expect(diffs.length).toBe(3);
    expect(diffs[0]).toContain('model');
    expect(diffs[1]).toContain('autonomy');
    expect(diffs[2]).toContain('budget');
  });

  test('returns empty for identical configs', async () => {
    const { genotypeConfigDiff } = await import('../genotype');
    const a = { model: 'gpt-4o' as const, autonomyLevel: 2 as const, dailyBudget: 25 };
    const b = { model: 'gpt-4o' as const, autonomyLevel: 2 as const, dailyBudget: 25 };
    expect(genotypeConfigDiff(a, b)).toEqual([]);
  });
});

describe('serialize/deserialize', () => {
  test('round-trips genotype', async () => {
    const { createGenotype, serializeGenotype, deserializeGenotype } = await import('../genotype');
    const original = createGenotype('agent-1', { model: 'gpt-4o', autonomyLevel: 2, dailyBudget: 25 }, { generation: 1 });
    const json = serializeGenotype(original);
    const restored = deserializeGenotype(json);
    expect(restored.id).toBe(original.id);
    expect(restored.config.model).toBe('gpt-4o');
    expect(restored.generation).toBe(1);
  });

  test('throws on invalid JSON', async () => {
    const { deserializeGenotype } = await import('../genotype');
    expect(() => deserializeGenotype('not-json')).toThrow();
  });

  test('throws on missing required fields', async () => {
    const { deserializeGenotype } = await import('../genotype');
    expect(() => deserializeGenotype('{}')).toThrow();
  });
});

describe('isValidGenotypeConfig', () => {
  test('returns true for valid config', async () => {
    const { isValidGenotypeConfig } = await import('../genotype');
    expect(isValidGenotypeConfig({ model: 'gpt-4o', autonomyLevel: 2, dailyBudget: 25 })).toBeTrue();
  });

  test('returns false for invalid config', async () => {
    const { isValidGenotypeConfig } = await import('../genotype');
    expect(isValidGenotypeConfig({ model: '', autonomyLevel: 5, dailyBudget: 25 })).toBeFalse();
    expect(isValidGenotypeConfig(null)).toBeFalse();
    expect(isValidGenotypeConfig('string')).toBeFalse();
  });
});
