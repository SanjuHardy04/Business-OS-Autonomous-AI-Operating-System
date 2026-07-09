import { Hono } from 'hono';
import { z } from 'zod';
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

app.get('/health', (c) => {
  try {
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
  } catch (err: any) {
    return c.json({ ok: false, error: err?.message || 'Health check failed' }, 500);
  }
});

app.post('/assemble', async (c) => {
  try {
    const raw = await c.req.json().catch(() => null);
    if (!raw) return c.json({ error: 'Invalid JSON body' }, 400);

    const parsed = AssembleBodySchema.safeParse(raw);
    if (!parsed.success) {
      const errors = parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`);
      return c.json({ error: `Validation failed: ${errors.join('; ')}` }, 400);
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
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to assemble prompt' }, 500);
  }
});

app.get('/resolve/:agentId', (c) => {
  try {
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
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to get resolve context' }, 500);
  }
});

app.get('/config', (c) => {
  try {
    return c.json(promptStore.getConfig());
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to get config' }, 500);
  }
});

app.put('/config', founderOnly, async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const current = promptStore.getConfig();
    const updated = { ...current, ...body };
    promptStore.saveConfig(updated);
    return c.json(updated);
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to update config' }, 500);
  }
});

app.get('/store', (c) => {
  try {
    return c.json({
      metadata: promptStore.getPromptMetadata(),
      config: promptStore.getConfig(),
      versionHistory: promptStore.getVersionHistory(),
      health: promptStore.health(),
    });
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to get store' }, 500);
  }
});

app.get('/cache', (c) => {
  try {
    const entries = promptCache.entries();
    return c.json({ entries, size: entries.length, keys: promptCache.keys() });
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to get cache' }, 500);
  }
});

app.post('/cache/clear', founderOnly, (c) => {
  try {
    promptCache.clear();
    promptStore.clearCache();
    return c.json({ ok: true, message: 'Cache cleared' });
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to clear cache' }, 500);
  }
});

app.get('/versions', (c) => {
  try {
    const history = promptStore.getVersionHistory();
    return c.json({ history, total: history.length });
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to get version history' }, 500);
  }
});

app.post('/deploy', founderOnly, async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);

    const { targetVersion, reason, strategy, canaryPercent } = body;
    if (!targetVersion || !reason) {
      return c.json({ error: 'targetVersion and reason are required' }, 400);
    }

    const plan = promptMigration.createDeployPlan(
      targetVersion,
      reason,
      strategy || 'immediate',
      canaryPercent || 0,
    );

    const result = promptMigration.executeDeploy(plan);
    return c.json(result, result.success ? 200 : 500);
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to deploy' }, 500);
  }
});

app.post('/rollback', founderOnly, async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);

    const { version, promptIds } = body;
    if (!version) return c.json({ error: 'version is required' }, 400);

    const ids = promptIds || promptStore.getPromptMetadata().map(m => m.id);
    const success = promptMigration.rollback(version, ids);
    return c.json({ ok: success, rolledBackTo: version, promptCount: ids.length });
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to rollback' }, 500);
  }
});

app.post('/test/run', async (c) => {
  try {
    const report = await testRunner.runAll();
    return c.json(report);
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to run tests' }, 500);
  }
});

app.get('/test/results', (c) => {
  try {
    const limit = c.req.query('limit') ? parseInt(c.req.query('limit')!) : undefined;
    const results = promptStore.getTestResults();
    const sliced = limit ? results.slice(-limit) : results;
    return c.json({ results: sliced, total: results.length });
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to get test results' }, 500);
  }
});

app.get('/test/suites', (c) => {
  try {
    const suites = allTestSuites.map(s => ({
      id: s.id,
      name: s.name,
      description: s.description,
      testCount: s.testCases.length,
      tags: s.tags,
    }));
    return c.json({ suites, total: suites.length });
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to get suites' }, 500);
  }
});

app.post('/test/run/edge-cases', async (c) => {
  try {
    const report = testRunner.runEdgeCases();
    return c.json(report);
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to run edge cases' }, 500);
  }
});

app.post('/test/run/regression-gate', async (c) => {
  try {
    const report = testRunner.runRegressionGate();
    return c.json(report);
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to run regression gate' }, 500);
  }
});

app.post('/cache/warm', (c) => {
  try {
    const warmed = testRunner.warmCache();
    return c.json({ ok: true, warmed, message: `Warmed ${warmed} prompts in cache` });
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to warm cache' }, 500);
  }
});

app.post('/store/reset', founderOnly, (c) => {
  try {
    testRunner.resetAndClear();
    return c.json({ ok: true, message: 'Store reset, cache cleared' });
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to reset store' }, 500);
  }
});

app.get('/summary', (c) => {
  try {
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
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to get summary' }, 500);
  }
});

export default app;
