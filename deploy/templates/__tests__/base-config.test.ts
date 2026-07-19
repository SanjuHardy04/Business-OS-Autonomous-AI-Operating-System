import { describe, expect, test } from 'bun:test';
import { AgentConfigSchema } from '@/server/agents/agent-config-types';
import { createAgentConfig, createDeploymentTemplate, ARCHETYPE_DEFAULTS } from '../shared/base-config';

describe('ARCHETYPE_DEFAULTS', () => {
  test('exports exactly 4 archetypes', () => {
    expect(Object.keys(ARCHETYPE_DEFAULTS).sort()).toEqual(['analyst', 'coder', 'support', 'writer']);
  });

  test('each archetype has required fields', () => {
    for (const [key, def] of Object.entries(ARCHETYPE_DEFAULTS)) {
      expect(def).toHaveProperty('department');
      expect(def).toHaveProperty('budget');
      expect(def).toHaveProperty('personalityId');
      expect(def).toHaveProperty('model');
      expect(def).toHaveProperty('rateLimit');
      expect(def).toHaveProperty('tools');
      expect(def).toHaveProperty('autonomyLevel');
    }
  });
});

describe('createAgentConfig', () => {
  test.each([
    { archetype: 'analyst', expectedDept: 'sec-risk', expectedBudget: 15, expectedPersonality: 'the-analyst' },
    { archetype: 'writer', expectedDept: 'marketing', expectedBudget: 20, expectedPersonality: 'the-creator' },
    { archetype: 'coder', expectedDept: 'engineering', expectedBudget: 30, expectedPersonality: 'the-analyst' },
    { archetype: 'support', expectedDept: 'sales', expectedBudget: 10, expectedPersonality: 'the-helper' },
  ])('createAgentConfig($archetype) sets correct defaults', ({ archetype, expectedDept, expectedBudget, expectedPersonality }) => {
    const config = createAgentConfig(archetype as keyof typeof ARCHETYPE_DEFAULTS);
    expect(config.departmentId).toBe(expectedDept);
    expect(config.dailyBudget).toBe(expectedBudget);
    expect(config.personalityProfileId).toBe(expectedPersonality);
    expect(config.id).toContain(archetype);
    expect(config.tier).toBe('worker');
    expect(config.autonomyLevel).toBe(2);
  });

  test('createAgentConfig with custom overrides', () => {
    const config = createAgentConfig('analyst', { name: 'Custom Analyst', dailyBudget: 50 });
    expect(config.name).toBe('Custom Analyst');
    expect(config.dailyBudget).toBe(50);
  });

  test('createAgentConfig generates valid IDs', () => {
    const config = createAgentConfig('analyst');
    expect(config.id).toMatch(/^[a-z0-9-]+$/);
  });

  test('all archetypes produce Zod-valid AgentConfig', () => {
    for (const archetype of Object.keys(ARCHETYPE_DEFAULTS) as Array<keyof typeof ARCHETYPE_DEFAULTS>) {
      const config = createAgentConfig(archetype);
      const result = AgentConfigSchema.safeParse(config);
      expect(result.success).toBe(true);
    }
  });

  test('all archetypes have toolNames', () => {
    for (const archetype of Object.keys(ARCHETYPE_DEFAULTS) as Array<keyof typeof ARCHETYPE_DEFAULTS>) {
      const config = createAgentConfig(archetype);
      expect(config.toolNames).toBeDefined();
      expect(config.toolNames!.length).toBeGreaterThan(0);
    }
  });

  test('id includes archetype prefix and random suffix', () => {
    const config1 = createAgentConfig('analyst');
    const config2 = createAgentConfig('analyst');
    expect(config1.id).toMatch(/^analyst-/);
    expect(config2.id).toMatch(/^analyst-/);
    expect(config1.id).not.toBe(config2.id);
  });

  test('model varies by archetype', () => {
    const support = createAgentConfig('support');
    const coder = createAgentConfig('coder');
    expect(support.model).not.toBe(coder.model);
  });
});

describe('createDeploymentTemplate', () => {
  test('returns complete template structure', () => {
    const template = createDeploymentTemplate('analyst');
    expect(template).toHaveProperty('archetype', 'analyst');
    expect(template).toHaveProperty('manifest');
    expect(template).toHaveProperty('compose');
    expect(template).toHaveProperty('endpoints');
    expect(template).toHaveProperty('guardrails');
    expect(template).toHaveProperty('observability');
  });

  test('manifest is a valid AgentConfig', () => {
    const template = createDeploymentTemplate('coder');
    const result = AgentConfigSchema.safeParse(template.manifest);
    expect(result.success).toBe(true);
  });

  test('compose includes archetype service definition', () => {
    const template = createDeploymentTemplate('writer');
    expect(template.compose).toContain('writer-agent');
    expect(template.compose).toContain('WRITER_');
  });

  test('endpoints includes archetype-specific routes', () => {
    const template = createDeploymentTemplate('support');
    expect(template.endpoints).toBeTruthy();
  });

  test('guardrails includes rate limit', () => {
    const template = createDeploymentTemplate('analyst');
    expect(template.guardrails.rateLimit).toBeGreaterThan(0);
    expect(template.guardrails.maxTokensPerRequest).toBeGreaterThan(0);
  });

  test('observability includes tracing config', () => {
    const template = createDeploymentTemplate('analyst');
    expect(template.observability).toHaveProperty('otlpEndpoint');
    expect(template.observability).toHaveProperty('serviceName');
    expect(template.observability).toHaveProperty('sampleRate');
    expect(template.observability.tracing).toBe(true);
  });

  test('all 4 archetypes produce unique IDs', () => {
    const ids = Object.keys(ARCHETYPE_DEFAULTS).map(a =>
      createDeploymentTemplate(a as keyof typeof ARCHETYPE_DEFAULTS).manifest.id
    );
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('rate limits', () => {
  test('support has highest rate limit', () => {
    const support = ARCHETYPE_DEFAULTS.support;
    const analyst = ARCHETYPE_DEFAULTS.analyst;
    expect(support.rateLimit).toBeGreaterThan(analyst.rateLimit);
  });

  test('coder has highest budget', () => {
    const coder = ARCHETYPE_DEFAULTS.coder;
    const writer = ARCHETYPE_DEFAULTS.writer;
    expect(coder.budget).toBeGreaterThanOrEqual(writer.budget);
  });
});

describe('error handling', () => {
  test('createAgentConfig throws for invalid archetype', () => {
    expect(() => createAgentConfig('invalid' as any)).toThrow();
  });
});
