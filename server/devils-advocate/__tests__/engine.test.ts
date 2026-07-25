import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { DevilsAdvocateEngine } from '../engine';
import { join } from 'node:path';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';

let TEST_DIR: string;
let engine: DevilsAdvocateEngine;
let mockGenerateCalls: any[];

function makeMockGenerate() {
  mockGenerateCalls = [];
  return async (
    _prompt: string,
    _system?: string,
    _model?: string,
    _providerOverride?: string,
    _options?: any,
  ): Promise<{ content: string; model: string; usage: { input: number; output: number } }> => {
    mockGenerateCalls.push({ prompt: _prompt, system: _system });
    return {
      content: JSON.stringify({
        optionA: 'Original recommendation: invest in ads',
        optionB: 'Alternative: improve organic SEO instead',
        counterArguments: ['Ads have diminishing ROI at scale', 'SEO provides compounding returns', 'Ad costs are rising 15% YoY'],
        riskLevel: 'medium',
        finalRecommendation: 'Option B — pursue SEO for long-term compounding',
      }),
      model: 'claude-sonnet-5',
      usage: { input: 100, output: 200 },
    };
  };
}

function makeFailingMockGenerate(errorMsg: string) {
  mockGenerateCalls = [];
  return async () => {
    mockGenerateCalls.push({});
    throw new Error(errorMsg);
  };
}

function makeInvalidJsonMockGenerate() {
  mockGenerateCalls = [];
  return async () => {
    mockGenerateCalls.push({});
    return { content: 'not json at all', model: 'claude-sonnet-5', usage: { input: 50, output: 10 } };
  };
}

let callCountForRetry = 0;
function makeRetryMockGenerate() {
  mockGenerateCalls = [];
  callCountForRetry = 0;
  return async () => {
    callCountForRetry++;
    mockGenerateCalls.push({});
    if (callCountForRetry === 1) {
      return { content: 'invalid json', model: 'claude-sonnet-5', usage: { input: 50, output: 10 } };
    }
    return {
      content: JSON.stringify({
        optionA: 'Original recommendation: invest in ads',
        optionB: 'Alternative: improve organic SEO instead',
        counterArguments: ['Ads have diminishing ROI at scale', 'SEO provides compounding returns', 'Ad costs are rising 15% YoY'],
        riskLevel: 'medium',
        finalRecommendation: 'Option B — pursue SEO for long-term compounding',
      }),
      model: 'claude-sonnet-5',
      usage: { input: 100, output: 200 },
    };
  };
}

beforeEach(async () => {
  TEST_DIR = mkdtempSync(join(tmpdir(), 'da-test-'));
  await rm(TEST_DIR, { recursive: true, force: true });
  await mkdir(TEST_DIR, { recursive: true });
});

afterEach(async () => {
  if (engine) await engine.shutdown();
  await rm(TEST_DIR, { recursive: true, force: true });
});

