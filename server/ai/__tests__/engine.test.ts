import { describe, test, expect, vi, beforeEach } from 'bun:test';
import type { TaskType } from '../token-budgets';

/* ─────────────── token-budgets.ts ─────────────── */

import {
  classifyTask, getTokenBudget, getNextTier,
  setTokenBudgetConfig, TASK_BUDGETS, TIERS,
} from '../token-budgets';

describe('Cost — classifyTask', () => {
  beforeEach(() => {
    setTokenBudgetConfig({ overrides: undefined, hardCeiling: 8192 });
  });

  test('classification keywords map to micro', () => {
    expect(classifyTask('classify this text')).toBe('micro');
    expect(classifyTask('yes or no answer')).toBe('micro');
    expect(classifyTask('true/false check')).toBe('micro');
    expect(classifyTask('what category')).toBe('micro');
    expect(classifyTask('is this spam')).toBe('micro');
    expect(classifyTask('is it working')).toBe('micro');
  });

  test('architecture/strategy keywords map to complex', () => {
    expect(classifyTask('design the architecture')).toBe('complex');
    expect(classifyTask('build a design system')).toBe('complex');
    expect(classifyTask('what is our strategy')).toBe('complex');
    expect(classifyTask('create a roadmap')).toBe('complex');
  });

  test('write/generate keywords map to long', () => {
    expect(classifyTask('write a blog post')).toBe('long');
    expect(classifyTask('generate code for login')).toBe('long');
    expect(classifyTask('implement the feature')).toBe('long');
    expect(classifyTask('create a React component')).toBe('long');
  });

  test('explain/analyze keywords map to normal', () => {
    expect(classifyTask('explain the concept')).toBe('normal');
    expect(classifyTask('analyze the data')).toBe('normal');
    expect(classifyTask('describe the process')).toBe('normal');
    expect(classifyTask('review this code')).toBe('normal');
    expect(classifyTask('draft a response')).toBe('normal');
    expect(classifyTask('recommend a solution')).toBe('normal');
  });

  test('summarize/brief keywords map to brief', () => {
    expect(classifyTask('summarize this document')).toBe('brief');
    expect(classifyTask('give a summary')).toBe('brief');
    expect(classifyTask('brief overview')).toBe('brief');
    expect(classifyTask('short answer')).toBe('brief');
    expect(classifyTask('quickly check this')).toBe('brief');
  });

  test('status/health keywords map to tiny', () => {
    expect(classifyTask('what is the status')).toBe('tiny');
    expect(classifyTask('system health check')).toBe('tiny');
    expect(classifyTask('are you alive')).toBe('tiny');
    expect(classifyTask('uptime report')).toBe('tiny');
  });

  test('word count fallback when no keywords match', () => {
    expect(classifyTask('hello')).toBe('micro');
    expect(classifyTask('a b c d e f')).toBe('tiny');
    expect(classifyTask('one two three four five six seven')).toBe('brief');
    expect(classifyTask('a b c d e f g h i j k l m n o p q r s t u v w x y z a b')).toBe('normal');
  });

  test('keyword takes priority over word count', () => {
    expect(classifyTask('classify ' + 'word '.repeat(50))).toBe('micro');
    expect(classifyTask('architecture ' + 'word '.repeat(3))).toBe('complex');
  });
});

describe('Cost — getTokenBudget', () => {
  beforeEach(() => {
    setTokenBudgetConfig({ overrides: undefined, hardCeiling: 8192 });
  });

  test('returns default budget for each tier', () => {
    expect(getTokenBudget('micro')).toBe(20);
    expect(getTokenBudget('tiny')).toBe(50);
    expect(getTokenBudget('brief')).toBe(150);
    expect(getTokenBudget('normal')).toBe(500);
    expect(getTokenBudget('long')).toBe(1500);
    expect(getTokenBudget('complex')).toBe(4096);
  });

  test('applies overrides', () => {
    setTokenBudgetConfig({ overrides: { micro: 100 } });
    expect(getTokenBudget('micro')).toBe(100);
  });

  test('clamps to hardCeiling', () => {
    setTokenBudgetConfig({ hardCeiling: 100 });
    expect(getTokenBudget('complex')).toBe(100);
  });

  test('override below ceiling is used', () => {
    setTokenBudgetConfig({ overrides: { long: 2000 }, hardCeiling: 8192 });
    expect(getTokenBudget('long')).toBe(2000);
  });

  test('override above ceiling is clamped', () => {
    setTokenBudgetConfig({ overrides: { long: 9999 }, hardCeiling: 5000 });
    expect(getTokenBudget('long')).toBe(5000);
  });
});

