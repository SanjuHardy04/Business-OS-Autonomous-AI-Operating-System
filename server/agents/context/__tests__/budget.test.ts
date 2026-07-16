import { describe, test, expect } from 'bun:test';
import { ContextBudgetManager } from '../budget';

function makeManager(overrides: Record<string, any> = {}) {
  return new ContextBudgetManager({
    agentId: 'test-agent',
    maxTokens: 1000,
    ...overrides,
  });
}

describe('ContextBudgetManager', () => {
  describe('constructor', () => {
    test('creates with default thresholds', () => {
      const mgr = makeManager();
      const snap = mgr.getSnapshot();
      expect(snap.agentId).toBe('test-agent');
      expect(snap.maxTokens).toBe(1000);
      expect(snap.usedTokens).toBe(0);
      expect(snap.availableTokens).toBe(1000);
      expect(snap.usageRatio).toBe(0);
      expect(snap.level).toBe('normal');
    });

    test('accepts custom thresholds', () => {
      const mgr = makeManager({ warningThreshold: 0.5, compressionThreshold: 0.6, stopThreshold: 0.8 });
      expect(mgr.shouldWarn()).toBe(false);
      mgr.trackUsage(500);
      expect(mgr.getLevel()).toBe('warning');
      mgr.trackUsage(100);
      expect(mgr.getLevel()).toBe('compression');
      mgr.trackUsage(200);
      expect(mgr.getLevel()).toBe('critical');
    });

    test('auto-swaps warning > compression', () => {
      const mgr = makeManager({ warningThreshold: 0.9, compressionThreshold: 0.5 });
      mgr.trackUsage(600);
      expect(mgr.getLevel()).toBe('warning');
      mgr.trackUsage(300);
      expect(mgr.getLevel()).toBe('compression');
    });

    test('auto-swaps compression > stop', () => {
      const mgr = makeManager({ compressionThreshold: 0.9, stopThreshold: 0.5 });
      mgr.trackUsage(600);
      expect(mgr.getLevel()).toBe('compression');
      mgr.trackUsage(350);
      expect(mgr.getLevel()).toBe('critical');
    });

    test('zero maxTokens always critical', () => {
      const mgr = makeManager({ maxTokens: 0 });
      expect(mgr.getLevel()).toBe('critical');
      expect(mgr.getSnapshot().usageRatio).toBe(1);
    });

    test('throws on thresholds outside 0-1', () => {
      expect(() => makeManager({ warningThreshold: 1.5 })).toThrow(RangeError);
      expect(() => makeManager({ compressionThreshold: -0.1 })).toThrow(RangeError);
      expect(() => makeManager({ stopThreshold: 2 })).toThrow(RangeError);
    });
  });

  describe('trackUsage', () => {
    test('accumulates tokens', () => {
      const mgr = makeManager();
      mgr.trackUsage(100);
      expect(mgr.getSnapshot().usedTokens).toBe(100);
      mgr.trackUsage(50);
      expect(mgr.getSnapshot().usedTokens).toBe(150);
    });

    test('throws on negative tokens', () => {
      const mgr = makeManager();
      expect(() => mgr.trackUsage(-10)).toThrow(RangeError);
    });

    test('throws on NaN or Infinity', () => {
      const mgr = makeManager();
      expect(() => mgr.trackUsage(NaN)).toThrow(RangeError);
      expect(() => mgr.trackUsage(Infinity)).toThrow(RangeError);
    });
  });

  describe('level thresholds', () => {
    test('normal below warning threshold', () => {
      const mgr = makeManager({ warningThreshold: 0.7 });
      mgr.trackUsage(699);
      expect(mgr.getLevel()).toBe('normal');
    });

    test('warning at exactly 70%', () => {
      const mgr = makeManager({ maxTokens: 1000, warningThreshold: 0.7 });
      mgr.trackUsage(700);
      expect(mgr.getLevel()).toBe('warning');
    });

    test('compression at exactly 80%', () => {
      const mgr = makeManager({ maxTokens: 1000 });
      mgr.trackUsage(800);
      expect(mgr.getLevel()).toBe('compression');
    });

    test('critical at exactly 95%', () => {
      const mgr = makeManager({ maxTokens: 1000 });
      mgr.trackUsage(950);
      expect(mgr.getLevel()).toBe('critical');
    });

    test('critical past 95%', () => {
      const mgr = makeManager({ maxTokens: 1000 });
      mgr.trackUsage(1000);
      expect(mgr.getLevel()).toBe('critical');
      expect(mgr.getSnapshot().usageRatio).toBe(1);
    });

    test('critical past 100%', () => {
      const mgr = makeManager({ maxTokens: 1000 });
      mgr.trackUsage(1500);
      expect(mgr.getLevel()).toBe('critical');
      expect(mgr.getSnapshot().usageRatio).toBe(1);
    });
  });

  describe('reset', () => {
    test('resets to zero by default', () => {
      const mgr = makeManager();
      mgr.trackUsage(500);
      mgr.reset();
      const snap = mgr.getSnapshot();
      expect(snap.usedTokens).toBe(0);
      expect(snap.level).toBe('normal');
    });

    test('resets to specific value', () => {
      const mgr = makeManager({ warningThreshold: 0.1 });
      mgr.trackUsage(800);
      mgr.reset(200);
      expect(mgr.getSnapshot().usedTokens).toBe(200);
      expect(mgr.getLevel()).toBe('warning');
    });

    test('throws on negative reset value', () => {
      const mgr = makeManager();
      expect(() => mgr.reset(-1)).toThrow(RangeError);
    });

    test('throws on NaN reset value', () => {
      const mgr = makeManager();
      expect(() => mgr.reset(NaN)).toThrow(RangeError);
    });
  });

  describe('convenience methods', () => {
    test('shouldWarn returns true above warning', () => {
      const mgr = makeManager({ warningThreshold: 0.5 });
      expect(mgr.shouldWarn()).toBe(false);
      mgr.trackUsage(500);
      expect(mgr.shouldWarn()).toBe(true);
    });

    test('shouldCompress returns true at compression or critical', () => {
      const mgr = makeManager({ maxTokens: 1000 });
      expect(mgr.shouldCompress()).toBe(false);
      mgr.trackUsage(800);
      expect(mgr.shouldCompress()).toBe(true);
      mgr.trackUsage(200);
      expect(mgr.shouldCompress()).toBe(true);
    });

    test('shouldStop returns true only at critical', () => {
      const mgr = makeManager({ maxTokens: 1000 });
      expect(mgr.shouldStop()).toBe(false);
      mgr.trackUsage(800);
      expect(mgr.shouldStop()).toBe(false);
      mgr.trackUsage(200);
      expect(mgr.shouldStop()).toBe(true);
    });
  });

  describe('snapshot accuracy', () => {
    test('availableTokens = max - used', () => {
      const mgr = makeManager({ maxTokens: 500 });
      mgr.trackUsage(123);
      const snap = mgr.getSnapshot();
      expect(snap.availableTokens).toBe(377);
    });

    test('availableTokens floors at 0', () => {
      const mgr = makeManager({ maxTokens: 100 });
      mgr.trackUsage(200);
      expect(mgr.getSnapshot().availableTokens).toBe(0);
    });

    test('usageRatio is accurate', () => {
      const mgr = makeManager({ maxTokens: 1000 });
      mgr.trackUsage(250);
      expect(mgr.getSnapshot().usageRatio).toBe(0.25);
    });
  });
});
