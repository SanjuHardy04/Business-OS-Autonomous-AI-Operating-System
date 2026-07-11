import { Hono } from 'hono';
import { createHandler } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';
import { costManager } from '../ai/cost-manager';
import { getCircuitBreakerStats, resetCircuitBreaker, setCircuitBreakerConfig } from '../ai/circuit-breaker';
import { setTokenBudgetConfig, getTokenBudget, TASK_BUDGETS, TIERS } from '../ai/token-budgets';
import type { TaskType } from '../ai/token-budgets';
import { getAllRoutes, setRoute, resetRoutes, applyModelOverride, getRoute, registerModelProvider } from '../ai/model-router';
import { responseCache, TTL_BY_TASK } from '../ai/response-cache';
import { logger } from '../observability/logger';
import { getBudgetConfig, setBudgetConfig, resetBudget, getBudgetStatus, checkBudget, DEFAULT_BUDGET_CONFIG } from '../ai/budget-enforcer';
import { registerProvider, unregisterProvider, getRegisteredProviders } from '../ai/router';
import { createGenericProvider, setCustomPricing } from '../ai/generic-provider';
import { addCustomProvider, removeCustomProvider, readCustomProviders } from '../config';
import { setProviderKey, deleteProviderKey } from '../keystore';
import { getAllAgentModelOverrides, setAgentModelOverride } from '../ai/agent-models';

const app = new Hono();

app.get('/savings', (c) => {
  const stats = costManager.getStats();
  return c.json(stats);
});

app.get('/savings/hourly', (c) => {
  const hourly = costManager.getHourlyStats();
  return c.json(hourly);
});

app.get('/savings/summary', (c) => {
  const stats = costManager.getStats();
  const savingsRate = stats.costWithoutOptimization > 0
    ? Math.round((stats.costSaved / stats.costWithoutOptimization) * 100)
    : 0;

  return c.json({
    totalSaved: Math.round(stats.costSaved * 100) / 100,
    totalCost: Math.round(stats.totalCost * 100) / 100,
    savingsPercent: savingsRate,
    tokensSaved: stats.tokensSaved,
    totalRequests: stats.totalRequests,
    avgTokensPerRequest: stats.totalRequests > 0
      ? Math.round(stats.totalOutputTokens / stats.totalRequests)
      : 0,
    avgTokensWithoutOptimization: stats.totalRequests > 0
      ? Math.round(stats.tokensWithoutOptimization / stats.totalRequests)
      : 4096,
    truncationsResolved: stats.truncationsResolved,
    truncationRate: stats.totalRequests > 0
      ? Math.round((stats.truncationEvents / stats.totalRequests) * 100)
      : 0,
    byTaskType: stats.byTaskType,
  });
});

app.get('/budgets', (c) => {
  const budgets: Record<string, { budget: number; description: string }> = {};
  for (const tier of TIERS) {
    budgets[tier] = {
      budget: getTokenBudget(tier),
      description: TASK_BUDGETS[tier] === getTokenBudget(tier) ? 'default' : 'overridden',
    };
  }
  return c.json(budgets);
});

app.post('/budgets', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const overrides = body.overrides as Partial<Record<TaskType, number>> | undefined;
  const hardCeiling = body.hardCeiling as number | undefined;

  if (hardCeiling && (typeof hardCeiling !== 'number' || hardCeiling < 1 || hardCeiling > 65536)) {
    return c.json({ error: 'hardCeiling must be between 1 and 65536' }, 400);
  }

  if (overrides) {
    for (const [key, val] of Object.entries(overrides)) {
      if (!TIERS.includes(key as TaskType)) {
        return c.json({ error: `Unknown task type: ${key}` }, 400);
      }
      if (typeof val !== 'number' || val < 1 || val > 65536) {
        return c.json({ error: `Invalid budget for ${key}: must be number 1-65536` }, 400);
      }
    }
  }

  setTokenBudgetConfig({ overrides, hardCeiling });
  return c.json({ status: 'updated', overrides, hardCeiling });
});