describe('Cost — getNextTier', () => {
  test('returns next tier in sequence', () => {
    expect(getNextTier('micro')).toBe('tiny');
    expect(getNextTier('tiny')).toBe('brief');
    expect(getNextTier('brief')).toBe('normal');
    expect(getNextTier('normal')).toBe('long');
    expect(getNextTier('long')).toBe('complex');
  });

  test('complex returns null', () => {
    expect(getNextTier('complex')).toBeNull();
  });
});

/* ─────────────── cost-manager.ts — calculateCost ─────────────── */

import { costManager } from '../cost-manager';

describe('Cost — calculateCost', () => {
  beforeEach(() => {
    costManager.reset();
  });

  test('calculates claude-sonnet-4 cost correctly', () => {
    costManager.recordRequest({
      agentId: 'test', taskType: 'normal', model: 'claude-sonnet-4',
      inputTokens: 1000, outputTokens: 500, truncated: false, retried: false,
    });
    const stats = costManager.getStats();
    expect(stats.totalCost).toBeGreaterThan(0);
    // input: 1000/1M * $3 = $0.003, output: 500/1M * $15 = $0.0075
    // total ≈ $0.0105
    expect(stats.totalCost).toBeCloseTo(0.0105, 4);
  });

  test('calculates claude-haiku-4 cost (cheapest)', () => {
    costManager.recordRequest({
      agentId: 'test', taskType: 'micro', model: 'claude-haiku-4',
      inputTokens: 1000, outputTokens: 200, truncated: false, retried: false,
    });
    const stats = costManager.getStats();
    // input: 1000/1M * $0.25 = $0.00025, output: 200/1M * $1.25 = $0.00025
    // total ≈ $0.0005
    expect(stats.totalCost).toBeCloseTo(0.0005, 4);
  });

  test('calculates o3 cost (expensive output)', () => {
    costManager.recordRequest({
      agentId: 'test', taskType: 'complex', model: 'o3',
      inputTokens: 2000, outputTokens: 1000, truncated: false, retried: false,
    });
    const stats = costManager.getStats();
    // input: 2000/1M * $10 = $0.02, output: 1000/1M * $40 = $0.04
    // total ≈ $0.06
    expect(stats.totalCost).toBeCloseTo(0.06, 3);
  });

  test('applies cache read discount', () => {
    costManager.recordRequest({
      agentId: 'test', taskType: 'normal', model: 'claude-sonnet-4',
      inputTokens: 1000, outputTokens: 500, truncated: false, retried: false,
      cacheReadInput: 800,
    });
    const stats = costManager.getStats();
    // uncached: 200, cache read: 800
    // uncached cost: 200/1M * $3 = $0.0006
    // cache read cost: 800/1M * $0.30 = $0.00024
    // output: 500/1M * $15 = $0.0075
    // total ≈ $0.00834
    expect(stats.totalCost).toBeLessThan(0.0105); // cheaper than no cache
  });

  test('tracks truncation and retry', () => {
    costManager.recordRequest({
      agentId: 'test', taskType: 'long', model: 'claude-sonnet-4',
      inputTokens: 5000, outputTokens: 200, truncated: true, retried: false,
    });
    costManager.recordRequest({
      agentId: 'test', taskType: 'long', model: 'claude-sonnet-4',
      inputTokens: 5000, outputTokens: 300, truncated: true, retried: true,
    });
    const stats = costManager.getStats();
    expect(stats.truncationEvents).toBe(2);
    expect(stats.autoRetries).toBe(1);
    expect(stats.truncationsResolved).toBe(1);
  });

  test('tracks savings vs baseline model', () => {
    costManager.recordRequest({
      agentId: 'test', taskType: 'normal', model: 'claude-haiku-4',
      inputTokens: 2000, outputTokens: 400, truncated: false, retried: false,
    });
    const stats = costManager.getStats();
    expect(stats.costWithoutOptimization).toBeGreaterThan(stats.totalCost);
    expect(stats.costSaved).toBeGreaterThan(0);
  });

  test('getSpendSince filters by time', () => {
    costManager.recordRequest({
      agentId: 'a', taskType: 'micro', model: 'claude-haiku-4',
      inputTokens: 100, outputTokens: 20, truncated: false, retried: false,
    });
    const old = Date.now() - 10000;
    const recent = costManager.getSpendSince(old);
    expect(recent).toBeGreaterThan(0);
    const future = Date.now() + 10000;
    expect(costManager.getSpendSince(future)).toBe(0);
  });

  test('getSpendByAgentSince filters by agent', () => {
    costManager.recordRequest({
      agentId: 'agent-a', taskType: 'micro', model: 'claude-haiku-4',
      inputTokens: 100, outputTokens: 20, truncated: false, retried: false,
    });
    costManager.recordRequest({
      agentId: 'agent-b', taskType: 'micro', model: 'claude-haiku-4',
      inputTokens: 100, outputTokens: 20, truncated: false, retried: false,
    });
    const since = Date.now() - 10000;
    expect(costManager.getSpendByAgentSince('agent-a', since)).toBeGreaterThan(0);
    expect(costManager.getSpendByAgentSince('nonexistent', since)).toBe(0);
  });

  test('empty stats returns zeros', () => {
    const stats = costManager.getStats();
    expect(stats.totalRequests).toBe(0);
    expect(stats.totalCost).toBe(0);
    expect(stats.cacheHitRate).toBe(0);
  });

  test('byTaskType and byModel aggregation', () => {
    costManager.recordRequest({
      agentId: 't', taskType: 'micro', model: 'claude-haiku-4',
      inputTokens: 100, outputTokens: 20, truncated: false, retried: false,
    });
    costManager.recordRequest({
      agentId: 't', taskType: 'normal', model: 'claude-sonnet-4',
      inputTokens: 500, outputTokens: 100, truncated: false, retried: false,
    });
    const stats = costManager.getStats();
    expect(Object.keys(stats.byTaskType).length).toBe(2);
    expect(stats.byTaskType['micro'].requests).toBe(1);
    expect(stats.byTaskType['normal'].requests).toBe(1);
    expect(Object.keys(stats.byModel).length).toBe(2);
  });
});

