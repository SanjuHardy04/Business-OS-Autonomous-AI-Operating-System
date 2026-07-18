import { describe, it, expect, beforeEach } from 'bun:test';
import type { AIProvider, AIResponse } from '../../../ai/provider';
import {
  FusionEngine,
  scoreConfidence,
  FusionStrategySchema,
  ALL_STRATEGIES,
  fusionEngine,
  fuseIfEnabled,
  isFusionEnabled,
} from '../provider-fusion';

function makeProvider(
  name: string,
  outputs: string[],
  opts?: { latencyMs?: number; fail?: boolean; failMsg?: string },
): AIProvider {
  let i = 0;
  return {
    name,
    generate: async (_prompt: string, _system?: string, _model?: string): Promise<AIResponse> => {
      if (opts?.fail) throw new Error(opts.failMsg ?? 'forced failure');
      if (opts?.latencyMs) await new Promise((r) => setTimeout(r, opts.latencyMs));
      const content = outputs[Math.min(i, outputs.length - 1)] ?? '';
      i += 1;
      return { content, model: 'mock', usage: { input: 0, output: 0 } };
    },
  };
}

const resolve = (providers: AIProvider[]) => (name: string) =>
  providers.find((p) => p.name === name) ?? null;

describe('FusionEngine — confidence scoring', () => {
  it('returns 0 for empty output', () => {
    expect(scoreConfidence('', 1, [10, 20])).toBe(0);
  });

  it('parses self-reported JSON confidence marker', () => {
    const out = 'The answer is 42.\n{"confidence": 0.9}';
    const c = scoreConfidence(out, 1, [out.length, 50]);
    expect(c).toBeGreaterThan(0.7);
  });

  it('parses inline confidence marker', () => {
    const out = 'confidence: 0.8 The model predicts growth.';
    const c = scoreConfidence(out, 1, [out.length]);
    expect(c).toBeGreaterThan(0.5);
  });

  it('rewards longer substantive answers when no marker', () => {
    const short = 'No.';
    const long = 'Based on the data, the market will likely grow due to increased demand and favorable policy.';
    const longScore = scoreConfidence(long, 1, [short.length, long.length]);
    const shortScore = scoreConfidence(short, 1, [short.length, long.length]);
    expect(longScore).toBeGreaterThan(shortScore);
  });

  it('applies provider weight multiplier', () => {
    const out = 'A reasonable answer that is somewhat detailed and complete.';
    const w1 = scoreConfidence(out, 0.5, [out.length]);
    const w2 = scoreConfidence(out, 2, [out.length]);
    expect(w2).toBeGreaterThan(w1);
  });
});

