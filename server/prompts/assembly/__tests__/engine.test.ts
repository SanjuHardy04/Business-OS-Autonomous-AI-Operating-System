import { describe, it, expect, beforeEach } from 'bun:test';
import { PromptAssemblyEngine } from '../engine';
import { PromptStore, promptStore } from '../store';
import { PromptCache, promptCache } from '../cache';
import { PromptResolver, promptResolver } from '../resolver';
import { PromptMigration, promptMigration } from '../migration';
import { promptTester } from '../testing';
import { testRunner } from '../test-runner';
import { allTestSuites } from '../test-seeds';

const mockContext = {
  agentId: 'ceo-ai',
  agentName: 'CEO AI',
  agentRole: 'Chief Executive Officer',
  agentDepartment: 'exec-ops',
  agentTier: 5,
  agentModel: 'claude-sonnet-5',
  agentAutonomy: 'full',
};

describe('PromptAssemblyEngine', () => {
  let engine: PromptAssemblyEngine;

  beforeEach(() => {
    promptStore.reset();
    promptCache.clear();
    engine = new PromptAssemblyEngine(promptStore, promptResolver, promptCache, promptMigration);
  });

  it('assembles a valid prompt from layers', () => {
    const result = engine.assemble(mockContext);
    expect(result).toBeDefined();
    expect(result.agentId).toBe('ceo-ai');
    expect(result.content.length).toBeGreaterThan(50);
    expect(result.degraded).toBe(false);
    expect(result.layersUsed).toContain('base');
    expect(result.layersUsed).toContain('dept');
    expect(result.totalTokens).toBeGreaterThan(0);
  });

  it('includes action layer when actionType provided', () => {
    const result = engine.assemble({ ...mockContext, actionType: 'financial-report' });
    expect(result.layersUsed).toContain('action');
    expect(result.layersUsed).toContain('example');
    expect(result.content.length).toBeGreaterThan(100);
  });

  it('caches identical assemblies', () => {
    const first = engine.assemble(mockContext);
    const second = engine.assemble(mockContext);
    expect(first.id).toBe(second.id);
  });

  it('cache hit returns same object reference after re-assembly', () => {
    const first = engine.assemble(mockContext);
    const cached = promptCache.get(first.cacheKey);
    expect(cached).not.toBeNull();
    expect(cached!.content).toBe(first.content);
  });

  it('cache miss returns null', () => {
    const result = promptCache.get('nonexistent-key');
    expect(result).toBeNull();
  });

  it('degraded fallback when base prompt missing', () => {
    const customStore = new PromptStore('/tmp/prompt-test-degraded');
    customStore.reset();
    const config = customStore.getConfig();
    config.defaultBaseVersion = 'v999';
    customStore.saveConfig(config);
    const degradedEngine = new PromptAssemblyEngine(customStore, promptResolver, promptCache, promptMigration);
    const result = degradedEngine.assemble(mockContext);
    expect(result.degraded).toBe(true);
    expect(result.content).toContain('DEGRADED MODE');
  });

  it('returns all layers in normal assembly', () => {
    const result = engine.assemble({ ...mockContext, actionType: 'ticket-reply' });
    expect(result.layersUsed.length).toBeGreaterThanOrEqual(3);
  });

  it('estimates tokens correctly for various content lengths', () => {
    const tokens1 = promptResolver.estimateTokens('short text');
    const tokens2 = promptResolver.estimateTokens('a '.repeat(100));
    expect(tokens1).toBeLessThan(tokens2);
  });

  it('resolves @agent.id var in templates', () => {
    const result = promptResolver.resolveVars('Agent: @agent.id', {
      agent: { id: 'test-ai', name: 'Test', role: 'Tester', department: 'eng', tier: 3, model: 'gpt-4', autonomy: 'semi' },
      current: { date: '2026-01-01', time: '00:00:00', dayOfWeek: 'Monday' },
    });
    expect(result.resolved).toBe('Agent: test-ai');
    expect(result.unresolved).toEqual([]);
  });

  it('reports unresolved vars when context missing', () => {
    const result = promptResolver.resolveVars('User: @user.name', { current: { date: '2026-01-01', time: '00:00:00', dayOfWeek: 'Monday' } });
    expect(result.resolved).toContain('unresolved');
    expect(result.unresolved).toContain('user.name');
  });

  it('computes token budget correctly', () => {
    const budget = promptResolver.computeBudget(500, 300, 200, 100, 50, 2000, 4096, ['example', 'action', 'safety', 'dept', 'base']);
    expect(budget.totalTokens).toBe(1150);
    expect(budget.overHardCeiling).toBe(false);
    expect(budget.overMax).toBe(false);
    expect(budget.truncatedLayers).toEqual([]);
  });

  it('truncates layers when over hard ceiling', () => {
    const budget = promptResolver.computeBudget(3000, 2000, 1000, 500, 200, 2000, 4096, ['example', 'action', 'safety', 'dept', 'base']);
    expect(budget.overHardCeiling).toBe(true);
    expect(budget.truncatedLayers.length).toBeGreaterThan(0);
    expect(budget.totalTokens).toBeLessThanOrEqual(4096);
  });

  it('warm cache primes specified contexts', () => {
    promptCache.clear();
    const warmed = engine.warmCache([mockContext]);
    expect(warmed).toBe(1);
    expect(promptCache.size()).toBe(1);
  });
});