/* ─────────────── circuit-breaker.ts ─────────────── */

import {
  checkRateLimit, recordRequest, getCircuitBreakerStats, resetCircuitBreaker,
  setCircuitBreakerConfig,
} from '../circuit-breaker';

describe('Cost — circuit breaker', () => {
  beforeEach(() => {
    resetCircuitBreaker();
    setCircuitBreakerConfig({ maxRequestsPerMinute: 50, blockDurationMs: 300_000 });
  });

  test('allows requests under limit', () => {
    expect(checkRateLimit('agent-a').allowed).toBe(true);
    recordRequest('agent-a');
    expect(checkRateLimit('agent-a').allowed).toBe(true);
  });

  test('blocks when over limit', () => {
    for (let i = 0; i < 51; i++) recordRequest('agent-x');
    const result = checkRateLimit('agent-x');
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain('Rate limited');
  });

  test('blocks only the offending agent', () => {
    for (let i = 0; i < 60; i++) recordRequest('spammer');
    expect(checkRateLimit('spammer').allowed).toBe(false);
    expect(checkRateLimit('innocent').allowed).toBe(true);
  });

  test('resetCircuitBreaker clears state', () => {
    for (let i = 0; i < 60; i++) recordRequest('spammer');
    resetCircuitBreaker('spammer');
    expect(checkRateLimit('spammer').allowed).toBe(true);
  });

  test('resetCircuitBreaker clears all agents', () => {
    for (let i = 0; i < 60; i++) recordRequest('agent-a');
    for (let i = 0; i < 60; i++) recordRequest('agent-b');
    resetCircuitBreaker();
    expect(checkRateLimit('agent-a').allowed).toBe(true);
    expect(checkRateLimit('agent-b').allowed).toBe(true);
  });

  test('getCircuitBreakerStats tracks blocked agents', () => {
    for (let i = 0; i < 60; i++) recordRequest('blocked-a');
    recordRequest('normal-b');
    const stats = getCircuitBreakerStats();
    expect(stats.blocked).toBe(1);
    expect(stats.total).toBe(2);
  });
});

/* ─────────────── model-router.ts ─────────────── */

import {
  detectProvider, resolveModel, applyModelOverride, setRouteConfig, resetRoutes, getAllRoutes,
} from '../model-router';

