import { z } from 'zod';
import { ragPatternRegistry, RagPatternCategoryEnum } from './rag-patterns';
import type { RagContext, RagResult } from './rag-patterns';

// ============================================================
// 1. Zod Schemas & Types
// ============================================================

export const FailureTypeEnum = z.enum([
  'zero_recall',
  'low_similarity',
  'quality_degradation',
  'high_latency',
  'routing_error',
  'convergence_failure',
  'dead_chunk',
]);
export type FailureType = z.infer<typeof FailureTypeEnum>;

export const FAILURE_TYPE_LABELS: Record<FailureType, string> = {
  zero_recall: 'Zero Recall',
  low_similarity: 'Low Similarity',
  quality_degradation: 'Quality Degradation',
  high_latency: 'High Latency',
  routing_error: 'Routing Error',
  convergence_failure: 'Convergence Failure',
  dead_chunk: 'Dead Chunk',
};

export const SeverityEnum = z.enum(['critical', 'warning', 'info']);
export type Severity = z.infer<typeof SeverityEnum>;

export const RagDiagnosticsConfigSchema = z.object({
  enabled: z.boolean().default(false),
  maxEvents: z.number().int().min(10).max(10000).default(500),
  lowScoreThreshold: z.number().min(0).max(1).default(0.3),
  latencyThresholdMs: z.number().int().min(100).max(60000).default(5000),
  qualityDegradationRatio: z.number().min(0.1).max(1).default(0.4),
  cooldownMs: z.number().int().min(0).default(60000),
  maxRemediationAttempts: z.number().int().min(1).max(10).default(3),
});
export type RagDiagnosticsConfig = z.infer<typeof RagDiagnosticsConfigSchema>;

export const DiagnosticEventSchema = z.object({
  id: z.string(),
  patternName: z.string(),
  failureType: FailureTypeEnum,
  severity: SeverityEnum,
  message: z.string(),
  query: z.string(),
  avgScore: z.number().min(0).max(1).default(0),
  latencyMs: z.number().int().nonnegative().default(0),
  metadata: z.record(z.string(), z.unknown()).default({}),
  timestamp: z.string(),
  acknowledged: z.boolean().default(false),
  acknowledgedAt: z.string().optional(),
  acknowledgedBy: z.string().optional(),
});
export type DiagnosticEvent = z.infer<typeof DiagnosticEventSchema>;

export const DiagnosticsStatsSchema = z.object({
  totalEvents: z.number().int().nonnegative(),
  unacknowledged: z.number().int().nonnegative(),
  critical: z.number().int().nonnegative(),
  warning: z.number().int().nonnegative(),
  info: z.number().int().nonnegative(),
  patternsTracked: z.number().int().nonnegative(),
  patternsWithFailures: z.number().int().nonnegative(),
  remediationsSuggested: z.number().int().nonnegative(),
  lastCheckAt: z.string().nullable(),
});
export type DiagnosticsStats = z.infer<typeof DiagnosticsStatsSchema>;

export const DiagnosticsHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'error']),
  eventsStored: z.number().int().nonnegative(),
  maxEvents: z.number().int().nonnegative(),
  enabled: z.boolean(),
  uptimeMs: z.number().nonnegative(),
});
export type DiagnosticsHealth = z.infer<typeof DiagnosticsHealthSchema>;

export const PatternStatsSchema = z.object({
  patternName: z.string(),
  totalExecutions: z.number().int().nonnegative(),
  totalFailures: z.number().int().nonnegative(),
  avgScore: z.number().min(0).max(1).default(0),
  avgLatencyMs: z.number().nonnegative().default(0),
  recentScores: z.array(z.number().min(0).max(1)).default([]),
  lastExecutionAt: z.string().nullable(),
  failureRate: z.number().min(0).max(1).default(0),
});
export type PatternStats = z.infer<typeof PatternStatsSchema>;

