import { describe, test, expect } from 'bun:test';
import { resolveConfig, DEFAULT_MAX_DEPTH, DEFAULT_SPAWN_TIMEOUT_MS, DEFAULT_ORPHAN_TTL_MS } from '../config';

describe('SubagentConfig', () => {
  test('resolveConfig returns defaults when no override given', () => {
    const cfg = resolveConfig();
    expect(cfg.maxDepth).toBe(DEFAULT_MAX_DEPTH);
    expect(cfg.spawnTimeoutMs).toBe(DEFAULT_SPAWN_TIMEOUT_MS);
    expect(cfg.orphanTtlMs).toBe(DEFAULT_ORPHAN_TTL_MS);
    expect(cfg.allowNestedSpawn).toBe(false);
  });

  test('resolveConfig merges overrides', () => {
    const cfg = resolveConfig({ maxDepth: 5, allowNestedSpawn: true });
    expect(cfg.maxDepth).toBe(5);
    expect(cfg.spawnTimeoutMs).toBe(DEFAULT_SPAWN_TIMEOUT_MS);
    expect(cfg.allowNestedSpawn).toBe(true);
  });

  test('resolveConfig handles partial overrides', () => {
    const cfg = resolveConfig({ spawnTimeoutMs: 10_000 });
    expect(cfg.maxDepth).toBe(DEFAULT_MAX_DEPTH);
    expect(cfg.spawnTimeoutMs).toBe(10_000);
    expect(cfg.orphanTtlMs).toBe(DEFAULT_ORPHAN_TTL_MS);
  });
});