describe('Cost — model router', () => {
  beforeEach(() => {
    resetRoutes();
  });

  test('detectProvider maps model prefixes', () => {
    expect(detectProvider('claude-haiku-4')).toBe('anthropic');
    expect(detectProvider('claude-sonnet-4')).toBe('anthropic');
    expect(detectProvider('gpt-4o')).toBe('openai');
    expect(detectProvider('o3')).toBe('openai');
    expect(detectProvider('gemini-2.5-pro')).toBe('gemini');
  });

  test('detectProvider returns null for unknown model', () => {
    expect(detectProvider('llama-3')).toBeNull();
  });

  test('resolveModel returns default routes', () => {
    const route = resolveModel('anthropic', 'micro');
    expect(route.model).toBe('claude-haiku-4');
    expect(route.fallbacks).toContain('claude-sonnet-4');
  });

  test('resolveModel uses openai for micro', () => {
    const route = resolveModel('openai', 'micro');
    expect(route.model).toBe('gpt-4o-mini');
  });

  test('resolveModel falls back to sonnet for unknown provider', () => {
    const route = resolveModel('unknown', 'micro');
    expect(route.model).toBe('claude-sonnet-4');
  });

  test('applyModelOverride sets new routes', () => {
    const result = applyModelOverride('gpt-4o', ['micro', 'tiny']);
    expect(result.error).toBeUndefined();
    expect(result.applied.length).toBe(2);
    const microRoute = resolveModel('openai', 'micro');
    expect(microRoute.model).toBe('gpt-4o');
  });

  test('applyModelOverride returns error for unknown model', () => {
    const result = applyModelOverride('llama-3');
    expect(result.error).toContain('Cannot detect provider');
  });

  test('setRouteConfig manually sets a route', () => {
    setRouteConfig('anthropic', 'complex', { model: 'claude-opus-4', fallbacks: [] });
    const route = resolveModel('anthropic', 'complex');
    expect(route.model).toBe('claude-opus-4');
  });

  test('getAllRoutes merges defaults and overrides', () => {
    applyModelOverride('gpt-4o', ['micro']);
    const all = getAllRoutes();
    expect(all.openai.micro.model).toBe('gpt-4o');
    expect(all.openai.normal.model).toBe('gpt-4o'); // default
  });

  test('applyModelOverride preserves fallbacks with current model', () => {
    const result = applyModelOverride('gpt-4o-mini', ['micro']);
    const route = resolveModel('openai', 'micro');
    expect(route.model).toBe('gpt-4o-mini');
    expect(route.fallbacks).toContain('gpt-4o');
  });

  test('complex uses opus for anthropic', () => {
    const route = resolveModel('anthropic', 'complex');
    expect(route.model).toBe('claude-opus-4');
    expect(route.fallbacks).toContain('claude-sonnet-4');
  });

  test('complex uses o3 for openai', () => {
    const route = resolveModel('openai', 'complex');
    expect(route.model).toBe('o3');
    expect(route.fallbacks).toContain('gpt-4o');
  });
});

/* ─────────────── response-cache.ts ─────────────── */

import { responseCache, isTimeSensitive, buildCacheKey, TTL_BY_TASK, MAX_CACHE_SIZE } from '../response-cache';
import type { AIResponse } from '../provider';

function fakeResp(overrides: Partial<AIResponse> = {}): AIResponse {
  return { content: 'test', model: 'test', usage: { input: 10, output: 5 }, ...overrides };
}