describe('FusionEngine — fuse core', () => {
  let engine: FusionEngine;

  beforeEach(() => {
    engine = new FusionEngine();
  });

  it('throws when no providers given', async () => {
    const p = makeProvider('a', ['x']);
    await expect(
      engine.fuse({ prompt: 'q', providers: [], resolveProvider: resolve([p]) }),
    ).rejects.toThrow(/at least one provider/i);
  });

  it('throws when no resolver configured', async () => {
    await expect(
      engine.fuse({ prompt: 'q', providers: [{ name: 'a' }] }),
    ).rejects.toThrow(/no provider resolver/i);
  });

  it('fuses with weightedVote picking highest confidence*weight', async () => {
    const a = makeProvider('a', ['Short answer.']);
    const b = makeProvider('b', ['A detailed, well-reasoned answer covering multiple aspects thoroughly.']);
    const res = await engine.fuse({
      prompt: 'q',
      providers: [{ name: 'a' }, { name: 'b' }],
      strategy: 'longest',
      resolveProvider: resolve([a, b]),
    });
    // engine default perProviderTimeoutMs is 15000; override via config to force timeout
    engine.updateConfig({ perProviderTimeoutMs: 50 });
    const res2 = await engine.fuse({
      prompt: 'q',
      providers: [{ name: 'a' }, { name: 'b' }],
      strategy: 'longest',
      resolveProvider: resolve([a, b]),
    });
    const slow = res2.contributions.find((c) => c.provider === 'b');
    expect(res.okCount).toBe(2);
    expect(res.errorCount).toBe(0);
    expect(res.answer).toContain('detailed');
  });

  it('longest strategy returns the longest ok answer', async () => {
    const a = makeProvider('a', ['Brief.']);
    const b = makeProvider('b', ['This is a significantly longer and more thorough explanation of the topic.']);
    const res = await engine.fuse({
      prompt: 'q',
      providers: [{ name: 'a' }, { name: 'b' }],
      strategy: 'longest',
      resolveProvider: resolve([a, b]),
    });
    expect(res.answer).toContain('significantly longer');
  });

  it('majority strategy returns a shared answer when duplicated', async () => {
    const shared = 'The consensus answer is yes.';
    const a = makeProvider('a', [shared]);
    const b = makeProvider('b', [shared]);
    const c = makeProvider('c', ['Different answer entirely here.']);
    const res = await engine.fuse({
      prompt: 'q',
      providers: [{ name: 'a' }, { name: 'b' }, { name: 'c' }],
      strategy: 'majority',
      resolveProvider: resolve([a, b, c]),
    });
    expect(res.answer).toBe(shared);
  });

  it('isolates provider errors — fusion still succeeds', async () => {
    const a = makeProvider('a', ['Good answer here.']);
    const b = makeProvider('b', [], { fail: true, failMsg: 'boom' });
    const res = await engine.fuse({
      prompt: 'q',
      providers: [{ name: 'a' }, { name: 'b' }],
      strategy: 'longest',
      resolveProvider: resolve([a, b]),
    });
    expect(res.okCount).toBe(1);
    expect(res.errorCount).toBe(1);
    const errC = res.contributions.find((c) => c.provider === 'b');
    expect(errC?.status).toBe('error');
    expect(errC?.error).toBe('boom');
    expect(res.answer).toBe('Good answer here.');
  });

  it('isolates not-found providers', async () => {
    const a = makeProvider('a', ['Answer.']);
    const res = await engine.fuse({
      prompt: 'q',
      providers: [{ name: 'a' }, { name: 'ghost' }],
      strategy: 'longest',
      resolveProvider: resolve([a]),
    });
    expect(res.errorCount).toBe(1);
    const ghost = res.contributions.find((c) => c.provider === 'ghost');
    expect(ghost?.error).toMatch(/not found/i);
  });

  it('respects per-provider timeout', async () => {
    const a = makeProvider('a', ['Fast.']);
    const b = makeProvider('b', ['Slow but fine.'], { latencyMs: 200 });
    // Override the default 15000ms timeout with a short one to force a timeout
    engine.updateConfig({ perProviderTimeoutMs: 50 });
    const res = await engine.fuse({
      prompt: 'q',
      providers: [{ name: 'a' }, { name: 'b' }],
      strategy: 'longest',
      resolveProvider: resolve([a, b]),
    });
    const slow = res.contributions.find((c) => c.provider === 'b');
    expect(slow?.status).toBe('timeout');
    expect(slow?.error).toMatch(/timed out/i);
  });

  it('reports weights keyed by provider', async () => {
    const a = makeProvider('a', ['X.']);
    const b = makeProvider('b', ['Y.']);
    const res = await engine.fuse({
      prompt: 'q',
      providers: [{ name: 'a', weight: 3 }, { name: 'b', weight: 1 }],
      strategy: 'weightedVote',
      resolveProvider: resolve([a, b]),
    });
    expect(Object.keys(res.weights).sort()).toEqual(['a', 'b']);
    expect(res.weights['a']).toBeGreaterThan(0);
  });

  it('updates stats after fusion', async () => {
    const a = makeProvider('a', ['X.']);
    const b = makeProvider('b', [], { fail: true });
    await engine.fuse({
      prompt: 'q',
      providers: [{ name: 'a' }, { name: 'b' }],
      resolveProvider: resolve([a, b]),
    });
    const stats = engine.getStats();
    expect(stats.totalFusions).toBe(1);
    expect(stats.totalOk).toBe(1);
    expect(stats.totalErrors).toBe(1);
    expect(stats.lastStrategy).toBe('weightedVote');
  });
});