app.post('/reset', (c) => {
  costManager.reset();
  return c.json({ status: 'reset' });
});

app.get('/circuit-breaker', (c) => {
  return c.json(getCircuitBreakerStats());
});

app.post('/circuit-breaker/reset', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  resetCircuitBreaker(body.agentId as string | undefined);
  return c.json({ status: 'reset' });
});

app.post('/circuit-breaker/config', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const maxRequestsPerMinute = body.maxRequestsPerMinute as number | undefined;
  const blockDurationMs = body.blockDurationMs as number | undefined;

  if (maxRequestsPerMinute && (typeof maxRequestsPerMinute !== 'number' || maxRequestsPerMinute < 1)) {
    return c.json({ error: 'maxRequestsPerMinute must be a positive number' }, 400);
  }
  if (blockDurationMs && (typeof blockDurationMs !== 'number' || blockDurationMs < 1000)) {
    return c.json({ error: 'blockDurationMs must be at least 1000' }, 400);
  }

  setCircuitBreakerConfig({ maxRequestsPerMinute, blockDurationMs });
  return c.json({ status: 'updated', maxRequestsPerMinute, blockDurationMs });
});

app.get('/routes', (c) => {
  return c.json(getAllRoutes());
});

app.post('/routes', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const model = body.model as string | undefined;
  const taskType = body.taskType as string | undefined;
  const models = body.models as string[] | undefined;

  // Set a specific tier with an ordered model list
  if (taskType && models) {
    if (!(TIERS as string[]).includes(taskType)) {
      return c.json({ error: `Unknown task type: ${taskType}. Must be one of: ${TIERS.join(', ')}` }, 400);
    }
    if (!Array.isArray(models) || models.length === 0 || !models.every(m => typeof m === 'string')) {
      return c.json({ error: 'models must be a non-empty array of strings' }, 400);
    }
    setRoute(taskType as import('../ai/token-budgets').TaskType, models);
    return c.json({ status: 'updated', taskType, models });
  }

  // Set all tiers to the same model list
  if (models && Array.isArray(models) && models.length > 0) {
    const targetTiers = TIERS as import('../ai/token-budgets').TaskType[];
    for (const tier of targetTiers) {
      setRoute(tier, models);
    }
    return c.json({ status: 'updated', models, appliedToAll: true });
  }

  // Set a single model as primary for all (or specific) tiers
  if (model && typeof model === 'string' && model.length >= 2) {
    const targetTiers = taskType
      ? [taskType as import('../ai/token-budgets').TaskType]
      : undefined;
    const result = applyModelOverride(model, targetTiers);
    return c.json({ status: 'updated', ...result });
  }

  return c.json({ error: 'Provide model, models[], or taskType+models[]' }, 400);
});

app.post('/routes/reset', (c) => {
  resetRoutes();
  return c.json({ status: 'reset' });
});

app.get('/cache', (c) => {
  const stats = responseCache.getStats();
  return c.json({
    ...stats,
    ttlByTask: TTL_BY_TASK,
  });
});

app.post('/cache/invalidate', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const agentId = body.agentId as string | undefined;
  responseCache.invalidate(agentId);
  return c.json({ status: 'invalidated', agentId: agentId || 'all' });
});

app.post('/cache/reset', (c) => {
  responseCache.reset();
  return c.json({ status: 'reset' });
});

app.get('/budget/config', (c) => {
  return c.json(getBudgetConfig());
});

