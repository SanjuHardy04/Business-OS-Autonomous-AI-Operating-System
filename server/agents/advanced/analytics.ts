import { z } from 'zod';

// ─── Schemas ──────────────────────────────────────────────────────

export const PerfRecordSchema = z.object({
  id: z.string().min(1).max(64),
  agentId: z.string().min(1).max(64),
  taskId: z.string().min(1).max(64),
  eventType: z.enum(['start', 'complete', 'fail', 'error']),
  tokensIn: z.number().int().nonnegative().default(0),
  tokensOut: z.number().int().nonnegative().default(0),
  cost: z.number().nonnegative().default(0),
  latencyMs: z.number().nonnegative().default(0),
  success: z.boolean().default(true),
  errorMessage: z.string().default(''),
  timestamp: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).default({}),
});
export type PerfRecord = z.infer<typeof PerfRecordSchema>;
export type CreatePerfRecordInput = z.input<typeof PerfRecordSchema>;

export const MetricWindowSchema = z.object({
  label: z.enum(['5min', '1hr', '24hr', '7d', 'all']),
  tasksCompleted: z.number().int().nonnegative().default(0),
  tasksFailed: z.number().int().nonnegative().default(0),
  tasksErrored: z.number().int().nonnegative().default(0),
  totalTokens: z.number().int().nonnegative().default(0),
  avgResponseTime: z.number().nonnegative().default(0),
  avgCost: z.number().nonnegative().default(0),
  maxCost: z.number().nonnegative().default(0),
  minCost: z.number().nonnegative().default(0),
  maxLatencyMs: z.number().nonnegative().default(0),
  minLatencyMs: z.number().nonnegative().default(0),
  totalRuns: z.number().int().nonnegative().default(0),
  successRate: z.number().min(0).max(100).default(100),
  errorRate: z.number().min(0).max(100).default(0),
});
export type MetricWindow = z.infer<typeof MetricWindowSchema>;

export const AgentMetricsSchema = z.object({
  agentId: z.string(),
  windows: z.array(MetricWindowSchema).default([]),
});
export type AgentMetrics = z.infer<typeof AgentMetricsSchema>;

export const AnalyticsStatsSchema = z.object({
  totalRecords: z.number().int().nonnegative(),
  agentsTracked: z.number().int().nonnegative(),
  windowsGenerated: z.number().int().nonnegative(),
});
export type AnalyticsStats = z.infer<typeof AnalyticsStatsSchema>;

export const AnalyticsHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded']),
  agentsTracked: z.number().int().nonnegative(),
  totalRecords: z.number().int().nonnegative(),
});
export type AnalyticsHealth = z.infer<typeof AnalyticsHealthSchema>;

const WINDOW_LABELS: MetricWindow['label'][] = ['5min', '1hr', '24hr', '7d', 'all'];

// ─── Helpers ──────────────────────────────────────────────────────

function getWindowMs(label: MetricWindow['label']): number {
  switch (label) {
    case '5min': return 5 * 60 * 1000;
    case '1hr': return 60 * 60 * 1000;
    case '24hr': return 24 * 60 * 60 * 1000;
    case '7d': return 7 * 24 * 60 * 60 * 1000;
    case 'all': return Infinity;
  }
}

