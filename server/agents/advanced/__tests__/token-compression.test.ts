import { describe, it, expect, beforeEach } from 'bun:test';
import { TokenCompressor, estimateTokens } from '../token-compression';

const PARA =
  'Please note that the quarterly sales report indicates revenue growth across all regions and it should be noted that costs remained flat during the period.';
const VERBOSE_PROMPT = [
  ...Array(6).fill(PARA),
  ...Array.from({ length: 20 }, (_, i) => `- item number ${i} with supporting detail`),
  'It should be noted that the summary above is comprehensive.',
  'Please note that no further action is required at this time.',
].join('\n');

describe('TokenCompressor — normalizeWhitespace', () => {
  it('BEST: collapses multiple spaces and trims', () => {
    const c = new TokenCompressor({ strategies: ['normalizeWhitespace'] });
    const r = c.compress('  hello    world  .  ');
    expect(r.compressed).toBe('hello world.');
    expect(r.tokensSaved).toBeGreaterThan(0);
    expect(r.changed).toBe(true);
  });

  it('EDGE: empty string returns unchanged with zero tokens', () => {
    const c = new TokenCompressor({ strategies: ['normalizeWhitespace'] });
    const r = c.compress('');
    expect(r.compressed).toBe('');
    expect(r.originalTokens).toBe(0);
    expect(r.changed).toBe(false);
  });

  it('WORST: single space needs no change', () => {
    const c = new TokenCompressor({ strategies: ['normalizeWhitespace'] });
    const r = c.compress('hello world');
    expect(r.changed).toBe(false);
    expect(r.tokensSaved).toBe(0);
  });
});

describe('TokenCompressor — dedupeRepeatedBlocks', () => {
  it('BEST: collapses 4 identical lines into one with [x4]', () => {
    const c = new TokenCompressor({ strategies: ['dedupeRepeatedBlocks'] });
    const line = 'The quick brown fox jumps over the lazy dog and then runs away.';
    const r = c.compress([line, line, line, line, 'unique tail line'].join('\n'));
    expect(r.compressed).toContain('[x4]');
    expect(r.compressed).toContain('unique tail line');
    expect(r.tokensSaved).toBeGreaterThan(0);
    expect(r.changed).toBe(true);
  });

  it('EDGE: exactly 2 identical lines are NOT deduped (need >=3)', () => {
    const c = new TokenCompressor({ strategies: ['dedupeRepeatedBlocks'] });
    const r = c.compress('a\na\nb');
    expect(r.compressed).toBe('a\na\nb');
    expect(r.changed).toBe(false);
  });

  it('WORST: blank lines are not treated as repeatable', () => {
    const c = new TokenCompressor({ strategies: ['dedupeRepeatedBlocks'] });
    const r = c.compress('\n\n\n');
    expect(r.changed).toBe(false);
  });
});

describe('TokenCompressor — trimVerboseLists', () => {
  it('BEST: truncates a 12-item list to cap with [+N more items]', () => {
    const c = new TokenCompressor({ strategies: ['trimVerboseLists'], verboseListCap: 8 });
    const list = Array.from({ length: 12 }, (_, i) => `- item number ${i}`).join('\n');
    const r = c.compress(list);
    expect(r.compressed).toContain('[+4 more items]');
    expect(r.tokensSaved).toBeGreaterThan(0);
  });

  it('EDGE: list exactly at cap is not truncated', () => {
    const c = new TokenCompressor({ strategies: ['trimVerboseLists'], verboseListCap: 8 });
    const list = Array.from({ length: 8 }, (_, i) => `- item ${i}`).join('\n');
    const r = c.compress(list);
    expect(r.compressed).not.toContain('more items');
  });
});