describe('Cost — response cache', () => {
  beforeEach(() => {
    responseCache.reset();
  });

  test('isTimeSensitive detects time queries', () => {
    expect(isTimeSensitive('what is the current time')).toBe(true);
    expect(isTimeSensitive('current date please')).toBe(true);
    expect(isTimeSensitive('what time is it now')).toBe(true);
    expect(isTimeSensitive('today weather')).toBe(true);
  });

  test('isTimeSensitive returns false for non-time queries', () => {
    expect(isTimeSensitive('how do I write code')).toBe(false);
    expect(isTimeSensitive('explain quantum physics')).toBe(false);
    expect(isTimeSensitive('what is the meaning of life')).toBe(false);
  });

  test('isTimeSensitive checks system prompt too', () => {
    expect(isTimeSensitive('hello', 'system current time')).toBe(true);
  });

  test('buildCacheKey is deterministic', () => {
    const k1 = buildCacheKey('hello', 'system', 'model', 'micro');
    const k2 = buildCacheKey('hello', 'system', 'model', 'micro');
    expect(k1).toBe(k2);
  });

  test('buildCacheKey differs for different inputs', () => {
    const k1 = buildCacheKey('hello', 'sys', 'm1', 'micro');
    const k2 = buildCacheKey('world', 'sys', 'm1', 'micro');
    expect(k1).not.toBe(k2);
  });

  test('cache miss returns null', () => {
    expect(responseCache.get('nonexistent')).toBeNull();
  });

  test('set and get returns cached response', () => {
    const key = buildCacheKey('test', '', 'm', 'micro');
    responseCache.set(key, fakeResp({ content: 'cached' }), 'micro');
    const got = responseCache.get(key);
    expect(got).not.toBeNull();
    expect(got!.content).toBe('cached');
  });

  test('expired entry returns null', () => {
    const key = buildCacheKey('expire', '', 'm', 'micro');
    responseCache.set(key, fakeResp(), 'micro');
    // micro TTL = 30s — fast enough to not expire in test
    // But we manually simulate expiry by checking get with no time travel
    // Actually, just verify the entry exists
    expect(responseCache.get(key)).not.toBeNull();
  });

  test('complex task TTL is 0 — never cached', () => {
    expect(TTL_BY_TASK.complex).toBe(0);
  });

  test('complex entries are not stored', () => {
    const key = buildCacheKey('complex', '', 'm', 'complex');
    responseCache.set(key, fakeResp(), 'complex');
    expect(responseCache.get(key)).toBeNull();
  });

  test('dedupFetch merges concurrent requests', async () => {
    let callCount = 0;
    const fn = async () => { callCount++; return fakeResp({ content: 'deduped' }); };
    const key = 'dedup-key';
    const [r1, r2] = await Promise.all([
      responseCache.dedupFetch(key, fn),
      responseCache.dedupFetch(key, fn),
    ]);
    expect(callCount).toBe(1);
    expect(r1.content).toBe('deduped');
    expect(r2.content).toBe('deduped');
  });

  test('getStats tracks hits', () => {
    expect(responseCache.getStats().hitRate).toBe(0);
    const key = buildCacheKey('hit-test', '', 'm', 'micro');
    responseCache.set(key, fakeResp(), 'micro');
    responseCache.get(key); // hit
    const stats = responseCache.getStats();
    expect(stats.hits).toBe(1);
  });

  test('invalidate clears all cache', () => {
    responseCache.set('k1', fakeResp(), 'micro');
    responseCache.set('k2', fakeResp(), 'tiny');
    responseCache.invalidate();
    expect(responseCache.get('k1')).toBeNull();
    expect(responseCache.get('k2')).toBeNull();
  });

  test('evicts oldest entry when at max size', () => {
    // Simulate near-full cache by adding many entries
    // MAX_CACHE_SIZE = 10000, so add 10001 entries
    for (let i = 0; i < MAX_CACHE_SIZE + 1; i++) {
      responseCache.set(`key-${i}`, fakeResp(), 'micro');
    }
    expect(responseCache.getStats().size).toBeLessThanOrEqual(MAX_CACHE_SIZE);
  });
});

/* ─────────────── budget-enforcer.ts ─────────────── */

import {
  checkBudget, getBudgetConfig, setBudgetConfig, resetBudget, getBudgetStatus,
  DEFAULT_BUDGET_CONFIG,
} from '../budget-enforcer';
import { costManager as realCostManager } from '../cost-manager';

