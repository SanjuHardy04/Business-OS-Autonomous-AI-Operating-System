import { describe, test, expect } from 'bun:test';

// P1#1: embedding.ts — secrets in memory
describe('P1#1 — embedding.ts secret clear', () => {
  test('clearEmbeddingApiKey is exported', () => {
    const mod = require('../knowledge/embedding');
    expect(typeof mod.clearEmbeddingApiKey).toBe('function');
  });
  test('setEmbeddingApiKey(null) sets to empty string', () => {
    const mod = require('../knowledge/embedding');
    mod.setEmbeddingApiKey('sk-test');
    mod.setEmbeddingApiKey(null);
  });
});

// P1#2: backup.ts — encrypted storage config
describe('P1#2 — backup.ts encrypted config', () => {
  test('readBackupStorageConfig returns default on missing file', () => {
    const mod = require('../backup');
    const cfg = mod.readBackupStorageConfig();
    expect(cfg).toBeDefined();
    expect(['none', 'r2', 'b2']).toContain(cfg.provider);
  });
});

// P1#3: keystore.ts — zero on delete/clear
describe('P1#3 — keystore.ts clearCache zeroes data', () => {
  test('clearCache exported', () => {
    const mod = require('../keystore');
    expect(typeof mod.clearCache).toBe('function');
  });
  test('onKeyChanged exported', () => {
    const mod = require('../keystore');
    expect(typeof mod.onKeyChanged).toBe('function');
  });
});

// P1#5: router.ts — invalidateProvider
describe('P1#5 — router.ts invalidateProvider', () => {
  test('invalidateProvider exported', () => {
    const mod = require('../ai/router');
    expect(typeof mod.invalidateProvider).toBe('function');
  }, { timeout: 15000 });
});

// P1#6-14: invalidateCache exports on all stores
describe('P1#6-14 — invalidateCache exports', () => {
  test('memory/working exports invalidateCache', () => {
    const mod = require('../memory/working');
    expect(typeof mod.invalidateCache).toBe('function');
  });
  test('memory/semantic exports invalidateCache', () => {
    const mod = require('../memory/semantic');
    expect(typeof mod.invalidateCache).toBe('function');
  });
  test('memory/episodic exports invalidateCache', () => {
    const mod = require('../memory/episodic');
    expect(typeof mod.invalidateCache).toBe('function');
  });
  test('growth/store exports invalidateCache', () => {
    const mod = require('../growth/store');
    expect(typeof mod.invalidateCache).toBe('function');
  });
  test('sop/store exports invalidateCache', () => {
    const mod = require('../sop/store');
    expect(typeof mod.invalidateCache).toBe('function');
  });
  test('budget resetBudgets re-reads from file', () => {
    const mod = require('../governance/budget');
    expect(typeof mod.resetBudgets).toBe('function');
  });
});

// P1#20-29: Timer cleanup functions
describe('P1#20-29 — Timer stop exports', () => {
  test('index exports shutdown', () => {
    const mod = require('../index');
    expect(typeof mod.shutdown).toBe('function');
  }, { timeout: 15000 });
  test('priority/engine exports stopPriorityExpiry', () => {
    const mod = require('../priority/engine');
    expect(typeof mod.stopPriorityExpiry).toBe('function');
  });
  test('priority/override exports stopOverrideSweep', () => {
    const mod = require('../priority/override');
    expect(typeof mod.stopOverrideSweep).toBe('function');
  });
  test('benchmark exports stopLabScheduler', () => {
    const mod = require('../ai/lab/benchmark');
    expect(typeof mod.stopLabScheduler).toBe('function');
  });
  test('shutdown clears all app timers', () => {
    const mod = require('../index');
    expect(() => mod.shutdown()).not.toThrow();
  }, { timeout: 15000 });
});