function avg(nums: number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function computeWindow(records: PerfRecord[]): MetricWindow {
  const completed = records.filter(r => r.eventType === 'complete');
  const failed = records.filter(r => r.eventType === 'fail');
  const errored = records.filter(r => r.eventType === 'error');
  const total = completed.length + failed.length + errored.length;
  const costs = records.map(r => r.cost);
  const latencies = records.map(r => r.latencyMs);
  const successN = records.filter(r => r.success).length;

  return {
    label: 'all',
    tasksCompleted: completed.length,
    tasksFailed: failed.length,
    tasksErrored: errored.length,
    totalTokens: records.reduce((s, r) => s + r.tokensIn + r.tokensOut, 0),
    avgResponseTime: avg(latencies),
    avgCost: avg(costs),
    maxCost: costs.length > 0 ? Math.max(...costs) : 0,
    minCost: costs.length > 0 ? Math.min(...costs) : 0,
    maxLatencyMs: latencies.length > 0 ? Math.max(...latencies) : 0,
    minLatencyMs: latencies.length > 0 ? Math.min(...latencies) : 0,
    totalRuns: total,
    successRate: total > 0 ? (successN / total) * 100 : 100,
    errorRate: total > 0 ? (errored.length / total) * 100 : 0,
  };
}

// ─── Engine ────────────────────────────────────────────────────────

export class AgentPerformanceAnalytics {
  private records: PerfRecord[] = [];

  // ─── Record ───────────────────────────────────────────────────

  record(input: CreatePerfRecordInput): PerfRecord {
    const parsed = PerfRecordSchema.parse({
      ...input,
      timestamp: input.timestamp ?? new Date().toISOString(),
    });
    this.records.push(parsed);
    return { ...parsed };
  }

  recordBatch(inputs: CreatePerfRecordInput[]): PerfRecord[] {
    return inputs.map(i => this.record(i));
  }

  getRecords(agentId?: string): PerfRecord[] {
    if (agentId) {
      return this.records.filter(r => r.agentId === agentId).map(r => ({ ...r }));
    }
    return this.records.map(r => ({ ...r }));
  }

  // ─── Metrics ─────────────────────────────────────────────────

  getAgentMetrics(agentId: string): AgentMetrics {
    const agentRecords = this.records.filter(r => r.agentId === agentId);
    const now = Date.now();
    const windows: MetricWindow[] = WINDOW_LABELS.map(label => {
      const ms = getWindowMs(label);
      const filtered = ms === Infinity
        ? agentRecords
        : agentRecords.filter(r => {
            const t = new Date(r.timestamp || now).getTime();
            return now - t <= ms;
          });
      const w = computeWindow(filtered);
      w.label = label;
      return w;
    });
    return { agentId, windows };
  }

  getAllMetrics(): AgentMetrics[] {
    const agentIds = [...new Set(this.records.map(r => r.agentId))];
    return agentIds.map(id => this.getAgentMetrics(id));
  }

  // ─── Time Series ──────────────────────────────────────────────

  getTimeSeries(agentId: string, metric: keyof PerfRecord, bucketMs: number = 5 * 60 * 1000): Array<{ time: string; value: number }> {
    const agentRecords = this.records
      .filter(r => r.agentId === agentId)
      .sort((a, b) => (a.timestamp || '').localeCompare(b.timestamp || ''));

    if (agentRecords.length === 0 || metric === 'id' || metric === 'agentId' || metric === 'taskId' || metric === 'eventType' || metric === 'errorMessage' || metric === 'metadata' || metric === 'timestamp') {
      return [];
    }

    const buckets: Map<number, number[]> = new Map();
    for (const r of agentRecords) {
      const t = new Date(r.timestamp || 0).getTime();
      const bucket = Math.floor(t / bucketMs) * bucketMs;
      const val = Number(r[metric as keyof typeof r] ?? 0);
      if (!buckets.has(bucket)) buckets.set(bucket, []);
      buckets.get(bucket)!.push(val);
    }

    return Array.from(buckets.entries())
      .sort(([a], [b]) => a - b)
      .map(([time, vals]) => ({
        time: new Date(time).toISOString(),
        value: avg(vals),
      }));
  }

  // ─── Stats & Health ───────────────────────────────────────────

  getStats(): AnalyticsStats {
    const agentIds = [...new Set(this.records.map(r => r.agentId))];
    const windows = this.getAllMetrics().reduce((s, m) => s + m.windows.length, 0);
    return {
      totalRecords: this.records.length,
      agentsTracked: agentIds.length,
      windowsGenerated: windows,
    };
  }

  getHealth(): AnalyticsHealth {
    const agentIds = [...new Set(this.records.map(r => r.agentId))];
    return {
      status: this.records.length > 0 ? 'healthy' : 'degraded',
      agentsTracked: agentIds.length,
      totalRecords: this.records.length,
    };
  }

  // ─── Data ─────────────────────────────────────────────────────

  exportData(): { records: PerfRecord[] } {
    return { records: this.records.map(r => ({ ...r })) };
  }

  importData(data: { records?: PerfRecord[] }): { imported: number } {
    let imported = 0;
    if (data.records) {
      for (const r of data.records) {
        const parsed = PerfRecordSchema.parse(r);
        this.records.push(parsed);
        imported++;
      }
    }
    return { imported };
  }

  clear(): void {
    this.records = [];
  }
}

export const agentPerformanceAnalytics = new AgentPerformanceAnalytics();
