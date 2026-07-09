import { Hono } from 'hono';
import { z } from 'zod';
import { createHandler, safeInt } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';
import { promptEngine } from '../prompts/assembly/engine';
import { promptStore } from '../prompts/assembly/store';
import { promptCache } from '../prompts/assembly/cache';
import { promptResolver } from '../prompts/assembly/resolver';
import { promptMigration } from '../prompts/assembly/migration';
import { promptTester } from '../prompts/assembly/testing';
import { testRunner } from '../prompts/assembly/test-runner';
import { allTestSuites } from '../prompts/assembly/test-seeds';
import { founderOnly } from '../middleware/fortress';
import type { AssembledPrompt } from '../prompts/assembly/types';

const AssembleBodySchema = z.object({
  agentId: z.string().min(1).max(200),
  actionType: z.string().max(200).optional(),
  agentName: z.string().max(200).optional(),
  agentRole: z.string().max(200).optional(),
  agentDepartment: z.string().max(200).optional(),
  agentTier: z.number().int().min(0).max(10).optional(),
  agentModel: z.string().max(100).optional(),
  agentAutonomy: z.enum(['full', 'semi', 'supervised']).optional(),
});

const app = new Hono();

app.get('/health', createHandler((c) => {
  const health = promptEngine.health();
  const storeHealth = promptStore.health();
  return c.json({
    ok: true,
    engine: health.status,
    cacheSize: health.cacheSize,
    promptFiles: storeHealth.promptFileCount,
    cachedAssemblies: storeHealth.cachedAssemblies,
    versionHistory: storeHealth.versionHistoryCount,
    testResults: storeHealth.testResultCount,
  });
}));

app.post('/assemble', createHandler(async (c) => {
  const raw = await c.req.json().catch(() => null);
  if (!raw) throw ApiError.badRequest('Invalid JSON body');

  const parsed = AssembleBodySchema.safeParse(raw);
  if (!parsed.success) {
    const errors = parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`);
    throw ApiError.badRequest(`Validation failed: ${errors.join('; ')}`);
  }

  const { agentId, actionType, agentName, agentRole, agentDepartment, agentTier, agentModel, agentAutonomy } = parsed.data;

  const assembled = promptEngine.assemble({
    agentId,
    agentName: agentName || agentId.replace(/-/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()),
    agentRole: agentRole || agentId,
    agentDepartment: agentDepartment || 'engineering',
    agentTier: agentTier || 3,
    agentModel: agentModel || 'gpt-4',
    agentAutonomy: agentAutonomy || 'semi',
    actionType,
  });

  return c.json(assembled);
}));

app.get('/resolve/:agentId', createHandler((c) => {
  const agentId = c.req.param('agentId');
  const context = promptResolver.buildDefaultContext();
  context.agent = {
    id: agentId,
    name: agentId.replace(/-/g, ' ').replace(/\b\w/g, (s: string) => s.toUpperCase()),
    role: agentId,
    department: 'engineering',
    tier: 3,
    model: 'gpt-4',
    autonomy: 'semi',
  };
  return c.json({ context });
}));

app.get('/config', createHandler((c) => {
  return c.json(promptStore.getConfig());
}));

app.put('/config', founderOnly, createHandler(async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) throw ApiError.badRequest('Invalid JSON body');
  const current = promptStore.getConfig();
  const updated = { ...current, ...body };
  promptStore.saveConfig(updated);
  return c.json(updated);
}));

app.get('/store', createHandler((c) => {
  return c.json({
    metadata: promptStore.getPromptMetadata(),
    config: promptStore.getConfig(),
    versionHistory: promptStore.getVersionHistory(),
    health: promptStore.health(),
  });
}));

app.get('/cache', createHandler((c) => {
  const entries = promptCache.entries();
  return c.json({ entries, size: entries.length, keys: promptCache.keys() });
}));

app.post('/cache/clear', founderOnly, createHandler((c) => {
  promptCache.clear();
  promptStore.clearCache();
  return c.json({ ok: true, message: 'Cache cleared' });
}));

app.get('/versions', createHandler((c) => {
  const history = promptStore.getVersionHistory();
  return c.json({ history, total: history.length });
}));

app.post('/deploy', founderOnly, createHandler(async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) throw ApiError.badRequest('Invalid JSON body');

  const { targetVersion, reason, strategy, canaryPercent } = body;
  if (!targetVersion || !reason) {
    throw ApiError.badRequest('targetVersion and reason are required');
  }

  const plan = promptMigration.createDeployPlan(
    targetVersion,
    reason,
    strategy || 'immediate',
    canaryPercent || 0,
  );

  const result = promptMigration.executeDeploy(plan);
  return c.json(result, result.success ? 200 : 500);
}));

app.post('/rollback', founderOnly, createHandler(async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) throw ApiError.badRequest('Invalid JSON body');

  const { version, promptIds } = body;
  if (!version) throw ApiError.badRequest('version is required');

  const ids = promptIds || promptStore.getPromptMetadata().map(m => m.id);
  const success = promptMigration.rollback(version, ids);
  return c.json({ ok: success, rolledBackTo: version, promptCount: ids.length });
}));

app.post('/test/run', createHandler(async (c) => {
  const report = await testRunner.runAll();
  return c.json(report);
}));

app.get('/test/results', createHandler((c) => {
  const limit = safeInt(c.req.query('limit'), 50, 1);
  const results = promptStore.getTestResults();
  const sliced = results.slice(-limit);
  return c.json({ results: sliced, total: results.length });
}));

app.get('/test/suites', createHandler((c) => {
  const suites = allTestSuites.map(s => ({
    id: s.id,
    name: s.name,
    description: s.description,
    testCount: s.testCases.length,
    tags: s.tags,
  }));
  return c.json({ suites, total: suites.length });
}));

app.post('/test/run/edge-cases', createHandler(async (c) => {
  const report = testRunner.runEdgeCases();
  return c.json(report);
}));

app.post('/test/run/regression-gate', createHandler(async (c) => {
  const report = testRunner.runRegressionGate();
  return c.json(report);
}));

app.post('/cache/warm', createHandler((c) => {
  const warmed = testRunner.warmCache();
  return c.json({ ok: true, warmed, message: `Warmed ${warmed} prompts in cache` });
}));

app.post('/store/reset', founderOnly, createHandler((c) => {
  testRunner.resetAndClear();
  return c.json({ ok: true, message: 'Store reset, cache cleared' });
}));

app.get('/summary', createHandler((c) => {
  const health = promptEngine.health();
  const storeHealth = promptStore.health();
  const testResults = promptStore.getTestResults();
  const lastTest = testResults[testResults.length - 1] || null;
  const config = promptStore.getConfig();

  return c.json({
    engine: health.status,
    cacheSize: health.cacheSize,
    promptFiles: storeHealth.promptFileCount,
    cachedAssemblies: storeHealth.cachedAssemblies,
    versionHistory: storeHealth.versionHistoryCount,
    testResults: storeHealth.testResultCount,
    lastTestScore: lastTest?.score ?? null,
    lastTestTime: lastTest?.timestamp ?? null,
    regressionDetected: lastTest?.regressionDetected ?? false,
    config: {
      defaultBase: config.defaultBaseVersion,
      defaultSafety: config.defaultSafetyVersion,
      enabled: config.enabled,
      maxTokens: config.maxAssemblyTokens,
      hardCeiling: config.hardTokenCeiling,
    },
  });
}));

export default app;
