import { describe, it, expect, beforeEach } from 'bun:test';
import {
  AgenticCache,
  CacheConfigSchema,
  CacheEntrySchema,
  CacheSetInputSchema,
  agenticCache,
} from '../agentic-cache';

describe('CacheConfigSchema', () => {
  it('parses valid config with defaults', () => {
    const cfg = CacheConfigSchema.parse({});
    expect(cfg.maxEntries).toBe(1000);
    expect(cfg.defaultTtlMs).toBe(300000);
    expect(cfg.cleanupIntervalMs).toBe(60000);
    expect(cfg.maxEntrySizeBytes).toBe(1048576);
  });

  it('accepts custom config', () => {
    const cfg = CacheConfigSchema.parse({ maxEntries: 100, defaultTtlMs: 60000 });
    expect(cfg.maxEntries).toBe(100);
    expect(cfg.defaultTtlMs).toBe(60000);
  });
});

describe('CacheSetInputSchema', () => {
  it('validates a minimal set input', () => {
    const input = CacheSetInputSchema.parse({ key: 'test', value: 'hello' });
    expect(input.key).toBe('test');
    expect(input.value).toBe('hello');
    expect(input.category).toBe('other');
  });

  it('rejects empty key', () => {
    expect(() => CacheSetInputSchema.parse({ key: '', value: 'x' })).toThrow();
  });
});

describe('AgenticCache — set and get', () => {
  let cache: AgenticCache;

  beforeEach(() => {
    cache = new AgenticCache({ maxEntries: 100, defaultTtlMs: 300000 });
  });

  it('stores and retrieves a value', () => {
    cache.set({ key: 'my-key', value: { data: 42 } });
    const result = cache.get('my-key');
    expect(result.hit).toBe(true);
    expect(result.entry!.value).toEqual({ data: 42 });
  });

  it('returns miss for non-existent key', () => {
    const result = cache.get('nonexistent');
    expect(result.hit).toBe(false);
    expect(result.entry).toBeUndefined();
  });

  it('overwrites existing entry', () => {
    cache.set({ key: 'k', value: 'v1' });
    cache.set({ key: 'k', value: 'v2' });
    expect(cache.get('k').entry!.value).toBe('v2');
  });

  it('tracks access count', () => {
    cache.set({ key: 'k', value: 'v' });
    cache.get('k');
    cache.get('k');
    const result = cache.get('k');
    expect(result.entry!.accessCount).toBe(3);
  });

  it('has returns true for existing keys', () => {
    cache.set({ key: 'k', value: 'v' });
    expect(cache.has('k')).toBe(true);
  });

  it('has returns false for missing keys', () => {
    expect(cache.has('nope')).toBe(false);
  });

  it('delete removes the entry', () => {
    cache.set({ key: 'k', value: 'v' });
    expect(cache.delete('k')).toBe(true);
    expect(cache.has('k')).toBe(false);
  });

  it('delete returns false for non-existent', () => {
    expect(cache.delete('nope')).toBe(false);
  });

  it('clear removes all entries', () => {
    cache.set({ key: 'a', value: 1 });
    cache.set({ key: 'b', value: 2 });
    cache.clear();
    expect(cache.has('a')).toBe(false);
    expect(cache.has('b')).toBe(false);
    expect(cache.getStats().size).toBe(0);
  });

  it('stores with category and agentId', () => {
    cache.set({ key: 'k', value: 'v', category: 'tool_result', agentId: 'agent-1' });
    const entry = cache.get('k').entry!;
    expect(entry.category).toBe('tool_result');
    expect(entry.agentId).toBe('agent-1');
  });
});

describe('AgenticCache — TTL expiry', () => {
  it('evicts expired entries on get', async () => {
    const cache = new AgenticCache({ defaultTtlMs: 1 });
    cache.set({ key: 'k', value: 'v' });
    await new Promise(r => setTimeout(r, 10));
    expect(cache.has('k')).toBe(false);
  });

  it('evictExpired removes all stale entries', async () => {
    const cache = new AgenticCache({ defaultTtlMs: 1 });
    cache.set({ key: 'stale', value: 1 });
    cache.set({ key: 'fresh', value: 2, ttlMs: 60000 });
    await new Promise(r => setTimeout(r, 10));
    const count = cache.evictExpired();
    expect(cache.has('stale')).toBe(false);
    expect(cache.has('fresh')).toBe(true);
  });
});

describe('AgenticCache — LRU eviction', () => {
  it('evicts oldest entry when at capacity', () => {
    const cache = new AgenticCache({ maxEntries: 3 });
    cache.set({ key: 'a', value: 1 });
    cache.set({ key: 'b', value: 2 });
    cache.set({ key: 'c', value: 3 });
    cache.set({ key: 'd', value: 4 }); // should evict 'a'
    expect(cache.has('a')).toBe(false);
    expect(cache.has('b')).toBe(true);
    expect(cache.has('c')).toBe(true);
    expect(cache.has('d')).toBe(true);
  });

  it('touching an entry prevents its eviction', () => {
    const cache = new AgenticCache({ maxEntries: 3 });
    cache.set({ key: 'a', value: 1 });
    cache.set({ key: 'b', value: 2 });
    cache.set({ key: 'c', value: 3 });
    cache.get('a'); // touch 'a'
    cache.set({ key: 'd', value: 4 });
    // 'b' should be evicted (not 'a')
    expect(cache.has('a')).toBe(true);
    expect(cache.has('b')).toBe(false);
  });
});