export const MonitorInputSchema = z.object({
  patternName: z.string().min(1),
  context: z.record(z.string(), z.unknown()),
});
export type MonitorInput = z.infer<typeof MonitorInputSchema>;

export const MonitorOutputSchema = z.object({
  result: z.record(z.string(), z.unknown()),
  eventsGenerated: z.number().int().nonnegative(),
  diagnosticsSummary: z.string(),
});
export type MonitorOutput = z.infer<typeof MonitorOutputSchema>;

export const RemediateInputSchema = z.object({
  query: z.string().min(1),
  failedPatternName: z.string().min(1),
  context: z.record(z.string(), z.unknown()).default({}),
});
export type RemediateInput = z.infer<typeof RemediateInputSchema>;

export const RemediateOutputSchema = z.object({
  recommendedPattern: z.string(),
  alternativePatterns: z.array(z.string()).default([]),
  confidence: z.number().min(0).max(1),
  reason: z.string(),
});
export type RemediateOutput = z.infer<typeof RemediateOutputSchema>;

// ============================================================
// 2. Engine
// ============================================================

export class RagDiagnosticsEngine {
  private config: RagDiagnosticsConfig;
  private events: DiagnosticEvent[] = [];
  private patternStats = new Map<string, PatternStats>();
  private lastFired = new Map<string, number>();
  private startTime = Date.now();
  private remediationCount = 0;

  constructor(config?: Partial<RagDiagnosticsConfig>) {
    this.config = RagDiagnosticsConfigSchema.parse(config ?? {});
  }

  updateConfig(config: Partial<RagDiagnosticsConfig>): RagDiagnosticsConfig {
    this.config = RagDiagnosticsConfigSchema.parse({ ...this.config, ...config });
    return this.config;
  }

  getConfig(): RagDiagnosticsConfig {
    return { ...this.config };
  }

