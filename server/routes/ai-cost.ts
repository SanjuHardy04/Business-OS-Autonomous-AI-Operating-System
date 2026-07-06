import { Hono } from 'hono';
import { costManager } from '../ai/cost-manager';
import { getCircuitBreakerStats, resetCircuitBreaker, setCircuitBreakerConfig } from '../ai/circuit-breaker';
import { setTokenBudgetConfig, getTokenBudget, TASK_BUDGETS, TIERS } from '../ai/token-budgets';
import type { TaskType } from '../ai/token-budgets';
import { getAllRoutes, setRouteConfig, resetRoutes, applyModelOverride, detectProvider } from '../ai/model-router';
import type { ModelRouteDefinition } from '../ai/model-router';
import { responseCache, TTL_BY_TASK } from '../ai/response-cache';
import { getBudgetConfig, setBudgetConfig, resetBudget, getBudgetStatus, checkBudget, DEFAULT_BUDGET_CONFIG } from '../ai/budget-enforcer';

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
  const provider = body.provider as string | undefined;
  const taskType = body.taskType as string | undefined;
  const fallbacks = body.fallbacks as string[] | undefined;

  if (!model || typeof model !== 'string' || model.length < 2) {
    return c.json({ error: 'model is required and must be a valid model string' }, 400);
  }

  if (taskType && !(TIERS as string[]).includes(taskType)) {
    return c.json({ error: `Unknown task type: ${taskType}. Must be one of: ${TIERS.join(', ')}` }, 400);
  }

  if (fallbacks && (!Array.isArray(fallbacks) || !fallbacks.every(f => typeof f === 'string'))) {
    return c.json({ error: 'fallbacks must be an array of strings' }, 400);
  }

  if (provider && taskType) {
    const route: ModelRouteDefinition = {
      model,
      fallbacks: fallbacks || [],
    };
    setRouteConfig(provider, taskType as import('../ai/token-budgets').TaskType, route);
    return c.json({ status: 'updated', provider, taskType, route });
  }

  const taskTypes = taskType ? [taskType as import('../ai/token-budgets').TaskType] : undefined;
  const result = applyModelOverride(model, taskTypes);
  if ('error' in result) {
    return c.json({ error: result.error }, 400);
  }
  return c.json({ status: 'updated', ...result });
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

export default app;