describe('AgenticCache — filtering', () => {
  let cache: AgenticCache;

  beforeEach(() => {
    cache = new AgenticCache({ maxEntries: 100 });
    cache.set({ key: 'tr-1', value: 'result', category: 'tool_result', agentId: 'a1' });
    cache.set({ key: 'llm-1', value: 'response', category: 'llm_response', agentId: 'a1' });
    cache.set({ key: 'tr-2', value: 'result2', category: 'tool_result', agentId: 'a2' });
    cache.set({ key: 'reason-1', value: 'think', category: 'reasoning', agentId: 'a2' });
  });

  it('getByCategory returns matching entries', () => {
    const results = cache.getByCategory('tool_result');
    expect(results.length).toBe(2);
  });

  it('getByCategory returns empty for unmatched category', () => {
    expect(cache.getByCategory('other').length).toBe(0);
  });

  it('getByAgent returns matching entries', () => {
    const entries = cache.getByAgent('a1');
    expect(entries.length).toBe(2);
  });

  it('clearByCategory removes matching entries', () => {
    const count = cache.clearByCategory('tool_result');
    expect(count).toBe(2);
    expect(cache.has('tr-1')).toBe(false);
    expect(cache.has('llm-1')).toBe(true);
  });

  it('clearByAgent removes matching entries', () => {
    const count = cache.clearByAgent('a2');
    expect(count).toBe(2);
    expect(cache.has('tr-2')).toBe(false);
    expect(cache.has('reason-1')).toBe(false);
    expect(cache.has('tr-1')).toBe(true);
  });

  it('findSimilar matches partial keys', () => {
    const results = cache.findSimilar('tr-');
    expect(results.length).toBe(2);
  });
});

describe('AgenticCache — stats and health', () => {
  let cache: AgenticCache;

  beforeEach(() => {
    cache = new AgenticCache({ maxEntries: 10, defaultTtlMs: 60000 });
  });

  it('getStats returns initial empty stats', () => {
    const stats = cache.getStats();
    expect(stats.size).toBe(0);
    expect(stats.hits).toBe(0);
    expect(stats.misses).toBe(0);
    expect(stats.hitRate).toBe(0);
  });

  it('getStats tracks hits and misses', () => {
    cache.set({ key: 'k', value: 'v' });
    cache.get('k');
    cache.get('k');
    cache.get('missing');
    const stats = cache.getStats();
    expect(stats.hits).toBe(2);
    expect(stats.misses).toBe(1);
    expect(stats.hitRate).toBeCloseTo(2 / 3, 2);
  });

  it('getStats tracks evictions', () => {
    const small = new AgenticCache({ maxEntries: 1 });
    small.set({ key: 'a', value: 1 });
    small.set({ key: 'b', value: 2 });
    const stats = small.getStats();
    expect(stats.evictions).toBe(1);
  });

  it('getStats tracks entriesByCategory', () => {
    cache.set({ key: 'k', value: 'v', category: 'llm_response' });
    const stats = cache.getStats();
    expect(stats.entriesByCategory['llm_response']).toBe(1);
  });

  it('getHealth returns healthy by default', () => {
    cache.set({ key: 'k', value: 'v' });
    cache.get('k');
    const health = cache.getHealth();
    expect(health.status).toBe('healthy');
  });

  it('getHealth returns degraded with low hit rate', () => {
    cache.get('a');
    cache.get('b');
    cache.get('c');
    cache.set({ key: 'k', value: 'v' });
    const health = cache.getHealth();
    expect(health.status).toBe('degraded');
  });
});

describe('AgenticCache — export and import', () => {
  it('exportData returns serializable state', () => {
    const cache = new AgenticCache({ maxEntries: 100 });
    cache.set({ key: 'k', value: { msg: 'hello' }, category: 'tool_result' });
    cache.get('k');
    const data = cache.exportData();
    expect(data.entries.length).toBe(1);
    expect(data.entries[0].key).toBe('k');
    expect(data.entries[0].value).toEqual({ msg: 'hello' });
    expect(data.hits).toBe(1);
  });

  it('importData restores state', () => {
    const src = new AgenticCache({ maxEntries: 100 });
    src.set({ key: 'imported', value: 99 });
    const data = src.exportData();

    const dst = new AgenticCache({ maxEntries: 100 });
    const count = dst.importData(data);
    expect(count).toBe(1);
    expect(dst.has('imported')).toBe(true);
    expect(dst.get('imported').entry!.value).toBe(99);
  });

  it('importData skips duplicates', () => {
    const dst = new AgenticCache({ maxEntries: 100 });
    dst.set({ key: 'dup', value: 1 });

    const src = new AgenticCache({ maxEntries: 100 });
    src.set({ key: 'dup', value: 2 });
    const count = dst.importData(src.exportData());
    expect(count).toBe(0);
    expect(dst.get('dup').entry!.value).toBe(1);
  });
});

describe('AgenticCache — config', () => {
  it('updateConfig changes config', () => {
    const cache = new AgenticCache({ maxEntries: 100 });
    cache.updateConfig({ maxEntries: 200, defaultTtlMs: 60000 });
    const cfg = cache.getConfig();
    expect(cfg.maxEntries).toBe(200);
    expect(cfg.defaultTtlMs).toBe(60000);
  });

  it('getId returns a non-empty id', () => {
    const cache = new AgenticCache();
    expect(cache.getId().length).toBeGreaterThan(0);
  });
});

describe('AgenticCache — cleanup timer', () => {
  it('startCleanup and stopCleanup do not throw', () => {
    const cache = new AgenticCache({ cleanupIntervalMs: 100 });
    cache.startCleanup();
    cache.startCleanup(); // should be no-op
    cache.stopCleanup();
    cache.stopCleanup(); // should be no-op
  });
});

describe('AgenticCache — singleton', () => {
  it('agenticCache is an AgenticCache instance', () => {
    expect(agenticCache).toBeInstanceOf(AgenticCache);
  });
});