describe('TokenCompressor — redundantPhraseFold', () => {
  it('BEST: removes filler phrases', () => {
    const c = new TokenCompressor({ strategies: ['redundantPhraseFold'] });
    const r = c.compress(
      'Please note that the team will utilize the new pipeline to process the request and return the result to the caller.',
    );
    expect(r.compressed).not.toContain('Please note that');
    expect(r.compressed).not.toContain('it should be noted that');
    expect(r.compressed.toLowerCase()).toContain('use');
    expect(r.tokensSaved).toBeGreaterThan(0);
  });

  it('WORST: no filler leaves text unchanged', () => {
    const c = new TokenCompressor({ strategies: ['redundantPhraseFold'] });
    const r = c.compress('The cat sat on the mat.');
    expect(r.changed).toBe(false);
  });
});

describe('TokenCompressor — orchestration', () => {
  it('BEST: full pipeline compresses the verbose prompt >=30%', () => {
    const c = new TokenCompressor();
    const r = c.compress(VERBOSE_PROMPT);
    expect(r.ratio).toBeLessThanOrEqual(0.7);
    expect(r.appliedStrategies.length).toBeGreaterThan(0);
    expect(r.changed).toBe(true);
  });

  it('WORST: disabled config returns original unchanged', () => {
    const c = new TokenCompressor({ enabled: false });
    const r = c.compress(VERBOSE_PROMPT);
    expect(r.compressed).toBe(VERBOSE_PROMPT);
    expect(r.changed).toBe(false);
    expect(r.tokensSaved).toBe(0);
  });

  it('GUARD: maxCompression prevents over-aggressive compression of SHORT prompts', () => {
    const c = new TokenCompressor({ maxCompression: 0.05 });
    // A short prompt that is almost entirely redundant filler (< 50 tokens).
    const filler = 'Please note that '.repeat(3);
    const r = c.compress(filler);
    // Would compress far beyond 5%, so the small-input guard reverts.
    expect(r.changed).toBe(false);
  });

  it('EDGE: null/undefined input is coerced to empty', () => {
    const c = new TokenCompressor();
    const r = c.compress(undefined as unknown as string);
    expect(r.compressed).toBe('');
    expect(r.originalTokens).toBe(0);
  });
});

describe('TokenCompressor — stats / health / export / import', () => {
  let c: TokenCompressor;
  beforeEach(() => {
    c = new TokenCompressor();
  });

  it('BEST: stats accumulate across compressions', () => {
    c.compress('hello    world');
    c.compress('a\nb\nb\nb\nb\nc');
    const stats = c.getStats();
    expect(stats.totalCompressions).toBe(2);
    expect(stats.totalTokensSaved).toBeGreaterThan(0);
    expect(stats.avgRatio).toBeLessThanOrEqual(1);
  });

  it('BEST: health reports healthy for good compression', () => {
    c.compress(VERBOSE_PROMPT);
    expect(c.getHealth().status).toBe('healthy');
  });

  it('EDGE: no compressions yet → critical/lastRatio 1', () => {
    expect(c.getHealth().status).toBe('critical');
    expect(c.getHealth().avgRatio).toBe(1);
  });

  it('BEST: export → import round-trips state', () => {
    c.compress(VERBOSE_PROMPT);
    const state = c.exportState();
    const c2 = new TokenCompressor();
    c2.importState(state);
    expect(c2.getStats().totalCompressions).toBe(c.getStats().totalCompressions);
  });

  it('WORST: import rejects invalid JSON', () => {
    expect(() => c.importState('not json')).toThrow();
  });

  it('BEST: reset clears stats', () => {
    c.compress('hello    world');
    c.reset();
    expect(c.getStats().totalCompressions).toBe(0);
  });
});

describe('estimateTokens', () => {
  it('EDGE: empty string → 0', () => {
    expect(estimateTokens('')).toBe(0);
  });
  it('BEST: non-empty scales with length / 4', () => {
    expect(estimateTokens('abcd')).toBe(1);
    expect(estimateTokens('a'.repeat(40))).toBe(10);
  });
  it('EDGE: very short non-empty → minimum 1', () => {
    expect(estimateTokens('a')).toBe(1);
  });
});
