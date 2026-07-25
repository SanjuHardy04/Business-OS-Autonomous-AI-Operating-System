import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  type MetricSnapshot, type CreateMetricSnapshot, type SnapshotFilter,
  type UnitEconomicsConfig, type UnitEconomicsStats, type MetricStats,
  type TrendResult, type TrendEntry, type OptimizationResult, type OptimizationSuggestion,
  MetricSnapshotSchema, SnapshotFilterSchema, DEFAULT_UNIT_ECONOMICS_CONFIG,
  generateSnapshotId, METRIC_INPUT_FIELDS,
} from './types';

const HOME_DIR = process.env.HOME || process.env.USERPROFILE || '~';
const DEFAULT_DATA_DIR = join(HOME_DIR, '.business-os', 'unit-economics');

export class UnitEconomicsEngine {
  private snapshots: Map<string, MetricSnapshot> = new Map();
  private config: UnitEconomicsConfig;
  private dataDir: string;
  private dirty = false;
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private initPromise: Promise<void> | null = null;
  private mutex = new Map<string, Promise<void>>();

  constructor(config?: Partial<UnitEconomicsConfig>) {
    this.config = { ...DEFAULT_UNIT_ECONOMICS_CONFIG, ...config };
    this.dataDir = this.config.dataDir ?? DEFAULT_DATA_DIR;
  }

  async init(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = (async () => {
      await mkdir(this.dataDir, { recursive: true });
      await this.load();
      this.flushTimer = setInterval(() => this.flush(), 5_000);
    })();
    return this.initPromise;
  }

  async shutdown(): Promise<void> {
    if (this.flushTimer) clearInterval(this.flushTimer);
    await this.flush();
    this.snapshots.clear();
    this.initPromise = null;
  }