  private generateId(): string {
    return `diag_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  private cooldownActive(patternName: string, failureType: FailureType): boolean {
    const key = `${patternName}:${failureType}`;
    const last = this.lastFired.get(key);
    if (!last) return false;
    return Date.now() - last < this.config.cooldownMs;
  }

  private emit(
    patternName: string,
    failureType: FailureType,
    severity: Severity,
    message: string,
    query: string,
    avgScore: number,
    latencyMs: number,
    metadata: Record<string, unknown> = {},
  ): void {
    const key = `${patternName}:${failureType}`;
    if (this.cooldownActive(patternName, failureType)) return;

    this.lastFired.set(key, Date.now());

    const event: DiagnosticEvent = {
      id: this.generateId(),
      patternName,
      failureType,
      severity,
      message,
      query,
      avgScore,
      latencyMs,
      metadata,
      timestamp: new Date().toISOString(),
      acknowledged: false,
    };

    this.events.push(event);
    if (this.events.length > this.config.maxEvents) {
      this.events = this.events.slice(this.events.length - this.config.maxEvents);
    }
  }

  private ensurePatternStats(patternName: string): PatternStats {
    let stats = this.patternStats.get(patternName);
    if (!stats) {
      stats = {
        patternName,
        totalExecutions: 0,
        totalFailures: 0,
        avgScore: 0,
        avgLatencyMs: 0,
        recentScores: [],
        lastExecutionAt: null,
        failureRate: 0,
      };
      this.patternStats.set(patternName, stats);
    }
    return stats;
  }

  private recordExecution(patternName: string, score: number, latencyMs: number): void {
    const stats = this.ensurePatternStats(patternName);
    stats.totalExecutions++;
    const prevTotal = stats.totalExecutions - 1;
    stats.avgScore = ((stats.avgScore * prevTotal) + score) / stats.totalExecutions;
    stats.avgLatencyMs = ((stats.avgLatencyMs * prevTotal) + latencyMs) / stats.totalExecutions;
    stats.recentScores.push(score);
    if (stats.recentScores.length > 50) stats.recentScores = stats.recentScores.slice(-50);
    stats.lastExecutionAt = new Date().toISOString();
  }

  private recordFailure(patternName: string): void {
    const stats = this.ensurePatternStats(patternName);
    stats.totalFailures++;
    stats.failureRate = stats.totalExecutions > 0 ? stats.totalFailures / stats.totalExecutions : 0;
  }

  // ── Detectors ────────────────────────────────────────────

  zeroRecallDetector(patternName: string, result: RagResult, query: string): void {
    if (result.totalResults > 0) return;
    this.emit(
      patternName, 'zero_recall', 'critical',
      `Zero recall: '${patternName}' returned 0 results for query: "${query.slice(0, 80)}"`,
      query, 0, result.queryTimeMs,
      { patternName, totalResults: result.totalResults },
    );
  }

  lowSimilarityDetector(patternName: string, result: RagResult, query: string): void {
    if (result.results.length === 0) return;
    const avgScore = result.results.reduce((s, r) => s + r.relevanceScore, 0) / result.results.length;
    const worstScore = Math.min(...result.results.map(r => r.relevanceScore));
    if (avgScore >= this.config.lowScoreThreshold) return;
    this.emit(
      patternName, 'low_similarity', 'warning',
      `Low similarity: avg ${avgScore.toFixed(3)} (threshold: ${this.config.lowScoreThreshold}, worst: ${worstScore.toFixed(3)}) for query: "${query.slice(0, 80)}"`,
      query, avgScore, result.queryTimeMs,
      { avgScore, worstScore, threshold: this.config.lowScoreThreshold, totalResults: result.totalResults },
    );
  }

  qualityDegradationDetector(patternName: string, result: RagResult, query: string): void {
    const stats = this.patternStats.get(patternName);
    if (!stats || stats.totalExecutions < 2) return;
    const avgScore = result.results.length > 0
      ? result.results.reduce((s, r) => s + r.relevanceScore, 0) / result.results.length
      : 0;
    if (stats.avgScore <= 0) return;
    const dropRatio = 1 - (avgScore / stats.avgScore);
    if (dropRatio < this.config.qualityDegradationRatio) return;
    this.emit(
      patternName, 'quality_degradation', 'critical',
      `Quality degradation: score dropped ${(dropRatio * 100).toFixed(1)}% (current: ${avgScore.toFixed(3)}, baseline: ${stats.avgScore.toFixed(3)})`,
      query, avgScore, result.queryTimeMs,
      { currentAvg: avgScore, baselineAvg: stats.avgScore, dropRatio, threshold: this.config.qualityDegradationRatio },
    );
  }

  highLatencyDetector(patternName: string, result: RagResult, query: string): void {
    if (result.queryTimeMs < this.config.latencyThresholdMs) return;
    const overBy = result.queryTimeMs - this.config.latencyThresholdMs;
    this.emit(
      patternName, 'high_latency', 'warning',
      `High latency: ${result.queryTimeMs}ms (threshold: ${this.config.latencyThresholdMs}ms, over by ${overBy}ms)`,
      query, 0, result.queryTimeMs,
      { latencyMs: result.queryTimeMs, threshold: this.config.latencyThresholdMs, overByMs: overBy },
    );
  }

  routingErrorDetector(patternName: string, result: RagResult, query: string): void {
    if (result.results.length > 0) return;
    const alternativePatterns = ragPatternRegistry.list().filter(p => p.name !== patternName);
    let bestCandidates = 0;
    for (const alt of alternativePatterns) {
      try {
        const altContext = ragPatternRegistry.get(patternName) !== undefined ? {} : {};
        void altContext;
      } catch {
        continue;
      }
    }
    void bestCandidates;
    const errorHint = result.searchMethod ? ` (search: ${result.searchMethod})` : '';
    this.emit(
      patternName, 'routing_error', 'info',
      `Routing error: '${patternName}' returned 0 results${errorHint} — possible wrong pattern or database selected`,
      query, 0, result.queryTimeMs,
      { patternName, searchMethod: result.searchMethod, totalResults: result.totalResults },
    );
  }

  convergenceFailureDetector(patternName: string, result: RagResult, query: string): void {
    if (result.iterations <= 1) return;
    const avgScore = result.results.length > 0
      ? result.results.reduce((s, r) => s + r.relevanceScore, 0) / result.results.length
      : 0;
    const convergenceThreshold = 0.5;
    if (avgScore >= convergenceThreshold) return;
    this.emit(
      patternName, 'convergence_failure', 'warning',
      `Convergence failure: ${result.iterations} iterations with avg score ${avgScore.toFixed(3)} (threshold: ${convergenceThreshold})`,
      query, avgScore, result.queryTimeMs,
      { iterations: result.iterations, avgScore, convergenceThreshold, subQueries: result.subQueries },
    );
  }

  deadChunkDetector(patternName: string, result: RagResult, query: string): void {
    const knownPatterns = ragPatternRegistry.listNames();
    if (knownPatterns.length === 0) return;
    const candidateChunks = result.results
      .filter(r => r.relevanceScore < 0.1 && r.entry?.id)
      .map(r => r.entry.id);
    if (candidateChunks.length === 0) return;
    this.emit(
      patternName, 'dead_chunk', 'info',
      `Dead chunk(s) detected: ${candidateChunks.length} chunk(s) with near-zero relevance returned by '${patternName}'`,
      query, 0, result.queryTimeMs,
      { patternName, deadChunkCount: candidateChunks.length, chunkIds: candidateChunks.slice(0, 10) },
    );
  }

  check(patternName: string, result: RagResult, query: string): DiagnosticEvent[] {
    if (!this.config.enabled) return [];
    const before = this.events.length;
    const avgScore = result.results.length > 0
      ? result.results.reduce((s, r) => s + r.relevanceScore, 0) / result.results.length
      : 0;
    this.recordExecution(patternName, avgScore, result.queryTimeMs);
    this.zeroRecallDetector(patternName, result, query);
    this.lowSimilarityDetector(patternName, result, query);
    this.qualityDegradationDetector(patternName, result, query);
    this.highLatencyDetector(patternName, result, query);
    this.routingErrorDetector(patternName, result, query);
    this.convergenceFailureDetector(patternName, result, query);
    this.deadChunkDetector(patternName, result, query);
    const newEvents = this.events.slice(before);
    if (newEvents.length > 0) this.recordFailure(patternName);
    return newEvents;
  }

  async monitor(patternName: string, context: RagContext): Promise<{ result: RagResult; events: DiagnosticEvent[] }> {
    const result = await ragPatternRegistry.apply(patternName, context);
    const events = this.check(patternName, result, context.query);
    return { result, events };
  }

  autoRemediate(query: string, failedPatternName: string, context?: Partial<RagContext>): RemediateOutput {
    if (this.remediationCount >= this.config.maxRemediationAttempts) {
      return {
        recommendedPattern: failedPatternName,
        alternativePatterns: [],
        confidence: 0,
        reason: 'Max remediation attempts reached',
      };
    }
    this.remediationCount++;
    const alternatives = ragPatternRegistry.list()
      .filter(p => p.name !== failedPatternName)
      .map(p => p.name);
    const bestPattern = ragPatternRegistry.selectBestForQuery(query, context);
    const recommended = bestPattern?.name ?? alternatives[0] ?? failedPatternName;
    const confidence = bestPattern ? 0.7 : 0.3;
    const reason = bestPattern
      ? `Found alternative pattern '${bestPattern.name}' (category: ${bestPattern.category}) with heuristic match`
      : alternatives.length > 0
        ? `No heuristic match — falling back to first available alternative`
        : `No alternatives available — staying with failed pattern`;
    return { recommendedPattern: recommended, alternativePatterns: alternatives, confidence, reason };
  }

  // ── CRUD ─────────────────────────────────────────────────

  getEvents(opts?: {
    patternName?: string;
    failureType?: string;
    severity?: string;
    limit?: number;
    since?: string;
  }): DiagnosticEvent[] {
    let result = [...this.events];
    if (opts?.patternName) result = result.filter(e => e.patternName === opts.patternName);
    if (opts?.failureType) result = result.filter(e => e.failureType === opts.failureType);
    if (opts?.severity) result = result.filter(e => e.severity === opts.severity);
    if (opts?.since) {
      const since = new Date(opts.since).getTime();
      result = result.filter(e => new Date(e.timestamp).getTime() >= since);
    }
    result.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    if (opts?.limit && opts.limit > 0) result = result.slice(0, opts.limit);
    return result;
  }

  acknowledge(id: string, by?: string): boolean {
    const event = this.events.find(e => e.id === id);
    if (!event) return false;
    event.acknowledged = true;
    event.acknowledgedAt = new Date().toISOString();
    event.acknowledgedBy = by;
    return true;
  }

  clearResolved(): number {
    const before = this.events.length;
    this.events = this.events.filter(e => !e.acknowledged);
    return before - this.events.length;
  }

  getPatternStats(patternName?: string): PatternStats[] {
    const all = [...this.patternStats.values()];
    if (patternName) return all.filter(s => s.patternName === patternName);
    return all;
  }

  // ── Stats / Health / Export / Import ─────────────────────

  getStats(): DiagnosticsStats {
    const unacknowledged = this.events.filter(e => !e.acknowledged);
    const patternsFailed = new Set(this.events.map(e => e.patternName));
    return DiagnosticsStatsSchema.parse({
      totalEvents: this.events.length,
      unacknowledged: unacknowledged.length,
      critical: unacknowledged.filter(e => e.severity === 'critical').length,
      warning: unacknowledged.filter(e => e.severity === 'warning').length,
      info: unacknowledged.filter(e => e.severity === 'info').length,
      patternsTracked: this.patternStats.size,
      patternsWithFailures: patternsFailed.size,
      remediationsSuggested: this.remediationCount,
      lastCheckAt: this.events.length > 0 ? this.events[this.events.length - 1].timestamp : null,
    });
  }

  health(): DiagnosticsHealth {
    const eventPressure = this.events.length / this.config.maxEvents;
    const status: DiagnosticsHealth['status'] = eventPressure > 0.9 ? 'error' : eventPressure > 0.7 ? 'degraded' : 'healthy';
    return {
      status,
      eventsStored: this.events.length,
      maxEvents: this.config.maxEvents,
      enabled: this.config.enabled,
      uptimeMs: Date.now() - this.startTime,
    };
  }

  exportData(): {
    events: DiagnosticEvent[];
    patternStats: Record<string, PatternStats>;
    config: RagDiagnosticsConfig;
  } {
    const patternStats: Record<string, PatternStats> = {};
    for (const [name, stats] of this.patternStats) patternStats[name] = stats;
    return { events: [...this.events], patternStats, config: this.config };
  }

  importData(data: {
    events?: DiagnosticEvent[];
    patternStats?: Record<string, PatternStats>;
  }): number {
    let count = 0;
    if (data.events) {
      for (const event of data.events) {
        const parsed = DiagnosticEventSchema.safeParse(event);
        if (parsed.success) {
          this.events.push(parsed.data);
          count++;
        }
      }
      if (this.events.length > this.config.maxEvents) {
        this.events = this.events.slice(this.events.length - this.config.maxEvents);
      }
    }
    if (data.patternStats) {
      for (const [name, stats] of Object.entries(data.patternStats)) {
        const parsed = PatternStatsSchema.safeParse(stats);
        if (parsed.success) this.patternStats.set(name, parsed.data);
      }
    }
    return count;
  }
}

// ============================================================
// 3. Singleton
// ============================================================

export const ragDiagnostics = new RagDiagnosticsEngine();
