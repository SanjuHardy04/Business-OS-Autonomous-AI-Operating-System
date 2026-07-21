import { randomUUID } from 'crypto';
import { z } from 'zod';

// ─── Types (Zod) ────────────────────────────────────────────────
export const HealthMetricSchema = z.object({
  timestamp: z.string(),
  success: z.boolean(),
  latencyMs: z.number().nonnegative(),
  cost: z.number().nonnegative(),
});
export type HealthMetric = z.infer<typeof HealthMetricSchema>;

export const HealthThresholdSchema = z.object({
  minSuccessRate: z.number().min(0).max(1).default(0.6),
  maxLatencyMs: z.number().nonnegative().default(10000),
  maxCost: z.number().nonnegative().default(1.0),
  minTotalRuns: z.number().int().nonnegative().default(5),
});
export type HealthThreshold = z.infer<typeof HealthThresholdSchema>;

export const HealthConfigSchema = z.object({
  windowSize: z.number().int().min(1).max(1000).default(100),
  checkIntervalMs: z.number().nonnegative().default(60000),
  thresholds: HealthThresholdSchema.optional(),
}).transform(c => ({
  ...c,
  thresholds: c.thresholds ?? HealthThresholdSchema.parse({}),
}));
export type HealthConfig = z.infer<typeof HealthConfigSchema>;

export const AgentHealthRecordSchema = z.object({
  agentId: z.string().min(1),
  metrics: z.array(HealthMetricSchema),
  windowSize: z.number().int(),
  successfulRuns: z.number().int().nonnegative(),
  failedRuns: z.number().int().nonnegative(),
  totalRuns: z.number().int().nonnegative(),
  avgLatencyMs: z.number().nonnegative(),
  avgCost: z.number().nonnegative(),
  score: z.number().min(0).max(100),
  replacementAgentId: z.string().optional(),
  replacedAt: z.string().optional(),
  lastRunAt: z.string().nullable(),
  updatedAt: z.string(),
});
export type AgentHealthRecord = z.infer<typeof AgentHealthRecordSchema>;

export type HealthStatus = 'healthy' | 'degraded' | 'critical';

export const HealthScoreResultSchema = z.object({
  agentId: z.string(),
  score: z.number().min(0).max(100),
  status: z.enum(['healthy', 'degraded', 'critical']),
  totalRuns: z.number().int(),
  successRate: z.number(),
  avgLatencyMs: z.number(),
  avgCost: z.number(),
  breakdown: z.object({
    latencyScore: z.number().min(0).max(100),
    successScore: z.number().min(0).max(100),
    costScore: z.number().min(0).max(100),
    volumeScore: z.number().min(0).max(100),
  }),
  replacementAgentId: z.string().optional(),
});
export type HealthScoreResult = z.infer<typeof HealthScoreResultSchema>;

export const HealthAlertSchema = z.object({
  id: z.string(),
  agentId: z.string(),
  reason: z.string(),
  score: z.number(),
  timestamp: z.string(),
});
export type HealthAlert = z.infer<typeof HealthAlertSchema>;

export const ReplacementResultSchema = z.object({
  replaced: z.boolean(),
  sourceAgentId: z.string(),
  backupAgentId: z.string(),
  reason: z.string(),
  timestamp: z.string(),
});
export type ReplacementResult = z.infer<typeof ReplacementResultSchema>;

export const HealthStatsSchema = z.object({
  totalMonitored: z.number().int(),
  healthy: z.number().int(),
  degraded: z.number().int(),
  critical: z.number().int(),
  replaced: z.number().int(),
  avgScore: z.number(),
  totalRuns: z.number().int(),
  totalAlerts: z.number().int(),
});
export type HealthStats = z.infer<typeof HealthStatsSchema>;

// ─── Config defaults ────────────────────────────────────────────
export const DEFAULT_HEALTH_CONFIG: HealthConfig = {
  windowSize: 100,
  checkIntervalMs: 60000,
  thresholds: { minSuccessRate: 0.6, maxLatencyMs: 10000, maxCost: 1.0, minTotalRuns: 5 },
};

// ─── Engine ─────────────────────────────────────────────────────
export class AgentHealthMonitor {
  private records = new Map<string, AgentHealthRecord>();
  private alerts: HealthAlert[] = [];
  private maxAlerts = 500;
  private defaultConfig: HealthConfig;

  constructor(config?: Partial<HealthConfig>) {
    this.defaultConfig = HealthConfigSchema.parse(config ?? {});
  }

  private generateId(): string {
    return randomUUID().slice(0, 8);
  }