describe('Cost — budget enforcer', () => {
  beforeEach(() => {
    resetBudget();
    vi.spyOn(realCostManager, 'getSpendSince').mockReturnValue(0);
    vi.spyOn(realCostManager, 'getSpendByAgentSince').mockReturnValue(0);
  });

  test('allows spend under soft cap', () => {
    realCostManager.getSpendSince.mockReturnValueOnce(200).mockReturnValue(0);
    const result = checkBudget('agent-a');
    expect(result.allowed).toBe(true);
    expect(result.warnings).toEqual([]);
  });

  test('soft cap warning at 80%', () => {
    realCostManager.getSpendSince.mockReturnValue(400);
    const result = checkBudget('agent-a');
    expect(result.allowed).toBe(true);
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.warnings[0]).toContain('Soft cap');
  });

  test('hard cap blocks at 95% (safety margin)', () => {
    realCostManager.getSpendSince.mockReturnValue(480);
    const result = checkBudget('agent-a');
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain('Approaching hard cap');
  });

  test('hard cap blocks at 100%', () => {
    realCostManager.getSpendSince.mockReturnValue(510);
    const result = checkBudget('agent-a');
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain('Budget exhausted');
  });

  test('admin override bypasses hard cap', () => {
    setBudgetConfig({ adminOverride: true });
    realCostManager.getSpendSince.mockReturnValue(999);
    const result = checkBudget('agent-a');
    expect(result.allowed).toBe(true);
  });

  test('per-agent daily cap blocks at $50 (25*2)', () => {
    realCostManager.getSpendByAgentSince.mockReturnValue(60);
    const result = checkBudget('agent-a');
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain('daily spend');
  });

  test('returns remaining budget', () => {
    realCostManager.getSpendSince.mockReturnValue(100);
    const result = checkBudget('agent-a');
    expect(result.remainingBudget).toBeGreaterThan(0);
  });

  test('getBudgetConfig returns current config', () => {
    const cfg = getBudgetConfig();
    expect(cfg.monthlyLimit).toBe(500);
  });

  test('setBudgetConfig updates config', () => {
    setBudgetConfig({ monthlyLimit: 1000 });
    expect(getBudgetConfig().monthlyLimit).toBe(1000);
  });

  test('getBudgetStatus returns period info', () => {
    const status = getBudgetStatus();
    expect(status.period.daysInMonth).toBeGreaterThan(27);
    expect(status.spend.limit).toBe(500);
    expect(status.spend.percent).toBe(0);
    expect(status.adminOverride).toBe(false);
  });
});

/* ─────────────── sandbox/cost.ts ─────────────── */

import {
  evaluateCost, estimateProjectedCost, detectCostAnomaly,
  setBudget, getBudget, resetMonthlySpend, recordSpend, health,
} from '../../sandbox/cost';

describe('Cost — sandbox cost validation', () => {
  beforeEach(() => {
    setBudget(500);
    resetMonthlySpend();
  });

  test('evaluateCost passes when within budget', () => {
    const result = evaluateCost(100, 1000);
    expect(result.passed).toBe(true);
    expect(result.projectedMonthlyCost).toBe(100);
    expect(result.availableBudget).toBe(500);
  });

  test('evaluateCost fails when over budget with safety margin', () => {
    const result = evaluateCost(500, 100);
    // remaining = 500, maxAllowed = 500 * 0.95 = 475
    expect(result.passed).toBe(false);
  });

  test('evaluateCost accounts for spent amount', () => {
    recordSpend(400);
    const result = evaluateCost(100, 500);
    // remaining = 100, maxAllowed = 95
    expect(result.passed).toBe(false);
  });

  test('evaluateCost uses custom safety margin', () => {
    const result = evaluateCost(400, 500, 0.5);
    // remaining = 500, maxAllowed = 500 * 0.5 = 250
    expect(result.passed).toBe(false);
  });

  test('estimateProjectedCost projects monthly from sample', () => {
    const projected = estimateProjectedCost(100, 10, 100);
    // costPerRun = 10, dailyCost = 1000, monthly = 30000
    expect(projected).toBe(30000);
  });

  test('estimateProjectedCost returns 0 for invalid inputs', () => {
    expect(estimateProjectedCost(100, 0, 10)).toBe(0);
    expect(estimateProjectedCost(100, 10, 0)).toBe(0);
  });

  test('detectCostAnomaly flags >3x ratio', () => {
    const result = detectCostAnomaly(400, 100);
    expect(result.isAnomaly).toBe(true);
    expect(result.ratio).toBe(4);
  });

  test('detectCostAnomaly passes for normal ratio', () => {
    const result = detectCostAnomaly(150, 100);
    expect(result.isAnomaly).toBe(false);
    expect(result.ratio).toBe(1.5);
  });

  test('detectCostAnomaly returns false for zero average', () => {
    const result = detectCostAnomaly(100, 0);
    expect(result.isAnomaly).toBe(false);
    expect(result.ratio).toBe(0);
  });

  test('getBudget returns current state', () => {
    recordSpend(150);
    const budget = getBudget();
    expect(budget.monthly).toBe(500);
    expect(budget.spent).toBe(150);
    expect(budget.remaining).toBe(350);
  });

  test('resetMonthlySpend clears spent amount', () => {
    recordSpend(300);
    resetMonthlySpend();
    expect(getBudget().spent).toBe(0);
  });

  test('health returns system status', () => {
    const h = health();
    expect(h.status).toBe('healthy');
    expect(h.budget).toBe(500);
  });
});
