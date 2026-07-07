import { describe, test, expect, vi, beforeEach } from 'bun:test';
import { type GrowthState, MILESTONE_CONFIG } from '../types';

let mockState: GrowthState;

vi.mock('../store', () => ({
  getState: () => mockState,
  addSnapshot: vi.fn(),
  updateState: vi.fn(),
}));

import * as E from '../engine';

function defaultState(overrides?: Partial<GrowthState>): GrowthState {
  return {
    config: {
      targetValuation: 1_000_000_000,
      timelineYears: 10,
      businessType: 'saas',
      baseCurrency: 'USD',
      productName: 'TestOS',
      valuationFormula: {
        baseMultiple: 8,
        adjustForGrowth: true,
        adjustForRetention: true,
        adjustForMargin: true,
        adjustForConcentration: false,
      },
      valuationHistoryDays: 365,
      autoUpdateHours: 1,
      weeklyReviewDay: 1,
      alertThreshold: 10,
    },
    milestones: [],
    snapshots: [],
    strategies: [],
    currentValuation: 0,
    currentMultiple: 8,
    progressPercent: 0,
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

beforeEach(() => {
  mockState = defaultState();
  vi.clearAllMocks();
});

// ─── calculateValuation ──────────────────────────────────────────────────────

describe('Growth — calculateValuation', () => {

  test('multiplies ARR by multiple', () => {
    expect(E.calculateValuation(1000000, 10)).toBe(10000000);
  });

  test('returns 0 for 0 ARR', () => {
    expect(E.calculateValuation(0, 10)).toBe(0);
  });

  test('rounds to nearest integer', () => {
    expect(E.calculateValuation(1000, 3.5)).toBe(3500);
  });

});

// ─── calculateMultiple ────────────────────────────────────────────────────────

describe('Growth — calculateMultiple', () => {

  test('base multiple with no snapshots', () => {
    const result = E.calculateMultiple(null as any);
    expect(result).toBe(8);
  });

  const NEUTRAL = { retention: 80, grossMargin: 50 }; // no retention/margin adjustment

  test('growth rate >50 adds 4', () => {
    mockState.snapshots = [
      { growthRate: 10, ...NEUTRAL } as any,
      { growthRate: 10, ...NEUTRAL } as any,
      { growthRate: 60, ...NEUTRAL } as any,
    ];
    const result = E.calculateMultiple(null as any);
    expect(result).toBe(12); // 8 + 4
  });

  test('growth rate 30-50 adds 2', () => {
    mockState.snapshots = [
      { growthRate: 10, ...NEUTRAL } as any,
      { growthRate: 10, ...NEUTRAL } as any,
      { growthRate: 40, ...NEUTRAL } as any,
    ];
    const result = E.calculateMultiple(null as any);
    expect(result).toBe(10); // 8 + 2
  });

  test('growth rate 15-30 adds 1', () => {
    mockState.snapshots = [
      { growthRate: 10, ...NEUTRAL } as any,
      { growthRate: 10, ...NEUTRAL } as any,
      { growthRate: 20, ...NEUTRAL } as any,
    ];
    const result = E.calculateMultiple(null as any);
    expect(result).toBe(9); // 8 + 1
  });

  test('growth rate <5 subtracts 2', () => {
    mockState.snapshots = [
      { growthRate: 10, ...NEUTRAL } as any,
      { growthRate: 10, ...NEUTRAL } as any,
      { growthRate: 3, ...NEUTRAL } as any,
    ];
    const result = E.calculateMultiple(null as any);
    expect(result).toBe(6); // 8 - 2
  });

  test('retention >95 adds 2', () => {
    mockState.snapshots = [
      { growthRate: 10, retention: 97, grossMargin: 50 } as any,
    ];
    const result = E.calculateMultiple(null as any);
    expect(result).toBe(10); // 8 + 2
  });

  test('retention 85-95 adds 1', () => {
    mockState.snapshots = [
      { growthRate: 10, retention: 90, grossMargin: 50 } as any,
    ];
    const result = E.calculateMultiple(null as any);
    expect(result).toBe(9); // 8 + 1
  });

  test('retention <70 subtracts 1', () => {
    mockState.snapshots = [
      { growthRate: 10, retention: 50, grossMargin: 50 } as any,
    ];
    const result = E.calculateMultiple(null as any);
    expect(result).toBe(7); // 8 - 1
  });

  test('gross margin >80 adds 2', () => {
    mockState.snapshots = [
      { growthRate: 10, retention: 80, grossMargin: 90 } as any,
    ];
    const result = E.calculateMultiple(null as any);
    expect(result).toBe(10); // 8 + 2
  });

  test('gross margin 60-80 adds 1', () => {
    mockState.snapshots = [
      { growthRate: 10, retention: 80, grossMargin: 70 } as any,
    ];
    const result = E.calculateMultiple(null as any);
    expect(result).toBe(9); // 8 + 1
  });

  test('gross margin <40 subtracts 1', () => {
    mockState.snapshots = [
      { growthRate: 10, retention: 80, grossMargin: 30 } as any,
    ];
    const result = E.calculateMultiple(null as any);
    expect(result).toBe(7); // 8 - 1
  });

  test('combination of all adjustments', () => {
    mockState.snapshots = [
      { growthRate: 10, ...NEUTRAL } as any,
      { growthRate: 10, ...NEUTRAL } as any,
      { growthRate: 60, retention: 97, grossMargin: 90 } as any,
    ];
    const result = E.calculateMultiple(null as any);
    expect(result).toBe(16); // 8 + 4 + 2 + 2
  });

  test('clamped to minimum 1', () => {
    mockState.config.valuationFormula.baseMultiple = 1;
    mockState.snapshots = [
      { growthRate: 10, ...NEUTRAL } as any,
      { growthRate: 10, ...NEUTRAL } as any,
      { growthRate: 3, retention: 50, grossMargin: 30 } as any,
    ];
    const result = E.calculateMultiple(null as any);
    expect(result).toBe(1); // 1 - 2 - 1 - 1 = -3, clamped to 1
  });

  test('clamped to maximum 50', () => {
    mockState.config.valuationFormula.baseMultiple = 45;
    mockState.snapshots = [
      { growthRate: 10, ...NEUTRAL } as any,
      { growthRate: 10, ...NEUTRAL } as any,
      { growthRate: 60, retention: 97, grossMargin: 90 } as any,
    ];
    const result = E.calculateMultiple(null as any);
    expect(result).toBe(50); // 45 + 4 + 2 + 2 = 53, clamped to 50
  });

  test('no adjustment when flags are false', () => {
    mockState.config.valuationFormula.adjustForGrowth = false;
    mockState.config.valuationFormula.adjustForRetention = false;
    mockState.config.valuationFormula.adjustForMargin = false;
    mockState.snapshots = [
      { growthRate: 60, retention: 97, grossMargin: 90 } as any,
    ];
    const result = E.calculateMultiple(null as any);
    expect(result).toBe(8);
  });

});

// ─── getBestMilestone ─────────────────────────────────────────────────────────

describe('Growth — getBestMilestone', () => {

  test('returns seed for 0 ARR', () => {
    expect(E.getBestMilestone(0)).toBe('seed');
  });

  test('returns early for $100K ARR', () => {
    expect(E.getBestMilestone(100000)).toBe('early');
  });

  test('returns series_a for $500K ARR', () => {
    expect(E.getBestMilestone(500000)).toBe('series_a');
  });

  test('returns series_b for $5M ARR', () => {
    expect(E.getBestMilestone(5_000_000)).toBe('series_b');
  });

  test('returns ipo for $100M ARR', () => {
    expect(E.getBestMilestone(100_000_000)).toBe('ipo');
  });

  test('returns ipo for $1B ARR', () => {
    expect(E.getBestMilestone(1_000_000_000)).toBe('ipo');
  });

});

// ─── calculateProgress ────────────────────────────────────────────────────────

describe('Growth — calculateProgress', () => {

  test('0% for zero valuation', () => {
    expect(E.calculateProgress(0, 1_000_000_000)).toBe(0);
  });

  test('5% for $50M against $1B target', () => {
    expect(E.calculateProgress(50_000_000, 1_000_000_000)).toBe(5);
  });

  test('100% for at or above target', () => {
    expect(E.calculateProgress(1_000_000_000, 1_000_000_000)).toBe(100);
    expect(E.calculateProgress(2_000_000_000, 1_000_000_000)).toBe(100);
  });

  test('returns 0 when target is 0 or negative', () => {
    expect(E.calculateProgress(1000000, 0)).toBe(0);
    expect(E.calculateProgress(1000000, -1)).toBe(0);
  });

});

// ─── generateNextAction ───────────────────────────────────────────────────────

describe('Growth — generateNextAction', () => {

  test('no valuation advice', () => {
    const state = defaultState({ currentValuation: 0 });
    const action = E.generateNextAction(state);
    expect(action).toContain('Setup');
  });

  test('all milestones completed', () => {
    const state = defaultState({
      currentValuation: 500_000_000,
      milestones: [{ status: 'completed' }] as any,
    });
    const action = E.generateNextAction(state as any);
    expect(action).toContain('All milestones');
  });

  test('progress < 1%', () => {
    const state = defaultState({
      currentValuation: 5_000_000,
      milestones: [{ name: 'Series A', revenueTarget: 500000, level: 'series_a', status: 'next' }] as any,
      snapshots: [{ arr: 5000 }] as any,
    });
    const action = E.generateNextAction(state as any);
    expect(action).toContain('product-market fit');
  });

  test('progress 1-10%', () => {
    const state = defaultState({
      currentValuation: 50_000_000,
      milestones: [{ name: 'Series A', revenueTarget: 500000, level: 'series_a', status: 'next' }] as any,
      snapshots: [{ arr: 100000 }] as any,
    });
    const action = E.generateNextAction(state as any);
    expect(action).toContain('content marketing');
  });

  test('returns next action string', () => {
    const state = defaultState({
      currentValuation: 500_000_000,
      milestones: [{ name: 'Series C', revenueTarget: 20000000, level: 'series_c', status: 'next' }] as any,
      snapshots: [{ arr: 10_000_000 }] as any,
    });
    const action = E.generateNextAction(state as any);
    expect(typeof action).toBe('string');
    expect(action.length).toBeGreaterThan(10);
  });

});

// ─── computeValuationSnapshot ─────────────────────────────────────────────────

describe('Growth — computeValuationSnapshot', () => {

  test('computes and stores snapshot', async () => {
    mockState.snapshots = [
      { growthRate: 0, retention: 0, grossMargin: 0 } as any,
      { growthRate: 30, retention: 90, grossMargin: 70 } as any,
    ];
    const result = await E.computeValuationSnapshot(100000, 8333, 10, 80, 50, 0);
    expect(result.arr).toBe(100000);
    expect(result.mrr).toBe(8333);
    expect(result.multiple).toBeGreaterThanOrEqual(8);
    expect(result.valuation).toBe(result.arr * result.multiple);
    expect(result.milestone).toBe('early');
    expect(typeof result.timestamp).toBe('string');
  });

  test('high growth snapshot', async () => {
    mockState.snapshots = [
      { growthRate: 0, retention: 0, grossMargin: 0 } as any,
      { growthRate: 0, retention: 0, grossMargin: 0 } as any,
      { growthRate: 80, retention: 98, grossMargin: 85 } as any,
    ];
    const result = await E.computeValuationSnapshot(10_000_000, 833333, 80, 98, 85, 0);
    expect(result.multiple).toBe(16); // 8 + 4 + 2 + 2
    expect(result.valuation).toBe(160_000_000);
    expect(result.milestone).toBe('series_b');
  });

});