  private getOrCreateRecord(agentId: string): AgentHealthRecord {
    const existing = this.records.get(agentId);
    if (existing) return existing;
    const record: AgentHealthRecord = {
      agentId,
      metrics: [],
      windowSize: this.defaultConfig.windowSize,
      successfulRuns: 0,
      failedRuns: 0,
      totalRuns: 0,
      avgLatencyMs: 0,
      avgCost: 0,
      score: 100,
      lastRunAt: null,
      updatedAt: new Date().toISOString(),
    };
    this.records.set(agentId, record);
    return record;
  }

  private clampWindow(metrics: HealthMetric[], windowSize: number): HealthMetric[] {
    if (metrics.length <= windowSize) return metrics;
    return metrics.slice(metrics.length - windowSize);
  }

  private computeLatencyScore(avgLatencyMs: number, threshold: HealthThreshold): number {
    if (avgLatencyMs <= 0) return 100;
    if (avgLatencyMs >= threshold.maxLatencyMs * 2) return 0;
    return Math.round(100 - (avgLatencyMs / threshold.maxLatencyMs) * 50);
  }

  private computeSuccessScore(successRate: number, threshold: HealthThreshold): number {
    if (successRate >= 0.95) return 100;
    if (successRate <= threshold.minSuccessRate) return 0;
    return Math.round((successRate - threshold.minSuccessRate) / (0.95 - threshold.minSuccessRate) * 100);
  }

  private computeCostScore(avgCost: number, threshold: HealthThreshold): number {
    if (avgCost <= 0) return 100;
    if (avgCost >= threshold.maxCost * 2) return 0;
    return Math.round(100 - (avgCost / threshold.maxCost) * 50);
  }

  private computeVolumeScore(totalRuns: number, threshold: HealthThreshold): number {
    if (totalRuns >= threshold.minTotalRuns * 4) return 100;
    if (totalRuns <= 0) return 0;
    return Math.round((totalRuns / (threshold.minTotalRuns * 4)) * 100);
  }

  private computeStatus(score: number): HealthStatus {
    if (score >= 70) return 'healthy';
    if (score >= 40) return 'degraded';
    return 'critical';
  }

  private addAlert(agentId: string, reason: string, score: number): void {
    const alert: HealthAlert = {
      id: this.generateId(),
      agentId,
      reason,
      score,
      timestamp: new Date().toISOString(),
    };
    this.alerts.push(alert);
    if (this.alerts.length > this.maxAlerts) {
      this.alerts = this.alerts.slice(this.alerts.length - this.maxAlerts);
    }
  }

  recordRun(
    agentId: string,
    success: boolean,
    latencyMs: number,
    cost: number,
  ): AgentHealthRecord {
    const metric: HealthMetric = {
      timestamp: new Date().toISOString(),
      success,
      latencyMs,
      cost,
    };
    const record = this.getOrCreateRecord(agentId);
    record.metrics.push(metric);
    if (record.metrics.length > record.windowSize) {
      record.metrics = record.metrics.slice(record.metrics.length - record.windowSize);
    }

    if (success) record.successfulRuns++;
    else record.failedRuns++;
    record.totalRuns++;
    record.lastRunAt = metric.timestamp;

    record.avgLatencyMs = Math.round(
      record.metrics.reduce((s, m) => s + m.latencyMs, 0) / record.metrics.length,
    );
    record.avgCost =
      Math.round(record.metrics.reduce((s, m) => s + m.cost, 0) / record.metrics.length * 1000) / 1000;

    const threshold = this.defaultConfig.thresholds;
    const successRate = record.totalRuns > 0
      ? record.successfulRuns / record.totalRuns
      : 1;
    const latencyScore = this.computeLatencyScore(record.avgLatencyMs, threshold);
    const successScore = this.computeSuccessScore(successRate, threshold);
    const costScore = this.computeCostScore(record.avgCost, threshold);
    const volumeScore = this.computeVolumeScore(record.totalRuns, threshold);

    record.score = Math.round(
      latencyScore * 0.2 + successScore * 0.4 + costScore * 0.2 + volumeScore * 0.1,
    );
    record.updatedAt = metric.timestamp;
    this.records.set(agentId, record);

    const status = this.computeStatus(record.score);
    if (status === 'critical' && record.totalRuns >= threshold.minTotalRuns) {
      this.addAlert(agentId, `Agent health is critical (score: ${record.score})`, record.score);
    } else if (status === 'degraded' && record.totalRuns >= threshold.minTotalRuns) {
      this.addAlert(agentId, `Agent health is degraded (score: ${record.score})`, record.score);
    }

    return record;
  }

