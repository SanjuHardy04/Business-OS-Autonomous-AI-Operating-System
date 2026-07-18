import { describe, test, expect, beforeEach } from 'bun:test';
import { QuotaEngine, type QuotaLimit, type QuotaTier } from '../quotas';

describe('QuotaEngine', () => {
  let engine: QuotaEngine;

  beforeEach(() => {
    engine = new QuotaEngine();
  });

  describe('default state', () => {
    test('starts with free tier as default', () => {
      const usage = engine.getUsage('agent-1');
      expect(usage.tier).toBe('free');
      expect(usage.requestsUsed).toBe(0);
      expect(usage.tokensUsed).toBe(0);
    });

    test('default tier has 1000 requests/month limit', () => {
      const tiers = engine.getTiers();
      const free = tiers.find((t) => t.name === 'free');
      expect(free?.limits.maxRequestsPerMonth).toBe(1000);
    });

    test('health returns healthy when tiers exist', () => {
      const h = engine.health();
      expect(h.status).toBe('healthy');
      expect(h.totalTiers).toBe(3);
    });

    test('stats returns zero usage on fresh engine', () => {
      const s = engine.getStats();
      expect(s.totalAgents).toBe(0);
      expect(s.totalTiers).toBe(3);
      expect(s.activeSessionsTotal).toBe(0);
    });
  });

  describe('checkQuota', () => {
    test('allows when under limits', () => {
      const result = engine.checkQuota('agent-1');
      expect(result.allowed).toBe(true);
      expect(result.reason).toBeNull();
    });

    test('blocks when request quota exhausted', () => {
      engine.consumeQuota('agent-1', 0, 1000);
      const result = engine.checkQuota('agent-1');
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('Request quota exhausted');
    });

    test('blocks when token quota exhausted', () => {
      engine.consumeQuota('agent-1', 50000, 1);
      const result = engine.checkQuota('agent-1');
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('Token quota exhausted');
    });

    test('blocks when concurrent session limit reached', () => {
      engine.registerSession('agent-1', 'sess-1');
      engine.registerSession('agent-1', 'sess-2');
      const result = engine.checkQuota('agent-1');
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('Concurrent session limit');
    });

    test('allows when at session limit minus one', () => {
      engine.registerSession('agent-1', 'sess-1');
      const result = engine.checkQuota('agent-1');
      expect(result.allowed).toBe(true);
    });

    test('returns usage info with check result', () => {
      engine.consumeQuota('agent-1', 100, 5);
      const result = engine.checkQuota('agent-1');
      expect(result.usage.requestsUsed).toBe(5);
      expect(result.usage.tokensUsed).toBe(100);
      expect(result.usage.agentId).toBe('agent-1');
    });
  });

  describe('consumeQuota', () => {
    test('consumes tokens and requests', () => {
      const result = engine.consumeQuota('agent-1', 100, 2);
      expect(result.consumed).toBe(true);
      expect(result.usage.requestsUsed).toBe(2);
      expect(result.usage.tokensUsed).toBe(100);
    });

    test('consumes default 1 request when not specified', () => {
      const result = engine.consumeQuota('agent-1', 50);
      expect(result.consumed).toBe(true);
      expect(result.usage.requestsUsed).toBe(1);
    });

    test('blocks over-limit consumption', () => {
      engine.consumeQuota('agent-1', 0, 1000);
      const result = engine.consumeQuota('agent-1', 1, 1);
      expect(result.consumed).toBe(false);
      expect(result.reason).toBeTruthy();
    });

    test('blocks consumption where single request would exceed cap', () => {
      engine.consumeQuota('agent-1', 0, 999);
      const result = engine.consumeQuota('agent-1', 0, 5);
      expect(result.consumed).toBe(false);
      expect(result.reason).toContain('exceed monthly cap');
    });

    test('blocks consumption where single token batch would exceed cap', () => {
      engine.consumeQuota('agent-1', 49900, 1);
      const result = engine.consumeQuota('agent-1', 200, 1);
      expect(result.consumed).toBe(false);
      expect(result.reason).toContain('exceed monthly cap');
    });

    test('rejects negative tokens', () => {
      const result = engine.consumeQuota('agent-1', -1, 1);
      expect(result.consumed).toBe(false);
      expect(result.reason).toContain('Negative');
    });

    test('rejects negative requests', () => {
      const result = engine.consumeQuota('agent-1', 0, -1);
      expect(result.consumed).toBe(false);
      expect(result.reason).toContain('Negative');
    });

    test('rejects NaN tokens', () => {
      const result = engine.consumeQuota('agent-1', NaN, 1);
      expect(result.consumed).toBe(false);
      expect(result.reason).toContain('Non-finite');
    });

    test('rejects Infinity tokens', () => {
      const result = engine.consumeQuota('agent-1', Infinity, 1);
      expect(result.consumed).toBe(false);
      expect(result.reason).toContain('Non-finite');
    });

    test('rejects NaN requests', () => {
      const result = engine.consumeQuota('agent-1', 0, NaN);
      expect(result.consumed).toBe(false);
      expect(result.reason).toContain('Non-finite');
    });

    test('consume returns usage info even on failure', () => {
      const result = engine.consumeQuota('agent-1', -1, 1);
      expect(result.usage).toBeTruthy();
      expect(result.usage.agentId).toBe('agent-1');
    });
  });

  describe('tier management', () => {
    test('getTiers returns three default tiers', () => {
      const tiers = engine.getTiers();
      expect(tiers).toHaveLength(3);
      const names = tiers.map((t) => t.name).sort();
      expect(names).toEqual(['enterprise', 'free', 'pro']);
    });

    test('getTiers returns independent copies', () => {
      const tiers = engine.getTiers();
      tiers[0].limits.maxRequestsPerMonth = 9999;
      const tiers2 = engine.getTiers();
      expect(tiers2[0].limits.maxRequestsPerMonth).not.toBe(9999);
    });

    test('updateTier modifies existing tier', () => {
      engine.updateTier('free', { maxRequestsPerMonth: 2000 });
      const tiers = engine.getTiers();
      const free = tiers.find((t) => t.name === 'free')!;
      expect(free.limits.maxRequestsPerMonth).toBe(2000);
    });

    test('updateTier creates new tier with defaults', () => {
      const tier = engine.updateTier('gold', { maxRequestsPerMonth: 50000 });
      expect(tier.name).toBe('gold');
      expect(tier.limits.maxRequestsPerMonth).toBe(50000);
      expect(tier.limits.maxTokensPerMonth).toBe(50000);
      expect(tier.limits.maxConcurrentSessions).toBe(2);
    });

    test('enterprise tier has Infinity limits', () => {
      const tiers = engine.getTiers();
      const ent = tiers.find((t) => t.name === 'enterprise')!;
      expect(ent.limits.maxRequestsPerMonth).toBe(Infinity);
      expect(ent.limits.maxTokensPerMonth).toBe(Infinity);
      expect(ent.limits.maxConcurrentSessions).toBe(Infinity);
    });

    test('enterprise never blocks', () => {
      const ent = new QuotaEngine([{ name: 'custom-ent', limits: { maxRequestsPerMonth: Infinity, maxTokensPerMonth: Infinity, maxConcurrentSessions: Infinity } }], { defaultTier: 'custom-ent' });
      for (let i = 0; i < 100000; i++) {
        const result = ent.consumeQuota('agent-inf', 100000, 100);
        expect(result.consumed).toBe(true);
      }
      const result = ent.checkQuota('agent-inf');
      expect(result.allowed).toBe(true);
    });

    test('removeTier rejects built-in tiers', () => {
      expect(engine.removeTier('free')).toBe(false);
      expect(engine.removeTier('pro')).toBe(false);
      expect(engine.removeTier('enterprise')).toBe(false);
    });

    test('removeTier removes custom tier', () => {
      engine.updateTier('custom', { maxRequestsPerMonth: 500 });
      expect(engine.removeTier('custom')).toBe(true);
      expect(engine.getTiers().find((t) => t.name === 'custom')).toBeUndefined();
    });
  });

  describe('concurrent sessions', () => {
    test('registerSession succeeds when under limit', () => {
      const ok = engine.registerSession('agent-1', 'sess-1');
      expect(ok).toBe(true);
      expect(engine.getActiveSessionCount('agent-1')).toBe(1);
    });

    test('registerSession blocks when at limit', () => {
      engine.registerSession('agent-1', 'sess-1');
      engine.registerSession('agent-1', 'sess-2');
      const ok = engine.registerSession('agent-1', 'sess-3');
      expect(ok).toBe(false);
      expect(engine.getActiveSessionCount('agent-1')).toBe(2);
    });

    test('registerSession is idempotent for same sessionId', () => {
      engine.registerSession('agent-1', 'sess-1');
      engine.registerSession('agent-1', 'sess-1');
      expect(engine.getActiveSessionCount('agent-1')).toBe(1);
    });

    test('unregisterSession removes session', () => {
      engine.registerSession('agent-1', 'sess-1');
      engine.registerSession('agent-1', 'sess-2');
      const ok = engine.unregisterSession('agent-1', 'sess-1');
      expect(ok).toBe(true);
      expect(engine.getActiveSessionCount('agent-1')).toBe(1);
    });

    test('unregisterSession returns false for non-existent session', () => {
      const ok = engine.unregisterSession('agent-1', 'no-exist');
      expect(ok).toBe(false);
    });

    test('unregisterSession returns false for non-existent agent', () => {
      const ok = engine.unregisterSession('no-agent', 'sess-1');
      expect(ok).toBe(false);
    });

    test('active sessions visible in usage', () => {
      engine.registerSession('agent-1', 'sess-1');
      const usage = engine.getUsage('agent-1');
      expect(usage.concurrentSessions).toBe(1);
    });

    test('registerSession respects updated tier limits', () => {
      engine.updateTier('free', { maxConcurrentSessions: 1 });
      engine.registerSession('agent-1', 'sess-1');
      const ok = engine.registerSession('agent-1', 'sess-2');
      expect(ok).toBe(false);
    });

    test('enterprise tier allows many sessions', () => {
      const ent = new QuotaEngine([{ name: 'unlimited', limits: { maxRequestsPerMonth: Infinity, maxTokensPerMonth: Infinity, maxConcurrentSessions: Infinity } }], { defaultTier: 'unlimited' });
      for (let i = 0; i < 100; i++) {
        expect(ent.registerSession('agent-ent', `sess-${i}`)).toBe(true);
      }
      expect(ent.getActiveSessionCount('agent-ent')).toBe(100);
    });
  });

  describe('resetQuota', () => {
    test('resets usage to zero', () => {
      engine.consumeQuota('agent-1', 100, 5);
      engine.resetQuota('agent-1');
      const usage = engine.getUsage('agent-1');
      expect(usage.requestsUsed).toBe(0);
      expect(usage.tokensUsed).toBe(0);
    });

    test('reset on unused agent is a no-op', () => {
      engine.resetQuota('no-such-agent');
      const usage = engine.getUsage('no-such-agent');
      expect(usage.requestsUsed).toBe(0);
    });
  });

  describe('tier resolution', () => {
    test('custom resolveTier can route agents to different tiers', () => {
      engine.setTierResolution((id) => id.startsWith('pro') ? 'pro' : id.startsWith('ent') ? 'enterprise' : 'free');
      const freeUsage = engine.getUsage('free-1');
      expect(freeUsage.tier).toBe('free');
      const proUsage = engine.getUsage('pro-2');
      expect(proUsage.tier).toBe('pro');
      const entUsage = engine.getUsage('ent-3');
      expect(entUsage.tier).toBe('enterprise');
    });

    test('tier resolution affects quota enforcement', () => {
      engine.setTierResolution((id) => id.startsWith('ent') ? 'enterprise' : 'free');
      for (let i = 0; i < 2000; i++) {
        engine.consumeQuota('ent-1', 100, 1);
      }
      expect(engine.checkQuota('ent-1').allowed).toBe(true);
      engine.consumeQuota('free-1', 0, 1000);
      expect(engine.checkQuota('free-1').allowed).toBe(false);
    });
  });

  describe('period rollover', () => {
    test('rolls over usage after month boundary', () => {
      let fakeNow = new Date(2026, 0, 15).getTime();
      engine.setClock(() => fakeNow);
      engine.consumeQuota('agent-1', 100, 50);
      expect(engine.getUsage('agent-1').requestsUsed).toBe(50);
      fakeNow = new Date(2026, 1, 1).getTime();
      const usage = engine.getUsage('agent-1');
      expect(usage.requestsUsed).toBe(0);
      expect(usage.tokensUsed).toBe(0);
    });

    test('preserves usage within same month', () => {
      let fakeNow = new Date(2026, 0, 1).getTime();
      engine.setClock(() => fakeNow);
      engine.consumeQuota('agent-1', 100, 10);
      fakeNow = new Date(2026, 0, 28).getTime();
      expect(engine.getUsage('agent-1').requestsUsed).toBe(10);
    });

    test('old records are reset on access after rollover', () => {
      let fakeNow = new Date(2026, 0, 1).getTime();
      engine.setClock(() => fakeNow);
      engine.consumeQuota('agent-1', 99999, 999);
      fakeNow = new Date(2026, 2, 1).getTime();
      const usage = engine.getUsage('agent-1');
      expect(usage.requestsUsed).toBe(0);
      expect(usage.tokensUsed).toBe(0);
    });
  });

  describe('export / import', () => {
    test('export returns config, tiers, and usage', () => {
      engine.consumeQuota('agent-1', 100, 5);
      const data = engine.exportData();
      expect(data.config.defaultTier).toBe('free');
      expect(data.tiers).toHaveLength(3);
      expect(data.usage).toHaveLength(1);
      expect(data.usage[0][1].requestsUsed).toBe(5);
    });

    test('import restores state', () => {
      engine.consumeQuota('agent-1', 100, 5);
      const data = engine.exportData();
      const fresh = new QuotaEngine();
      fresh.importData(data);
      expect(fresh.getUsage('agent-1').requestsUsed).toBe(5);
      expect(fresh.getUsage('agent-1').tokensUsed).toBe(100);
    });

    test('import preserves tiers', () => {
      const data = engine.exportData();
      const fresh = new QuotaEngine([], { defaultTier: 'enterprise' });
      fresh.importData(data);
      const tiers = fresh.getTiers();
      expect(tiers.find((t) => t.name === 'free')).toBeTruthy();
      expect(tiers.find((t) => t.name === 'pro')).toBeTruthy();
      expect(tiers.find((t) => t.name === 'enterprise')).toBeTruthy();
    });

    test('import with partial data', () => {
      const fresh = new QuotaEngine();
      fresh.importData({});
      expect(fresh.health().status).toBe('healthy');
    });
  });

  describe('edge cases', () => {
    test('multiple agents do not interfere', () => {
      engine.consumeQuota('agent-a', 0, 1000);
      expect(engine.checkQuota('agent-a').allowed).toBe(false);
      expect(engine.checkQuota('agent-b').allowed).toBe(true);
      engine.consumeQuota('agent-b', 0, 1000);
      expect(engine.checkQuota('agent-b').allowed).toBe(false);
    });

    test('consuming right up to limit then one more blocks', () => {
      engine.consumeQuota('agent-1', 0, 999);
      expect(engine.consumeQuota('agent-1', 0, 1).consumed).toBe(true);
      expect(engine.consumeQuota('agent-1', 0, 1).consumed).toBe(false);
    });

    test('tier with maxTokensPerMonth=0 blocks any token consumption', () => {
      engine.updateTier('free', { maxTokensPerMonth: 0 });
      expect(engine.consumeQuota('agent-1', 1, 1).consumed).toBe(false);
    });

    test('tier with maxRequestsPerMonth=0 blocks any request', () => {
      engine.updateTier('free', { maxRequestsPerMonth: 0 });
      expect(engine.consumeQuota('agent-1', 0, 1).consumed).toBe(false);
    });

    test('tier with maxConcurrentSessions=0 blocks any session', () => {
      engine.updateTier('free', { maxConcurrentSessions: 0 });
      expect(engine.registerSession('agent-1', 'sess-1')).toBe(false);
    });

    test('empty agent ID is handled', () => {
      const result = engine.getUsage('');
      expect(result.agentId).toBe('');
      expect(result.requestsUsed).toBe(0);
    });

    test('checkQuota with unknown tier returns blocked', () => {
      engine.setTierResolution(() => 'nonexistent');
      const result = engine.checkQuota('agent-1');
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('not found');
    });
  });

  describe('stats and health', () => {
    test('stats reflect multiple agents', () => {
      engine.consumeQuota('agent-1', 100, 5);
      engine.consumeQuota('agent-2', 200, 10);
      engine.registerSession('agent-1', 'sess-1');
      const s = engine.getStats();
      expect(s.totalAgents).toBe(2);
      expect(s.activeSessionsTotal).toBe(1);
      expect(s.usageRecords).toBe(2);
    });

    test('health is degraded with no tiers', () => {
      const empty = new QuotaEngine([], { defaultTier: 'free' });
      const h = empty.health();
      expect(h.status).toBe('degraded');
    });

    test('health shows correct info', () => {
      engine.consumeQuota('agent-1', 100, 5);
      const h = engine.health();
      expect(h.totalAgents).toBe(1);
      expect(h.totalTiers).toBe(3);
      expect(h.defaultTier).toBe('free');
    });
  });
});
