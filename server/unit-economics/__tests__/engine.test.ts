import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { UnitEconomicsEngine } from '../engine';
import type { MetricSnapshot, CreateMetricSnapshot } from '../types';

let testDir: string;

function makeInput(overrides?: Partial<CreateMetricSnapshot>): CreateMetricSnapshot {
  return {
    revenuePerUser: 10000,
    grossMargin: 65,
    cac: 50000,
    retentionRate: 95,
    aiCostPerCustomer: 2000,
    costPerInference: 0.05,
    supportCost: 15000,
    adSpend: 100000,
    adRevenue: 250000,
    cashFlow: 50000,
    totalCustomers: 1000,
    totalInferences: 500000,
    revenue: 10000000,
    ...overrides,
  };
}

describe('UnitEconomicsEngine', () => {
  let engine: UnitEconomicsEngine;

  beforeEach(async () => {
    testDir = mkdtempSync(join(tmpdir(), 'ue-test-'));
    engine = new UnitEconomicsEngine({ dataDir: testDir });
    await engine.init();
  });

  afterEach(async () => {
    await engine.shutdown();
    if (existsSync(testDir)) await rm(testDir, { recursive: true, force: true });
  });

  // ── CRUD ─────────────────────────────────────────────────────

  it('should create a snapshot with computed fields', async () => {
    const snap = await engine.createSnapshot(makeInput());
    expect(snap.id).toBeString();
    expect(snap.revenuePerUser).toBe(10000);
    expect(snap.period).toBeString();
    expect(snap.createdAt).toBeString();
    expect(snap.updatedAt).toBeString();
    // Computed fields
    expect(snap.ltv).toBeGreaterThan(0);
    expect(snap.churnRate).toBe(5); // 100 - 95
    expect(snap.profitabilityScore).toBeGreaterThan(0);
  });

  it('should get a snapshot by id', async () => {
    const created = await engine.createSnapshot(makeInput());
    const found = await engine.getSnapshot(created.id);
    expect(found).not.toBeNull();
    expect(found!.id).toBe(created.id);
  });

  it('should return null for non-existent snapshot', async () => {
    const found = await engine.getSnapshot('nonexistent-id');
    expect(found).toBeNull();
  });

  it('should list snapshots sorted by period desc', async () => {
    await engine.createSnapshot(makeInput({ period: '2026-01-01', revenuePerUser: 5000 }));
    await engine.createSnapshot(makeInput({ period: '2026-06-01', revenuePerUser: 10000 }));
    const { snapshots, total } = await engine.listSnapshots();
    expect(total).toBe(2);
    expect(snapshots[0].period).toBe('2026-06-01');
    expect(snapshots[1].period).toBe('2026-01-01');
  });

  it('should filter snapshots by date range', async () => {
    await engine.createSnapshot(makeInput({ period: '2026-01-01', revenuePerUser: 5000 }));
    await engine.createSnapshot(makeInput({ period: '2026-06-01', revenuePerUser: 10000 }));
    await engine.createSnapshot(makeInput({ period: '2026-12-01', revenuePerUser: 15000 }));
    const { snapshots } = await engine.listSnapshots({ periodStart: '2026-03-01', periodEnd: '2026-09-01' });
    expect(snapshots.length).toBe(1);
    expect(snapshots[0].period).toBe('2026-06-01');
  });

  it('should soft-delete a snapshot', async () => {
    const created = await engine.createSnapshot(makeInput());
    const deleted = await engine.deleteSnapshot(created.id);
    expect(deleted).toBeTrue();
    const found = await engine.getSnapshot(created.id);
    expect(found).toBeNull();
  });

  it('should permanently delete a snapshot', async () => {
    const created = await engine.createSnapshot(makeInput());
    await engine.deleteSnapshot(created.id, true);
    const found = await engine.getSnapshot(created.id);
    expect(found).toBeNull();
  });

  it('should return false when deleting non-existent snapshot', async () => {
    const result = await engine.deleteSnapshot('nonexistent');
    expect(result).toBeFalse();
  });

  // ── DERIVED FIELD COMPUTATION ────────────────────────────────

  it('should compute LTV correctly', async () => {
    const snap = await engine.createSnapshot(makeInput());
    // LTV = 10000 * (1 / (1 - 0.95)) = 10000 * 20 = 200000
    expect(snap.ltv).toBe(200000);
  });

  it('should compute LTV as revenuePerUser when retention is 0', async () => {
    const snap = await engine.createSnapshot(makeInput({ retentionRate: 0 }));
    expect(snap.ltv).toBe(10000);
  });

  it('should compute churn rate correctly', async () => {
    const snap = await engine.createSnapshot(makeInput({ retentionRate: 90 }));
    expect(snap.churnRate).toBe(10);
  });

  it('should compute ad ROI correctly', async () => {
    const snap = await engine.createSnapshot(makeInput({ adSpend: 100000, adRevenue: 250000 }));
    // ((250000 - 100000) / 100000) * 100 = 150%
    expect(snap.adRoi).toBe(150);
  });

  it('should return 0 ad ROI when adSpend is 0', async () => {
    const snap = await engine.createSnapshot(makeInput({ adSpend: 0, adRevenue: 0 }));
    expect(snap.adRoi).toBe(0);
  });

  it('should compute AI cost ratio correctly', async () => {
    const snap = await engine.createSnapshot(makeInput({
      aiCostPerCustomer: 2000,
      totalCustomers: 1000,
      revenue: 10000000,
    }));
    // (2000 * 1000) / 10000000 * 100 = 20%
    expect(snap.aiCostRatio).toBe(20);
  });

  it('should compute AI cost ratio as 0 when revenue is 0', async () => {
    const snap = await engine.createSnapshot(makeInput({ revenue: 0, aiCostPerCustomer: 2000 }));
    expect(snap.aiCostRatio).toBe(0);
  });

  it('should compute profitability score within 0-100', async () => {
    const snap = await engine.createSnapshot(makeInput({
      grossMargin: 80,
      retentionRate: 98,
      cac: 50000,
      adSpend: 100000,
      adRevenue: 500000,
      revenuePerUser: 20000,
    }));
    expect(snap.profitabilityScore).toBeGreaterThan(50);
    expect(snap.profitabilityScore).toBeLessThanOrEqual(100);
  });

  it('should compute low profitability score for bad metrics', async () => {
    const snap = await engine.createSnapshot(makeInput({
      grossMargin: 20,
      retentionRate: 50,
      cac: 200000,
      revenuePerUser: 5000,
    }));
    expect(snap.profitabilityScore).toBeLessThan(50);
  });

  // ── STATS ────────────────────────────────────────────────────

  it('should return empty stats when no snapshots exist', async () => {
    const stats = await engine.getStats();
    expect(stats.totalSnapshots).toBe(0);
    expect(stats.profitabilityScore).toBeNull();
  });

  it('should compute stats across multiple snapshots', async () => {
    await engine.createSnapshot(makeInput({ revenue: 5000000, period: '2026-01-01' }));
    await engine.createSnapshot(makeInput({ revenue: 10000000, period: '2026-06-01' }));
    await engine.createSnapshot(makeInput({ revenue: 15000000, period: '2026-12-01' }));
    const stats = await engine.getStats();
    expect(stats.totalSnapshots).toBe(3);
    expect(stats.firstPeriod).toBe('2026-01-01');
    expect(stats.lastPeriod).toBe('2026-12-01');
    expect(stats.metrics.revenue).toBeDefined();
    expect(stats.metrics.revenue.min).toBe(5000000);
    expect(stats.metrics.revenue.max).toBe(15000000);
    expect(stats.metrics.revenue.latest).toBe(15000000);
  });

  // ── TRENDS ───────────────────────────────────────────────────

  it('should return trend entries with deltas', async () => {
    await engine.createSnapshot(makeInput({ revenue: 5000000, period: '2026-01-01' }));
    await engine.createSnapshot(makeInput({ revenue: 10000000, period: '2026-06-01' }));
    const trend = await engine.getTrends('revenue', 12);
    expect(trend.metricKey).toBe('revenue');
    expect(trend.entries.length).toBe(2);
    expect(trend.entries[0].delta).toBeNull();
    expect(trend.entries[1].delta).toBe(5000000);
    expect(trend.entries[1].deltaPercent).toBe(100);
  });

  it('should classify trend direction', async () => {
    await engine.createSnapshot(makeInput({ revenue: 5000000, period: '2026-01-01' }));
    await engine.createSnapshot(makeInput({ revenue: 10000000, period: '2026-06-01' }));
    await engine.createSnapshot(makeInput({ revenue: 15000000, period: '2026-12-01' }));
    const trend = await engine.getTrends('revenue', 12);
    expect(trend.direction).toBe('improving');
  });

  it('should detect declining trend', async () => {
    await engine.createSnapshot(makeInput({ churnRate: null, retentionRate: 90, period: '2026-01-01' }));
    await engine.createSnapshot(makeInput({ retentionRate: 80, period: '2026-06-01' }));
    const trend = await engine.getTrends('retentionRate', 12);
    expect(trend.direction).toBe('declining');
  });

  // ── OPTIMIZATIONS ────────────────────────────────────────────

  it('should return healthy message when all metrics good', async () => {
    await engine.createSnapshot(makeInput({
      grossMargin: 75,
      retentionRate: 97,
      cac: 30000,
      revenuePerUser: 25000,
      aiCostPerCustomer: 1000,
      totalCustomers: 1000,
      revenue: 50000000,
      adSpend: 50000,
      adRevenue: 200000,
    }));
    const result = await engine.getOptimizations();
    expect(result.suggestions.length).toBeGreaterThanOrEqual(1);
    expect(result.suggestions[0].area).toBe('All Healthy');
  });

  it('should flag low LTV/CAC ratio', async () => {
    await engine.createSnapshot(makeInput({
      revenuePerUser: 5000,
      cac: 200000,
      retentionRate: 60,
    }));
    const result = await engine.getOptimizations();
    const ltvCac = result.suggestions.find(s => s.area === 'LTV/CAC Ratio');
    expect(ltvCac).toBeDefined();
    expect(ltvCac!.severity).toBe('critical');
  });

  it('should flag high churn', async () => {
    await engine.createSnapshot(makeInput({ retentionRate: 80 }));
    const result = await engine.getOptimizations();
    const churn = result.suggestions.find(s => s.area === 'Churn Rate');
    expect(churn).toBeDefined();
    expect(churn!.severity).toBe('high');
  });

  it('should flag low gross margin', async () => {
    await engine.createSnapshot(makeInput({ grossMargin: 40 }));
    const result = await engine.getOptimizations();
    const margin = result.suggestions.find(s => s.area === 'Gross Margin');
    expect(margin).toBeDefined();
  });

  it('should return no-data suggestion when empty', async () => {
    const result = await engine.getOptimizations();
    expect(result.suggestions.length).toBe(1);
    expect(result.suggestions[0].area).toBe('No Data');
  });

  // ── PRUNE ────────────────────────────────────────────────────

  it('should prune excess snapshots', async () => {
    // Create more than maxSnapshots (set to 3)
    engine = new UnitEconomicsEngine({ maxSnapshots: 3, dataDir: testDir });
    await engine.init();
    for (let i = 0; i < 5; i++) {
      await engine.createSnapshot(makeInput({
        period: `2026-${String(i + 1).padStart(2, '0')}-01`,
        revenue: (i + 1) * 1000000,
      }));
    }
    const pruned = await engine.prune();
    expect(pruned).toBe(2);
    const { total } = await engine.listSnapshots({ includeDeleted: false });
    expect(total).toBe(3);
  });

  // ── PERSISTENCE ──────────────────────────────────────────────

  it('should persist snapshots across init/shutdown/init cycle', async () => {
    await engine.createSnapshot(makeInput());
    await engine.shutdown();
    const engine2 = new UnitEconomicsEngine({ dataDir: testDir });
    await engine2.init();
    const { total } = await engine2.listSnapshots();
    expect(total).toBe(1);
    await engine2.shutdown();
  });
});