  getScore(agentId: string): HealthScoreResult | null {
    const record = this.records.get(agentId);
    if (!record) return null;
    const threshold = this.defaultConfig.thresholds;
    const successRate = record.totalRuns > 0
      ? Math.round((record.successfulRuns / record.totalRuns) * 1000) / 1000
      : 1;
    const latencyScore = this.computeLatencyScore(record.avgLatencyMs, threshold);
    const successScore = this.computeSuccessScore(successRate, threshold);
    const costScore = this.computeCostScore(record.avgCost, threshold);
    const volumeScore = this.computeVolumeScore(record.totalRuns, threshold);

    return HealthScoreResultSchema.parse({
      agentId: record.agentId,
      score: record.score,
      status: this.computeStatus(record.score),
      totalRuns: record.totalRuns,
      successRate,
      avgLatencyMs: record.avgLatencyMs,
      avgCost: record.avgCost,
      breakdown: { latencyScore, successScore, costScore, volumeScore },
      replacementAgentId: record.replacementAgentId,
    });
  }

  getScores(): HealthScoreResult[] {
    return Array.from(this.records.keys())
      .map(id => this.getScore(id))
      .filter((s): s is HealthScoreResult => s !== null);
  }

  getRecord(agentId: string): AgentHealthRecord | undefined {
    return this.records.get(agentId);
  }

  getAllRecords(): AgentHealthRecord[] {
    return Array.from(this.records.values());
  }

  getAlerts(limit?: number): HealthAlert[] {
    const sorted = [...this.alerts].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );
    return limit ? sorted.slice(0, limit) : sorted;
  }

  replaceAgent(sourceAgentId: string, backupAgentId: string): ReplacementResult {
    const record = this.getOrCreateRecord(sourceAgentId);
    const alreadyReplaced = !!record.replacementAgentId;
    const reason = alreadyReplaced
      ? `Agent already replaced by ${record.replacementAgentId}`
      : `Underperforming (score: ${record.score}) — replaced by ${backupAgentId}`;
    record.replacementAgentId = backupAgentId;
    record.replacedAt = new Date().toISOString();
    record.updatedAt = record.replacedAt;
    this.records.set(sourceAgentId, record);

    this.addAlert(
      sourceAgentId,
      `Agent replaced by ${backupAgentId} (score: ${record.score})`,
      record.score,
    );

    return ReplacementResultSchema.parse({
      replaced: !alreadyReplaced,
      sourceAgentId,
      backupAgentId,
      reason,
      timestamp: record.replacedAt,
    });
  }

  checkAndReplace(sourceAgentId: string, backupAgentId: string): ReplacementResult | null {
    const score = this.getScore(sourceAgentId);
    if (!score) return null;
    if (score.status === 'critical') {
      return this.replaceAgent(sourceAgentId, backupAgentId);
    }
    return ReplacementResultSchema.parse({
      replaced: false,
      sourceAgentId,
      backupAgentId,
      reason: `Agent is ${score.status} (score: ${score.score}) — no replacement needed`,
      timestamp: new Date().toISOString(),
    });
  }

  removeAgent(agentId: string): boolean {
    return this.records.delete(agentId);
  }

  resetAgent(agentId: string): boolean {
    const record = this.records.get(agentId);
    if (!record) return false;
    this.records.set(agentId, {
      agentId,
      metrics: [],
      windowSize: this.defaultConfig.windowSize,
      successfulRuns: 0,
      failedRuns: 0,
      totalRuns: 0,
      avgLatencyMs: 0,
      avgCost: 0,
      score: 100,
      lastRunAt: null,
      updatedAt: new Date().toISOString(),
    });
    return true;
  }

  getStats(): HealthStats {
    const scores = this.getScores();
    const replaced = Array.from(this.records.values()).filter(r => r.replacementAgentId).length;
    return HealthStatsSchema.parse({
      totalMonitored: this.records.size,
      healthy: scores.filter(s => s.status === 'healthy').length,
      degraded: scores.filter(s => s.status === 'degraded').length,
      critical: scores.filter(s => s.status === 'critical').length,
      replaced,
      avgScore: scores.length > 0
        ? Math.round(scores.reduce((s, r) => s + r.score, 0) / scores.length)
        : 100,
      totalRuns: Array.from(this.records.values()).reduce((s, r) => s + r.totalRuns, 0),
      totalAlerts: this.alerts.length,
    });
  }

  exportData(): { records: AgentHealthRecord[]; alerts: HealthAlert[]; config: HealthConfig } {
    return {
      records: Array.from(this.records.values()),
      alerts: this.alerts,
      config: this.defaultConfig,
    };
  }

  importData(data: { records: AgentHealthRecord[]; alerts?: HealthAlert[] }): number {
    let count = 0;
    for (const record of data.records) {
      if (AgentHealthRecordSchema.safeParse(record).success) {
        this.records.set(record.agentId, record);
        count++;
      }
    }
    if (data.alerts) {
      this.alerts = data.alerts;
    }
    return count;
  }

  clear(): void {
    this.records.clear();
    this.alerts = [];
  }
}

export const agentHealthMonitor = new AgentHealthMonitor();
