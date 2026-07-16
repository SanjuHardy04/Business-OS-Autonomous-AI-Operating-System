import { describe, it, expect } from 'bun:test';
import { ModelCostTracker } from '../cost-tracker';

describe('ModelCostTracker', () => {
  describe('construct', () => {
    it('creates with default pricing', () => {
      const ct = new ModelCostTracker();
      expect(ct.getPricing('claude-haiku')).toBeDefined();
      expect(ct.getPricing('claude-sonnet')).toBeDefined();
      expect(ct.getPricing('claude-opus')).toBeDefined();
    });

    it('accepts custom pricing', () => {
      const ct = new ModelCostTracker({ 'my-model': { inputPer1K: 0.01, outputPer1K: 0.02 } });
      expect(ct.estimateCost('my-model', 1000, 500)).toBe(0.01 * 1 + 0.02 * 0.5);
    });
  });

  describe('estimateCost', () => {
    const ct = new ModelCostTracker();

    it('calculates haiku cost', () => {
      const cost = ct.estimateCost('claude-haiku', 1000, 500);
      expect(cost).toBe(0.00025 * 1 + 0.00125 * 0.5);
    });

    it('calculates sonnet cost', () => {
      const cost = ct.estimateCost('claude-sonnet', 2000, 1000);
      expect(cost).toBe(0.003 * 2 + 0.015 * 1);
    });

    it('calculates opus cost', () => {
      const cost = ct.estimateCost('claude-opus', 500, 200);
      expect(cost).toBeCloseTo(0.015 * 0.5 + 0.075 * 0.2, 6);
    });

    it('returns 0 for unknown model', () => {
      expect(ct.estimateCost('unknown', 1000, 1000)).toBe(0);
    });

    it('handles zero tokens', () => {
      expect(ct.estimateCost('claude-sonnet', 0, 0)).toBe(0);
    });

    it('handles large token counts', () => {
      const cost = ct.estimateCost('claude-opus', 100000, 50000);
      expect(cost).toBe(0.015 * 100 + 0.075 * 50);
    });
  });

  describe('trackEntry', () => {
    it('records a cost entry', () => {
      const ct = new ModelCostTracker();
      const entry = ct.trackEntry('agent-ceo', 'claude-sonnet', 1500, 800);
      expect(entry.agentId).toBe('agent-ceo');
      expect(entry.model).toBe('claude-sonnet');
      expect(entry.inputTokens).toBe(1500);
      expect(entry.outputTokens).toBe(800);
      expect(entry.cost).toBeGreaterThan(0);
      expect(entry.id).toBeTruthy();
      expect(entry.timestamp).toBeTruthy();
    });

    it('enforces max entries cap', () => {
      const ct = new ModelCostTracker(undefined, 3);
      ct.trackEntry('a', 'claude-haiku', 1, 1);
      ct.trackEntry('a', 'claude-haiku', 1, 1);
      ct.trackEntry('a', 'claude-haiku', 1, 1);
      ct.trackEntry('a', 'claude-haiku', 1, 1);
      expect(ct.getSummary().requestCount).toBe(3);
    });
  });

  describe('setPricing', () => {
    it('adds or updates model pricing', () => {
      const ct = new ModelCostTracker();
      ct.setPricing('custom-model', { inputPer1K: 0.005, outputPer1K: 0.01 });
      expect(ct.getPricing('custom-model')).toBeDefined();
      expect(ct.estimateCost('custom-model', 1000, 1000)).toBe(0.015);
    });
  });

  describe('budget management', () => {
    const ct = new ModelCostTracker();

    it('setBudget creates budget with defaults for missing fields', () => {
      ct.setBudget('agent-ceo', { dailyLimit: 10 });
      const budget = ct.getBudget('agent-ceo');
      expect(budget!.dailyLimit).toBe(10);
      expect(budget!.weeklyLimit).toBe(Infinity);
      expect(budget!.monthlyLimit).toBe(Infinity);
      expect(budget!.alertThreshold).toBe(0.8);
    });

    it('setBudget merges with existing', () => {
      ct.setBudget('agent-ceo', { weeklyLimit: 50 });
      const budget = ct.getBudget('agent-ceo');
      expect(budget!.dailyLimit).toBe(10);
      expect(budget!.weeklyLimit).toBe(50);
    });

    it('removeBudget deletes budget', () => {
      expect(ct.removeBudget('agent-ceo')).toBe(true);
      expect(ct.removeBudget('nonexistent')).toBe(false);
    });

    it('checkBudget returns infinite limits for unbudgeted agents', () => {
      const ct2 = new ModelCostTracker();
      const status = ct2.checkBudget('unknown');
      expect(status.withinBudget).toBe(true);
      expect(status.dailyLimit).toBe(Infinity);
    });
  });

  describe('budget enforcement', () => {
    it('isOverBudget detects daily overage', () => {
      const ct = new ModelCostTracker();
      ct.setBudget('agent-ceo', { dailyLimit: 0.01 });
      ct.trackEntry('agent-ceo', 'claude-sonnet', 10000, 5000);
      expect(ct.isOverBudget('agent-ceo')).toBe(true);
    });

    it('withinBudget when under daily limit', () => {
      const ct = new ModelCostTracker();
      ct.setBudget('agent-ceo', { dailyLimit: 100 });
      ct.trackEntry('agent-ceo', 'claude-sonnet', 1000, 500);
      const status = ct.checkBudget('agent-ceo');
      expect(status.withinBudget).toBe(true);
      expect(status.dailyPercentUsed).toBeLessThan(1);
    });
  });

  describe('getUsage', () => {
    it('aggregates usage for an agent', () => {
      const ct = new ModelCostTracker();
      ct.trackEntry('agent-ceo', 'claude-sonnet', 1000, 500);
      ct.trackEntry('agent-ceo', 'claude-haiku', 2000, 1000);
      ct.trackEntry('agent-other', 'claude-opus', 500, 200);

      const usage = ct.getUsage('agent-ceo');
      expect(usage.count).toBe(2);
      expect(usage.inputTokens).toBe(3000);
      expect(usage.outputTokens).toBe(1500);
      expect(usage.cost).toBeGreaterThan(0);
    });
  });

  describe('getSummary', () => {
    it('aggregates all entries', () => {
      const ct = new ModelCostTracker();
      ct.trackEntry('agent-a', 'claude-sonnet', 1000, 500);
      ct.trackEntry('agent-a', 'claude-haiku', 2000, 1000);
      ct.trackEntry('agent-b', 'claude-opus', 500, 200);

      const summary = ct.getSummary();
      expect(summary.requestCount).toBe(3);
      expect(summary.totalInputTokens).toBe(3500);
      expect(summary.totalOutputTokens).toBe(1700);
      expect(Object.keys(summary.byModel)).toHaveLength(3);
      expect(Object.keys(summary.byAgent)).toHaveLength(2);
      expect(summary.byModel['claude-sonnet'].count).toBe(1);
      expect(summary.byAgent['agent-a'].count).toBe(2);
    });
  });

  describe('clearAgent / clearAll', () => {
    it('clearAgent removes entries and budget', () => {
      const ct = new ModelCostTracker();
      ct.trackEntry('agent-a', 'claude-sonnet', 100, 50);
      ct.trackEntry('agent-b', 'claude-haiku', 100, 50);
      ct.setBudget('agent-a', { dailyLimit: 10 });
      const removed = ct.clearAgent('agent-a');
      expect(removed).toBe(1);
      expect(ct.getSummary().requestCount).toBe(1);
      expect(ct.getBudget('agent-a')).toBeUndefined();
    });

    it('clearAll resets everything', () => {
      const ct = new ModelCostTracker();
      ct.trackEntry('agent-a', 'claude-sonnet', 100, 50);
      ct.setBudget('agent-a', { dailyLimit: 10 });
      ct.clearAll();
      expect(ct.getSummary().requestCount).toBe(0);
      expect(ct.getBudget('agent-a')).toBeUndefined();
    });
  });
});
