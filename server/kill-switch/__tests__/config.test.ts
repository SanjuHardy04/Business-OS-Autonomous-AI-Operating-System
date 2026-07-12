import { describe, test, expect, beforeEach } from 'bun:test';
import { getConfig, updateConfig, resetConfig } from '../config';

beforeEach(() => {
  resetConfig();
});

describe('getConfig', () => {
  test('returns default config values', () => {
    const cfg = getConfig();
    expect(cfg.costAnomalyThreshold).toBe(500);
    expect(cfg.trustDropThreshold).toBe(4.0);
    expect(cfg.sustainedDurationMs).toBe(900000);
    expect(cfg.behaviorAnomalyThreshold).toBe(80);
    expect(cfg.autoKillSustainedMs).toBe(3600000);
    expect(cfg.maxKillRate).toBe(10);
    expect(cfg.cascadeMaxHops).toBe(3);
    expect(cfg.auditMaxEntries).toBe(10000);
  });

  test('returns a copy, not the internal reference', () => {
    const a = getConfig();
    const b = getConfig();
    expect(a).not.toBe(b);
  });
});

describe('updateConfig', () => {
  test('updates a single field', () => {
    const updated = updateConfig({ costAnomalyThreshold: 800 });
    expect(updated.costAnomalyThreshold).toBe(800);
    expect(updated.trustDropThreshold).toBe(4.0);
  });

  test('updates multiple fields', () => {
    const updated = updateConfig({ maxKillRate: 20, auditMaxEntries: 50000 });
    expect(updated.maxKillRate).toBe(20);
    expect(updated.auditMaxEntries).toBe(50000);
  });

  test('rejects costAnomalyThreshold below minimum', () => {
    expect(() => updateConfig({ costAnomalyThreshold: -1 })).toThrow();
  });

  test('rejects costAnomalyThreshold above maximum', () => {
    expect(() => updateConfig({ costAnomalyThreshold: 20000 })).toThrow();
  });

  test('rejects trustDropThreshold below 0', () => {
    expect(() => updateConfig({ trustDropThreshold: -1 })).toThrow();
  });

  test('rejects trustDropThreshold above 10', () => {
    expect(() => updateConfig({ trustDropThreshold: 11 })).toThrow();
  });

  test('rejects sustainedDurationMs below minimum', () => {
    expect(() => updateConfig({ sustainedDurationMs: 1000 })).toThrow();
  });

  test('rejects maxKillRate of 0', () => {
    expect(() => updateConfig({ maxKillRate: 0 })).toThrow();
  });

  test('accepts boundary values', () => {
    const updated = updateConfig({
      costAnomalyThreshold: 100,
      trustDropThreshold: 0,
      sustainedDurationMs: 60000,
      behaviorAnomalyThreshold: 0,
      maxKillRate: 1,
      auditMaxEntries: 1000,
    });
    expect(updated.costAnomalyThreshold).toBe(100);
    expect(updated.trustDropThreshold).toBe(0);
    expect(updated.sustainedDurationMs).toBe(60000);
    expect(updated.maxKillRate).toBe(1);
  });
});

describe('resetConfig', () => {
  test('resets to defaults after partial update', () => {
    updateConfig({ costAnomalyThreshold: 9999, maxKillRate: 50 });
    const reset = resetConfig();
    expect(reset.costAnomalyThreshold).toBe(500);
    expect(reset.maxKillRate).toBe(10);
  });

  test('resets to defaults after full override', () => {
    updateConfig({
      costAnomalyThreshold: 100,
      trustDropThreshold: 1,
      sustainedDurationMs: 120000,
      behaviorAnomalyThreshold: 10,
      autoKillSustainedMs: 600000,
      maxKillRate: 5,
      cascadeMaxHops: 1,
      auditMaxEntries: 2000,
    });
    const reset = resetConfig();
    expect(reset.costAnomalyThreshold).toBe(500);
    expect(reset.auditMaxEntries).toBe(10000);
  });
});