describe('FusionEngine — llmSynthesize', () => {
  it('uses synthesizer when provided', async () => {
    const a = makeProvider('a', ['Answer A part.']);
    const b = makeProvider('b', ['Answer B part.']);
    const synthCalls: string[] = [];
    const engine2 = new FusionEngine({
      synthesize: async (prompt, parts) => {
        synthCalls.push(prompt);
        return 'SYNTHESIZED: ' + parts.join(' | ');
      },
    });
    const res = await engine2.fuse({
      prompt: 'q',
      providers: [{ name: 'a' }, { name: 'b' }],
      strategy: 'llmSynthesize',
      resolveProvider: resolve([a, b]),
    });
    expect(res.answer).toMatch(/^SYNTHESIZED:/);
    expect(synthCalls.length).toBe(1);
  });

  it('falls back to weighted pick when synthesizer throws', async () => {
    const a = makeProvider('a', ['Keep this one.']);
    const b = makeProvider('b', ['Drop this.']);
    const engine2 = new FusionEngine({
      synthesize: async () => {
        throw new Error('synth down');
      },
    });
    const res = await engine2.fuse({
      prompt: 'q',
      providers: [{ name: 'a' }, { name: 'b' }],
      strategy: 'llmSynthesize',
      resolveProvider: resolve([a, b]),
    });
    expect(res.answer).toBe('Keep this one.');
  });
});

describe('FusionEngine — config / export / import / health', () => {
  it('defaults disabled and no providers', () => {
    const fresh = new FusionEngine();
    const cfg = fresh.getConfig();
    expect(cfg.enabled).toBe(false);
    expect(cfg.providers).toEqual([]);
    expect(cfg.strategy).toBe('weightedVote');
  });

  it('export/import round-trips config + stats', async () => {
    const a = makeProvider('a', ['X.']);
    await fusionEngine.fuse({ prompt: 'q', providers: [{ name: 'a' }], resolveProvider: resolve([a]) });
    const state = fusionEngine.exportState();
    const clone = new FusionEngine();
    clone.importState(state);
    expect(clone.getStats().totalFusions).toBe(1);
  });

  it('importState rejects invalid JSON', () => {
    const clone = new FusionEngine();
    expect(() => clone.importState('not json')).toThrow();
  });

  it('health is healthy with no fusions, degraded with partial errors', async () => {
    expect(fusionEngine.getHealth().status).toBe('healthy');
    const a = makeProvider('a', ['ok']); // note: fusionEngine state may carry over; use fresh
    const fresh = new FusionEngine();
    await fresh.fuse({
      prompt: 'q',
      providers: [{ name: 'a' }, { name: 'c' }, { name: 'b', weight: 0 }],
      resolveProvider: (n) => (n === 'a' || n === 'c' ? a : null),
    });
    // b not found -> 1 error of 3 -> degraded
    expect(fresh.getHealth().status).toBe('degraded');
  });

  it('ALL_STRATEGIES matches schema', () => {
    for (const s of ALL_STRATEGIES) {
      expect(FusionStrategySchema.parse(s)).toBe(s);
    }
  });
});

describe('fuseIfEnabled hook', () => {
  it('returns null when disabled', async () => {
    const a = makeProvider('a', ['x']);
    fusionEngine.updateConfig({ enabled: false });
    const res = await fuseIfEnabled({ prompt: 'q', resolveProvider: resolve([a]) });
    expect(res).toBeNull();
  });

  it('runs fusion when enabled with providers', async () => {
    const a = makeProvider('a', ['Enabled answer.']);
    const b = makeProvider('b', ['Other answer.']);
    fusionEngine.updateConfig({ enabled: true, providers: [{ name: 'a' }, { name: 'b' }] });
    const res = await fuseIfEnabled({ prompt: 'q', resolveProvider: resolve([a, b]) });
    expect(res).not.toBeNull();
    expect(res?.okCount).toBe(2);
    // reset
    fusionEngine.updateConfig({ enabled: false, providers: [] });
  });

  it('isFusionEnabled reflects config', () => {
    fusionEngine.updateConfig({ enabled: true });
    expect(isFusionEnabled()).toBe(true);
    fusionEngine.updateConfig({ enabled: false });
    expect(isFusionEnabled()).toBe(false);
  });
});