  async createSnapshot(input: CreateMetricSnapshot): Promise<MetricSnapshot> {
    await this.ensureInit();
    const now = new Date().toISOString();
    const period = input.period ?? now.slice(0, 10);
    const computed = this.computeDerivedFields(input);
    const snapshot: MetricSnapshot = MetricSnapshotSchema.parse({
      id: generateSnapshotId(),
      ...input,
      period,
      ...computed,
      notes: input.notes ?? '',
      tags: input.tags ?? [],
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    await this.runMutex(snapshot.id, async () => {
      this.snapshots.set(snapshot.id, snapshot);
      this.dirty = true;
    });
    return snapshot;
  }

  async getSnapshot(id: string): Promise<MetricSnapshot | null> {
    await this.ensureInit();
    const snap = this.snapshots.get(id);
    if (!snap || snap.deletedAt) return null;
    return snap;
  }

  async listSnapshots(filter?: Partial<SnapshotFilter>): Promise<{ snapshots: MetricSnapshot[]; total: number }> {
    await this.ensureInit();
    const parsed = SnapshotFilterSchema.parse({
      sortBy: 'period',
      sortOrder: 'desc',
      limit: 90,
      offset: 0,
      includeDeleted: false,
      ...filter,
    });
    let all = Array.from(this.snapshots.values());
    if (!parsed.includeDeleted) all = all.filter(s => !s.deletedAt);
    if (parsed.periodStart) all = all.filter(s => s.period >= parsed.periodStart!);
    if (parsed.periodEnd) all = all.filter(s => s.period <= parsed.periodEnd!);
    all.sort((a, b) => {
      const dir = parsed.sortOrder === 'asc' ? 1 : -1;
      const aVal = a[parsed.sortBy];
      const bVal = b[parsed.sortBy];
      if (aVal < bVal) return -1 * dir;
      if (aVal > bVal) return dir;
      return 0;
    });
    const total = all.length;
    const snapshots = all.slice(parsed.offset, parsed.offset + parsed.limit);
    return { snapshots, total };
  }

  async deleteSnapshot(id: string, permanent = false): Promise<boolean> {
    await this.ensureInit();
    return this.runMutex(id, async () => {
      const existing = this.snapshots.get(id);
      if (!existing) return false;
      if (permanent) {
        this.snapshots.delete(id);
      } else {
        this.snapshots.set(id, { ...existing, deletedAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
      }
      this.dirty = true;
      return true;
    });
  }

  async getStats(): Promise<UnitEconomicsStats> {
    await this.ensureInit();
    const all = Array.from(this.snapshots.values()).filter(s => !s.deletedAt);
    if (all.length === 0) {
      return {
        totalSnapshots: 0,
        firstPeriod: null,
        lastPeriod: null,
        metrics: {},
        profitabilityScore: null,
      };
    }
    all.sort((a, b) => a.period.localeCompare(b.period));
    const firstPeriod = all[0].period;
    const lastPeriod = all[all.length - 1].period;
    const metrics: Record<string, MetricStats> = {};
    for (const key of ALL_METRIC_STATS_KEYS) {
      const values = all.map(s => (s as any)[key] as number).filter(v => v !== undefined && v !== null);
      if (values.length === 0) continue;
      metrics[key] = {
        min: Math.min(...values),
        max: Math.max(...values),
        avg: values.reduce((a, b) => a + b, 0) / values.length,
        latest: values[values.length - 1],
        latestPeriod: lastPeriod,
      };
    }
    const latestScore = all[all.length - 1].profitabilityScore;
    return {
      totalSnapshots: all.length,
      firstPeriod,
      lastPeriod,
      metrics,
      profitabilityScore: latestScore,
    };
  }

  async getTrends(metricKey: string, periods: number = 12): Promise<TrendResult> {
    await this.ensureInit();
    const all = Array.from(this.snapshots.values())
      .filter(s => !s.deletedAt)
      .sort((a, b) => a.period.localeCompare(b.period));
    const recent = all.slice(-periods);
    const entries: TrendEntry[] = [];
    for (let i = 0; i < recent.length; i++) {
      const value = (recent[i] as any)[metricKey] as number;
      if (value === undefined || value === null) continue;
      let delta: number | null = null;
      let deltaPercent: number | null = null;
      if (i > 0) {
        const prev = (recent[i - 1] as any)[metricKey] as number;
        if (prev !== undefined && prev !== null) {
          delta = value - prev;
          deltaPercent = prev !== 0 ? ((value - prev) / Math.abs(prev)) * 100 : null;
        }
      }
      entries.push({ period: recent[i].period, value, delta, deltaPercent });
    }
    const direction = this.computeTrendDirection(entries, metricKey);
    return { metricKey, entries, direction };
  }

  async getOptimizations(): Promise<OptimizationResult> {
    await this.ensureInit();
    const all = Array.from(this.snapshots.values())
      .filter(s => !s.deletedAt)
      .sort((a, b) => a.period.localeCompare(b.period));
    if (all.length === 0) {
      return {
        profitabilityScore: 0,
        suggestions: [{
          area: 'No Data',
          severity: 'medium',
          message: 'Add your first metric snapshot to get optimization suggestions.',
          currentValue: 0,
          targetValue: 0,
          expectedImpact: 'N/A',
          metricKey: 'revenuePerUser',
        }],
        score: 0,
        summary: 'No data available. Create a snapshot to start tracking unit economics.',
      };
    }
    const latest = all[all.length - 1];
    const suggestions: OptimizationSuggestion[] = [];
    const ltvCacRatio = latest.cac > 0 ? latest.ltv / latest.cac : 0;
    if (ltvCacRatio < this.config.alertThresholds.minLtvCacRatio) {
      suggestions.push({
        area: 'LTV/CAC Ratio',
        severity: 'critical',
        message: `LTV/CAC ratio is ${ltvCacRatio.toFixed(1)}x (target: ${this.config.alertThresholds.minLtvCacRatio}x). Increase LTV or reduce CAC.`,
        currentValue: ltvCacRatio,
        targetValue: this.config.alertThresholds.minLtvCacRatio,
        expectedImpact: 'Improved unit economics and faster payback period',
        metricKey: 'ltv',
      });
    }
    if (latest.grossMargin < this.config.alertThresholds.minGrossMargin) {
      suggestions.push({
        area: 'Gross Margin',
        severity: 'high',
        message: `Gross margin is ${latest.grossMargin}% (target: ${this.config.alertThresholds.minGrossMargin}%). Reduce COGS or increase pricing.`,
        currentValue: latest.grossMargin,
        targetValue: this.config.alertThresholds.minGrossMargin,
        expectedImpact: 'Higher profitability per customer',
        metricKey: 'grossMargin',
      });
    }
    if (latest.churnRate > this.config.alertThresholds.maxChurnRate) {
      suggestions.push({
        area: 'Churn Rate',
        severity: 'high',
        message: `Churn rate is ${latest.churnRate}% (target: <${this.config.alertThresholds.maxChurnRate}%). Improve retention through engagement and support.`,
        currentValue: latest.churnRate,
        targetValue: this.config.alertThresholds.maxChurnRate,
        expectedImpact: 'Higher LTV and more stable revenue',
        metricKey: 'churnRate',
      });
    }
    if (latest.aiCostRatio > this.config.alertThresholds.maxAiCostRatio) {
      suggestions.push({
        area: 'AI Cost Ratio',
        severity: 'high',
        message: `AI costs are ${latest.aiCostRatio.toFixed(1)}% of revenue (target: <${this.config.alertThresholds.maxAiCostRatio}%). Optimize inference or reduce model spend.`,
        currentValue: latest.aiCostRatio,
        targetValue: this.config.alertThresholds.maxAiCostRatio,
        expectedImpact: 'Improved net margin and AI efficiency',
        metricKey: 'aiCostRatio',
      });
    }
    if (latest.adRoi < this.config.alertThresholds.minAdRoi) {
      suggestions.push({
        area: 'Ad ROI',
        severity: 'medium',
        message: `Ad ROI is ${latest.adRoi.toFixed(1)}x (target: ${this.config.alertThresholds.minAdRoi}x). Improve ad targeting or reduce spend.`,
        currentValue: latest.adRoi,
        targetValue: this.config.alertThresholds.minAdRoi,
        expectedImpact: 'Better return on marketing spend',
        metricKey: 'adRoi',
      });
    }
    if (suggestions.length === 0) {
      suggestions.push({
        area: 'All Healthy',
        severity: 'low',
        message: 'All unit economics metrics are within healthy thresholds.',
        currentValue: latest.profitabilityScore,
        targetValue: 80,
        expectedImpact: 'Maintain current trajectory',
        metricKey: 'profitabilityScore',
      });
    }
    suggestions.sort((a, b) => {
      const order = { critical: 0, high: 1, medium: 2, low: 3 };
      return order[a.severity] - order[b.severity];
    });
    const summary = suggestions.length <= 1
      ? suggestions[0]?.message ?? 'All metrics healthy.'
      : `${suggestions.length} optimization areas identified. Top priority: ${suggestions[0].area}.`;
    return {
      profitabilityScore: latest.profitabilityScore,
      suggestions,
      score: suggestions.filter(s => s.severity === 'low').length / Math.max(suggestions.length, 1),
      summary,
    };
  }

  async prune(): Promise<number> {
    await this.ensureInit();
    if (this.snapshots.size <= this.config.maxSnapshots) return 0;
    const sorted = Array.from(this.snapshots.entries())
      .filter(([, s]) => !s.deletedAt)
      .sort((a, b) => a[1].period.localeCompare(b[1].period));
    const toRemove = sorted.slice(0, sorted.length - this.config.maxSnapshots);
    for (const [id] of toRemove) this.snapshots.delete(id);
    this.dirty = true;
    return toRemove.length;
  }

  async autoArchive(): Promise<number> {
    await this.ensureInit();
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - this.config.retentionDays);
    let archived = 0;
    for (const [id, snap] of this.snapshots) {
      if (snap.deletedAt) continue;
      if (new Date(snap.period) < cutoff) {
        this.snapshots.set(id, { ...snap, deletedAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
        archived++;
      }
    }
    if (archived > 0) this.dirty = true;
    return archived;
  }

  computeDerivedFields(input: Pick<CreateMetricSnapshot, keyof CreateMetricSnapshot>): {
    ltv: number; churnRate: number; adRoi: number;
    profitabilityScore: number; aiCostRatio: number;
  } {
    const retentionRate = input.retentionRate;
    const churnRate = 100 - retentionRate;
    const ltv = retentionRate > 0
      ? Math.round(input.revenuePerUser * (1 / (1 - retentionRate / 100)))
      : input.revenuePerUser;
    const adRoi = input.adSpend > 0
      ? parseFloat((((input.adRevenue - input.adSpend) / input.adSpend) * 100).toFixed(2))
      : 0;
    const aiCostRatio = input.revenue > 0
      ? parseFloat((((input.aiCostPerCustomer * input.totalCustomers) / input.revenue) * 100).toFixed(2))
      : 0;

    const ltvCacScore = input.cac > 0 ? Math.min((input.ltv ?? ltv) / input.cac / 10, 1) : 0;
    const marginScore = input.grossMargin / 100;
    const churnScore = 1 - churnRate / 100;
    const aiCostScore = 1 - aiCostRatio / 100;
    const adRoiScore = input.adSpend > 0 ? Math.min(((input.adRevenue - input.adSpend) / input.adSpend) / 5, 1) : 0.5;

    const score = (
      ltvCacScore * 0.30 +
      marginScore * 0.25 +
      churnScore * 0.20 +
      aiCostScore * 0.15 +
      adRoiScore * 0.10
    ) * 100;

    return {
      ltv: Math.round(ltv),
      churnRate: parseFloat(churnRate.toFixed(2)),
      adRoi: parseFloat(adRoi.toFixed(2)),
      aiCostRatio,
      profitabilityScore: parseFloat(Math.max(0, Math.min(100, score)).toFixed(1)),
    };
  }

  private computeTrendDirection(entries: TrendEntry[], metricKey: string): 'improving' | 'declining' | 'stable' | 'mixed' {
    const improvingUp = ['revenuePerUser', 'ltv', 'grossMargin', 'retentionRate', 'adRoi', 'cashFlow', 'revenue', 'profitabilityScore'];
    const improvingDown = ['churnRate', 'aiCostRatio', 'cac', 'supportCost', 'costPerInference'];
    const upIsGood = improvingUp.includes(metricKey);
    const improving = improvingUp.includes(metricKey) || improvingDown.includes(metricKey);
    if (!improving) return 'stable';
    if (entries.length < 2) return 'stable';
    const changes = entries.filter(e => e.delta !== null).map(e => e.delta!);
    if (changes.length === 0) return 'stable';
    const positive = changes.filter(d => d > 0).length;
    const negative = changes.filter(d => d < 0).length;
    if (positive > 0 && negative === 0) return upIsGood ? 'improving' : 'declining';
    if (negative > 0 && positive === 0) return upIsGood ? 'declining' : 'improving';
    const ratio = positive / Math.max(negative, 1);
    if (ratio >= 2) return upIsGood ? 'improving' : 'declining';
    if (ratio <= 0.5) return upIsGood ? 'declining' : 'improving';
    return 'mixed';
  }

  private async load(): Promise<void> {
    const path = join(this.dataDir, 'snapshots.jsonl');
    if (!existsSync(path)) return;
    const content = await readFile(path, 'utf-8');
    const lines = content.split('\n').filter(l => l.trim());
    for (const line of lines) {
      try {
        const parsed = JSON.parse(line);
        const snap = MetricSnapshotSchema.parse(parsed);
        this.snapshots.set(snap.id, snap);
      } catch {
        // skip malformed lines
      }
    }
  }

  private async flush(): Promise<void> {
    if (!this.dirty) return;
    this.dirty = false;
    const path = join(this.dataDir, 'snapshots.jsonl');
    const lines: string[] = [];
    for (const snap of this.snapshots.values()) lines.push(JSON.stringify(snap));
    await writeFile(path, lines.join('\n') + '\n', 'utf-8');
  }

  private async ensureInit(): Promise<void> {
    if (!this.initPromise) await this.init();
    else await this.initPromise;
  }

  private async runMutex<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const existing = this.mutex.get(key) || Promise.resolve();
    const next = existing.then(fn, fn);
    this.mutex.set(key, next.then(() => {}, () => {}));
    return next;
  }
}

const ALL_METRIC_STATS_KEYS = [
  ...METRIC_INPUT_FIELDS, 'ltv', 'churnRate', 'adRoi', 'profitabilityScore', 'aiCostRatio',
];