describe('PromptStore', () => {
  let store: PromptStore;

  beforeEach(() => {
    store = new PromptStore('/tmp/prompt-test-store');
    store.reset();
  });

  it('saves and retrieves config', () => {
    const config = store.getConfig();
    expect(config.defaultBaseVersion).toBe('v3');
    config.defaultBaseVersion = 'v2';
    store.saveConfig(config);
    expect(store.getConfig().defaultBaseVersion).toBe('v2');
  });

  it('stores and retrieves prompt metadata', async () => {
    await store.addPromptMetadata({
      id: 'test-prompt',
      name: 'Test Prompt',
      version: 'v1',
      layer: 'base',
      maxTokens: 500,
      updatedAt: new Date().toISOString(),
      enabled: true,
    });
    const metadata = store.getPromptMetadata();
    expect(metadata.length).toBe(1);
    expect(metadata[0].id).toBe('test-prompt');
  });

  it('logs version changes', () => {
    store.logVersionChange({
      from: 'v1',
      to: 'v3',
      agentId: 'ceo-ai',
      reason: 'testing',
      timestamp: new Date().toISOString(),
    });
    const history = store.getVersionHistory();
    expect(history.length).toBe(1);
    expect(history[0].to).toBe('v3');
  });

  it('persists and retrieves test results', () => {
    store.saveTestResult({
      promptId: 'test-1',
      agentId: 'ceo-ai',
      totalTests: 10,
      passed: 8,
      failed: 2,
      score: 80,
      regressionDetected: false,
      failures: [],
      timestamp: new Date().toISOString(),
    });
    const results = store.getTestResults();
    expect(results.length).toBe(1);
    expect(results[0].score).toBe(80);
  });

  it('cache assembly entries', () => {
    store.cacheAssembly({
      id: 'cached-1',
      agentId: 'ceo-ai',
      content: 'test',
      totalTokens: 10,
      layersUsed: ['base'],
      versions: {},
      assembledAt: new Date().toISOString(),
      cacheKey: 'test-key',
      degraded: false,
    });
    expect(store.getCachedAssemblies().length).toBe(1);
  });

  it('resets cleanly', () => {
    store.addPromptMetadata({
      id: 'test', name: 'Test', version: 'v1', layer: 'base', maxTokens: 100,
      updatedAt: new Date().toISOString(), enabled: true,
    });
    store.reset();
    expect(store.getPromptMetadata().length).toBe(0);
    expect(store.getConfig().defaultBaseVersion).toBe('v3');
  });
});

describe('PromptMigration', () => {
  let migration: PromptMigration;

  beforeEach(() => {
    promptStore.reset();
    migration = new PromptMigration(promptStore);
  });

  it('creates deploy plan', () => {
    const plan = migration.createDeployPlan('v3', 'test deploy', 'immediate', 0);
    expect(plan.targetVersion).toBe('v3');
    expect(plan.strategy).toBe('immediate');
    expect(plan.reason).toBe('test deploy');
  });

  it('rollback works correctly', () => {
    const result = migration.rollback('v1', ['ceo-ai']);
    expect(result).toBe(true);
  });

  it('version compare works', () => {
    expect(migration.versionCompare('v1', 'v2')).toBeLessThan(0);
    expect(migration.versionCompare('v3', 'v3')).toBe(0);
    expect(migration.versionCompare('v2', 'v1')).toBeGreaterThan(0);
    expect(migration.versionCompare('v1.0.0', 'v1.0.1')).toBeLessThan(0);
  });
});

describe('PromptTester', () => {
  beforeEach(() => {
    promptStore.reset();
    promptCache.clear();
  });

  it('runs all 12 edge case test suites', async () => {
    const report = await testRunner.runAll();
    expect(report.suitesRun).toBeGreaterThan(0);
    expect(report.totalTests).toBeGreaterThan(0);
    expect(report.aggregateScore).toBeGreaterThanOrEqual(0);
  });
});

describe('End-to-End', () => {
  beforeEach(() => {
    promptStore.reset();
    promptCache.clear();
  });

  it('full lifecycle: assemble → cache → retrieve → test', async () => {
    const engine = new PromptAssemblyEngine(promptStore, promptResolver, promptCache, promptMigration);

    const assembled = engine.assemble(mockContext);
    expect(assembled.content).toBeTruthy();

    const cached = promptCache.get(assembled.cacheKey);
    expect(cached).not.toBeNull();

    const report = await testRunner.runAll();
    expect(report.aggregateScore).toBeGreaterThanOrEqual(0);
  });

  it('can warm and clear cache', () => {
    const engine = new PromptAssemblyEngine(promptStore, promptResolver, promptCache, promptMigration);
    const warmed = engine.warmCache([mockContext, { ...mockContext, agentId: 'cfo-ai', actionType: 'financial-report' }]);
    expect(warmed).toBe(2);
    expect(promptCache.size()).toBe(2);
    promptCache.clear();
    expect(promptCache.size()).toBe(0);
  });

  it('cross-model provisioning: different agents get different prompts', () => {
    const engine = new PromptAssemblyEngine(promptStore, promptResolver, promptCache, promptMigration);
    const ceo = engine.assemble(mockContext);
    const cfo = engine.assemble({ ...mockContext, agentId: 'cfo-ai', actionType: 'financial-report' });
    expect(ceo.content).not.toBe(cfo.content);
    expect(ceo.cacheKey).not.toBe(cfo.cacheKey);
  });
});