describe('DevilsAdvocateEngine', () => {
  describe('challenge() - trivial bypass', () => {
    it('bypasses AI call for short recommendations by default', async () => {
      engine = new DevilsAdvocateEngine({ dataDir: TEST_DIR, trivialThreshold: 50 }, { generate: makeMockGenerate() });
      await engine.init();
      const result = await engine.challenge('Buy more coffee');
      expect(result.wasChallenged).toBe(false);
      expect(result.optionA).toBe('Buy more coffee');
      expect(result.optionB).toBe('Buy more coffee');
      expect(mockGenerateCalls).toHaveLength(0);
    });

    it('forces AI call when forceAdvocate is true', async () => {
      engine = new DevilsAdvocateEngine({ dataDir: TEST_DIR, trivialThreshold: 50 }, { generate: makeMockGenerate() });
      await engine.init();
      const result = await engine.challenge('Buy more', undefined, { forceAdvocate: true });
      expect(mockGenerateCalls).toHaveLength(1);
      expect(result.wasChallenged).toBe(true);
    });

    it('forces AI call when recommendation exceeds threshold', async () => {
      engine = new DevilsAdvocateEngine({ dataDir: TEST_DIR, trivialThreshold: 50 }, { generate: makeMockGenerate() });
      await engine.init();
      const longRec = 'We should invest $50,000 in Facebook ads this quarter to boost acquisition by 30% based on last quarter performance.';
      const result = await engine.challenge(longRec);
      expect(mockGenerateCalls).toHaveLength(1);
      expect(result.wasChallenged).toBe(true);
    });
  });

  describe('challenge() - AI integration', () => {
    it('returns structured counter-arguments from AI', async () => {
      engine = new DevilsAdvocateEngine({ dataDir: TEST_DIR, trivialThreshold: 50 }, { generate: makeMockGenerate() });
      await engine.init();
      const result = await engine.challenge('Invest $50k in ads', 'Q4 budget planning', { forceAdvocate: true });
      expect(result.optionA).toContain('invest in ads');
      expect(result.optionB).toContain('organic SEO');
      expect(result.counterArguments).toHaveLength(3);
      expect(result.counterArguments[0]).toBeTruthy();
      expect(result.counterArguments[1]).toBeTruthy();
      expect(result.counterArguments[2]).toBeTruthy();
      expect(result.riskLevel).toBe('medium');
      expect(result.finalRecommendation).toContain('Option B');
      expect(result.wasChallenged).toBe(true);
    });

    it('stores decision record in engine', async () => {
      engine = new DevilsAdvocateEngine({ dataDir: TEST_DIR, trivialThreshold: 50 }, { generate: makeMockGenerate() });
      await engine.init();
      const result = await engine.challenge('Test decision', undefined, { forceAdvocate: true });
      const record = await engine.getDecision(result.id);
      expect(record).not.toBeNull();
      expect(record!.recommendation).toBe('Test decision');
      expect(record!.wasChallenged).toBe(true);
    });

    it('handles AI JSON parse failure gracefully', async () => {
      engine = new DevilsAdvocateEngine({ dataDir: TEST_DIR, trivialThreshold: 50 }, { generate: makeInvalidJsonMockGenerate() });
      await engine.init();
      const result = await engine.challenge('Invest $50k in ads', undefined, { forceAdvocate: true });
      expect(result.error).toBeTruthy();
      expect(result.wasChallenged).toBe(false);
      expect(mockGenerateCalls).toHaveLength(2);
    });

    it('handles AI call failure gracefully', async () => {
      engine = new DevilsAdvocateEngine({ dataDir: TEST_DIR, trivialThreshold: 50 }, { generate: makeFailingMockGenerate('AI rate limited') });
      await engine.init();
      const result = await engine.challenge('Invest $50k in ads', undefined, { forceAdvocate: true });
      expect(result.error).toBe('AI call failed after retry');
      expect(result.wasChallenged).toBe(false);
    });

    it('retries once on JSON parse failure', async () => {
      engine = new DevilsAdvocateEngine({ dataDir: TEST_DIR, trivialThreshold: 50 }, { generate: makeRetryMockGenerate() });
      await engine.init();
      const result = await engine.challenge('Invest $50k in ads', undefined, { forceAdvocate: true });
      expect(callCountForRetry).toBe(2);
      expect(result.wasChallenged).toBe(true);
    });
  });

  describe('getDecisions()', () => {
    it('returns empty list when no decisions exist', async () => {
      engine = new DevilsAdvocateEngine({ dataDir: TEST_DIR, trivialThreshold: 50 }, { generate: makeMockGenerate() });
      await engine.init();
      const { decisions, total } = await engine.getDecisions();
      expect(decisions).toHaveLength(0);
      expect(total).toBe(0);
    });

    it('returns stored decisions sorted by newest first', async () => {
      engine = new DevilsAdvocateEngine({ dataDir: TEST_DIR, trivialThreshold: 50 }, { generate: makeMockGenerate() });
      await engine.init();
      await engine.challenge('First decision', undefined, { forceAdvocate: true });
      // Wait a tick to ensure different timestamps
      await new Promise(r => setTimeout(r, 5));
      await engine.challenge('Second decision', undefined, { forceAdvocate: true });
      const { decisions, total } = await engine.getDecisions();
      expect(total).toBe(2);
      expect(decisions).toHaveLength(2);
      expect(decisions[0].recommendation).toBe('Second decision');
      expect(decisions[1].recommendation).toBe('First decision');
    });

    it('respects limit and offset', async () => {
      engine = new DevilsAdvocateEngine({ dataDir: TEST_DIR, trivialThreshold: 50 }, { generate: makeMockGenerate() });
      await engine.init();
      for (let i = 0; i < 10; i++) {
        await engine.challenge(`Decision ${i}`, undefined, { forceAdvocate: true });
      }
      const { decisions, total } = await engine.getDecisions({ limit: 3, offset: 0 });
      expect(decisions).toHaveLength(3);
      expect(total).toBe(10);
    });
  });

  describe('getStats()', () => {
    it('returns zeros for empty engine', async () => {
      engine = new DevilsAdvocateEngine({ dataDir: TEST_DIR, trivialThreshold: 50 }, { generate: makeMockGenerate() });
      await engine.init();
      const stats = await engine.getStats();
      expect(stats.totalDecisions).toBe(0);
      expect(stats.challengedCount).toBe(0);
      expect(stats.riskDistribution.low).toBe(0);
      expect(stats.riskDistribution.medium).toBe(0);
      expect(stats.riskDistribution.high).toBe(0);
      expect(stats.riskDistribution.critical).toBe(0);
    });

    it('returns accurate stats after decisions', async () => {
      engine = new DevilsAdvocateEngine({ dataDir: TEST_DIR, trivialThreshold: 50 }, { generate: makeMockGenerate() });
      await engine.init();
      await engine.challenge('First decision', undefined, { forceAdvocate: true });
      await engine.challenge('Short', undefined, { forceAdvocate: false });
      const stats = await engine.getStats();
      expect(stats.totalDecisions).toBe(2);
      expect(stats.challengedCount).toBe(1);
      expect(stats.riskDistribution.medium).toBe(1);
      expect(stats.riskDistribution.low).toBe(1);
    });
  });

  describe('persistence', () => {
    it('persists and reloads decisions across init/shutdown/init', async () => {
      engine = new DevilsAdvocateEngine({ dataDir: TEST_DIR, trivialThreshold: 50 }, { generate: makeMockGenerate() });
      await engine.init();
      const id1 = (await engine.challenge('Decision one', undefined, { forceAdvocate: true })).id;
      const id2 = (await engine.challenge('Decision two', undefined, { forceAdvocate: true })).id;
      await engine.flush();

      await engine.shutdown();
      const engine2 = new DevilsAdvocateEngine({ dataDir: TEST_DIR, trivialThreshold: 50 }, { generate: makeMockGenerate() });
      await engine2.init();

      const d1 = await engine2.getDecision(id1);
      const d2 = await engine2.getDecision(id2);
      expect(d1).not.toBeNull();
      expect(d1!.recommendation).toBe('Decision one');
      expect(d2).not.toBeNull();
      expect(d2!.recommendation).toBe('Decision two');
      const { total } = await engine2.getDecisions();
      expect(total).toBe(2);
      await engine2.shutdown();
    });

    it('handles corrupt JSONL lines gracefully', async () => {
      await writeFile(join(TEST_DIR, 'decisions.jsonl'), 'not json\n{"id": "bad"}\n', 'utf-8');
      const engine2 = new DevilsAdvocateEngine({ dataDir: TEST_DIR, trivialThreshold: 50 }, { generate: makeMockGenerate() });
      await engine2.init();
      const { total } = await engine2.getDecisions();
      expect(total).toBe(0);
      await engine2.shutdown();
    });
  });

  describe('edge cases', () => {
    it('handles concurrent challenge calls', async () => {
      engine = new DevilsAdvocateEngine({ dataDir: TEST_DIR, trivialThreshold: 50 }, { generate: makeMockGenerate() });
      await engine.init();
      const promises = Array.from({ length: 5 }, (_, i) =>
        engine.challenge(`Concurrent decision ${i}`, undefined, { forceAdvocate: true }),
      );
      const results = await Promise.all(promises);
      expect(results).toHaveLength(5);
      expect(results.every(r => r.id)).toBe(true);
      const { total } = await engine.getDecisions();
      expect(total).toBe(5);
    });

    it('handles very long recommendations', async () => {
      engine = new DevilsAdvocateEngine({ dataDir: TEST_DIR, trivialThreshold: 50 }, { generate: makeMockGenerate() });
      await engine.init();
      const longRec = 'A'.repeat(10000);
      const result = await engine.challenge(longRec, undefined, { forceAdvocate: true });
      expect(result.wasChallenged).toBe(true);
    });

    it('generates unique IDs for each decision', async () => {
      engine = new DevilsAdvocateEngine({ dataDir: TEST_DIR, trivialThreshold: 50 }, { generate: makeMockGenerate() });
      await engine.init();
      const r1 = await engine.challenge('Decision A', undefined, { forceAdvocate: true });
      const r2 = await engine.challenge('Decision B', undefined, { forceAdvocate: true });
      expect(r1.id).not.toBe(r2.id);
    });
  });
});

describe('DevilsAdvocateConfig', () => {
  it('uses default config values', () => {
    const e = new DevilsAdvocateEngine();
    expect(e).toBeTruthy();
  });

  it('accepts custom config', () => {
    const e = new DevilsAdvocateEngine({ trivialThreshold: 100, maxDecisions: 5000 });
    expect(e).toBeTruthy();
  });
});