app.post('/budget/config', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const allowedKeys = ['monthlyLimit', 'softCapPercent', 'hardCapPercent', 'safetyMarginPercent',
    'perAgentDailyMultiplier', 'dailySpikeThreshold', 'hourlyThrottleEnabled', 'adminOverride'];

  for (const key of Object.keys(body)) {
    if (!allowedKeys.includes(key)) {
      return c.json({ error: `Unknown config key: ${key}` }, 400);
    }
  }

  if (body.monthlyLimit !== undefined && (typeof body.monthlyLimit !== 'number' || body.monthlyLimit < 1)) {
    return c.json({ error: 'monthlyLimit must be a positive number' }, 400);
  }
  if (body.softCapPercent !== undefined && (typeof body.softCapPercent !== 'number' || body.softCapPercent < 1 || body.softCapPercent > 100)) {
    return c.json({ error: 'softCapPercent must be 1-100' }, 400);
  }
  if (body.hardCapPercent !== undefined && (typeof body.hardCapPercent !== 'number' || body.hardCapPercent < 1 || body.hardCapPercent > 100)) {
    return c.json({ error: 'hardCapPercent must be 1-100' }, 400);
  }

  setBudgetConfig(body);
  return c.json({ status: 'updated', config: getBudgetConfig() });
});

app.get('/budget/status', (c) => {
  return c.json(getBudgetStatus());
});

app.post('/budget/reset', (c) => {
  resetBudget();
  return c.json({ status: 'reset', config: getBudgetConfig() });
});

app.post('/budget/override', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const enable = body.enable === true;
  setBudgetConfig({ adminOverride: enable });
  return c.json({ status: enable ? 'enabled' : 'disabled', adminOverride: enable });
});

app.post('/providers', createHandler(async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const { name, baseUrl, apiKey, pricing, modelPrefix } = body;

  if (!name || !baseUrl || !apiKey) {
    throw ApiError.badRequest('name, baseUrl, and apiKey are required');
  }

  // Persist key + provider config FIRST so a later failure can roll back cleanly.
  setProviderKey(name, apiKey);
  addCustomProvider({ name, baseUrl, pricing });

  try {
    const provider = createGenericProvider({ name, baseUrl, apiKey, pricing });
    registerProvider(name, provider);

    const prefix = modelPrefix || `${name}-`;
    registerModelProvider(prefix, name);

    if (pricing) {
      setCustomPricing(name, pricing.input, pricing.output);
    }

    return c.json({ status: 'registered', name, baseUrl, pricing, modelPrefix: prefix });
  } catch (err) {
    // Roll back partial state so we never leave a stored key with no working provider.
    try { unregisterProvider(name); } catch { logger.warn('ai-cost', 'Rollback: unregisterProvider failed'); }
    try { removeCustomProvider(name); } catch { logger.warn('ai-cost', 'Rollback: removeCustomProvider failed'); }
    try { deleteProviderKey(name); } catch { logger.warn('ai-cost', 'Rollback: deleteProviderKey failed'); }
    throw ApiError.internal(`Provider registration failed: ${(err as Error)?.message || 'unknown error'}`);
  }
}));

app.get('/providers', async (c) => {
  const providers = readCustomProviders();
  return c.json(providers);
});

app.delete('/providers/:name', async (c) => {
  const name = c.req.param('name');
  if (['anthropic', 'openai', 'gemini'].includes(name)) {
    return c.json({ error: 'Cannot delete built-in provider' }, 400);
  }

  unregisterProvider(name);
  removeCustomProvider(name);
  deleteProviderKey(name);

  return c.json({ status: 'removed', name });
});

app.get('/agent-models', (c) => {
  return c.json(getAllAgentModelOverrides());
});

app.post('/agent-models/:agentId', async (c) => {
  const agentId = c.req.param('agentId');
  const body = await c.req.json().catch(() => ({}));
  const model = body.model as string | null;
  setAgentModelOverride(agentId, model);
  return c.json({ agentId, model });
});

app.delete('/agent-models/:agentId', (c) => {
  const agentId = c.req.param('agentId');
  setAgentModelOverride(agentId, null);
  return c.json({ agentId, status: 'reset' });
});

app.post('/providers/test', createHandler(async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const { name, baseUrl, apiKey, model } = body;

  if (!name || !baseUrl || !apiKey) {
    throw ApiError.badRequest('name, baseUrl, and apiKey are required');
  }

  const provider = createGenericProvider({ name, baseUrl, apiKey });

  const testResponse = await provider.generate('Reply with exactly: OK', undefined, model || 'default');
  return c.json({ success: true, response: testResponse.content, model: testResponse.model });
}));

export default app;
