import { z } from 'zod';
import { fireAlert } from '../../observability/alerts';

// ─── Zod Schemas ──────────────────────────────────────────────────

export const AnomalyEventSchema = z.object({
  id: z.string(),
  agentId: z.string(),
  detectorId: z.string(),
  type: z.string(),
  severity: z.enum(['critical', 'warning', 'info']),
  message: z.string(),
  value: z.number(),
  baseline: z.number(),
  deviation: z.number(),
  data: z.record(z.string(), z.unknown()).default({}),
  timestamp: z.string(),
  acknowledged: z.boolean().default(false),
  acknowledgedAt: z.string().optional(),
  acknowledgedBy: z.string().optional(),
});
export type AnomalyEvent = z.infer<typeof AnomalyEventSchema>;

export const DetectorConfigSchema = z.object({
  enabled: z.boolean().default(true),
  sensitivity: z.number().min(0).max(1).default(0.5),
  windowSize: z.number().int().min(3).max(1000).default(50),
  thresholdMultiplier: z.number().min(1).max(100).default(3),
  cooldownMs: z.number().int().min(0).default(60000),
});
export type DetectorConfig = z.infer<typeof DetectorConfigSchema>;

export const defaultDetectorConfig: DetectorConfig = {
  enabled: true,
  sensitivity: 0.5,
  windowSize: 50,
  thresholdMultiplier: 3,
  cooldownMs: 60000,
};

export const PerAgentConfigSchema = z.object({
  costSpike: DetectorConfigSchema.default(defaultDetectorConfig),
  errorSurge: DetectorConfigSchema.default(defaultDetectorConfig),
  latencyJump: DetectorConfigSchema.default(defaultDetectorConfig),
  toolCallDrift: DetectorConfigSchema.default(defaultDetectorConfig),
  volumeDrop: DetectorConfigSchema.default(defaultDetectorConfig),
});
export type PerAgentConfig = z.infer<typeof PerAgentConfigSchema>;

export const defaultPerAgentConfig: PerAgentConfig = {
  costSpike: { ...defaultDetectorConfig },
  errorSurge: { ...defaultDetectorConfig },
  latencyJump: { ...defaultDetectorConfig },
  toolCallDrift: { ...defaultDetectorConfig },
  volumeDrop: { ...defaultDetectorConfig },
};

export const AnomalyEngineConfigSchema = z.object({
  maxEvents: z.number().int().min(10).max(10000).default(500),
  defaultConfig: PerAgentConfigSchema.default(defaultPerAgentConfig),
  globalCooldownMs: z.number().int().min(0).default(30000),
});
export type AnomalyEngineConfig = z.infer<typeof AnomalyEngineConfigSchema>;

export const EngineStatsSchema = z.object({
  totalEvents: z.number().int(),
  unacknowledged: z.number().int(),
  critical: z.number().int(),
  warning: z.number().int(),
  info: z.number().int(),
  agentsTracked: z.number().int(),
  detectorsFired: z.record(z.string(), z.number()),
  lastCheckAt: z.string().nullable(),
});
export type EngineStats = z.infer<typeof EngineStatsSchema>;

export const EngineHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'error']),
  eventsStored: z.number().int(),
  maxEvents: z.number().int(),
  configCount: z.number().int(),
  uptimeMs: z.number(),
});
export type EngineHealth = z.infer<typeof EngineHealthSchema>;

// ─── Detector Input ───────────────────────────────────────────────

export interface DetectorInput {
  agentId: string;
  cost: number;
  latencyMs: number;
  success: boolean;
  toolCalls: number;
  tokensIn: number;
  tokensOut: number;
  timestamp: string;
}

export interface DetectorWindow {
  current: DetectorInput;
  history: DetectorInput[];
}

// ─── Engine ───────────────────────────────────────────────────────

export class AnomalyEngine {
  private events: AnomalyEvent[] = [];
  private configs = new Map<string, PerAgentConfig>();
  private lastFired = new Map<string, number>();
  private defaultConfig: PerAgentConfig;
  private config: AnomalyEngineConfig;
  private startTime = Date.now();
  private detectorCounts: Record<string, number> = {};

  constructor(config?: Partial<AnomalyEngineConfig>) {
    this.config = AnomalyEngineConfigSchema.parse(config ?? {});
    this.defaultConfig = this.config.defaultConfig;
  }

  private generateId(): string {
    return `anomaly_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  private getConfig(agentId: string): PerAgentConfig {
    return this.configs.get(agentId) ?? this.defaultConfig;
  }

  private cooldownActive(agentId: string, detectorId: string): boolean {
    const key = `${agentId}:${detectorId}`;
    const last = this.lastFired.get(key);
    if (!last) return false;
    return Date.now() - last < this.config.globalCooldownMs;
  }

  private emit(agentId: string, detectorId: string, type: string, severity: 'critical' | 'warning' | 'info', message: string, value: number, baseline: number, deviation: number, data: Record<string, unknown> = {}): void {
    const key = `${agentId}:${detectorId}`;
    const cfg = this.getConfig(agentId);
    const detectorCfg = (cfg as Record<string, DetectorConfig>)[detectorId];
    const cooldownMs = detectorCfg?.cooldownMs ?? this.config.globalCooldownMs;

    const last = this.lastFired.get(key);
    if (last && Date.now() - last < cooldownMs) return;

    this.lastFired.set(key, Date.now());
    this.detectorCounts[detectorId] = (this.detectorCounts[detectorId] ?? 0) + 1;

    const event: AnomalyEvent = {
      id: this.generateId(),
      agentId,
      detectorId,
      type,
      severity,
      message,
      value,
      baseline,
      deviation,
      data,
      timestamp: new Date().toISOString(),
      acknowledged: false,
    };

    this.events.push(event);
    if (this.events.length > this.config.maxEvents) {
      this.events = this.events.slice(this.events.length - this.config.maxEvents);
    }

    if (severity === 'critical') {
      fireAlert(type, 'critical', message, { agentId, value, baseline, deviation, ...data });
    } else if (severity === 'warning') {
      fireAlert(type, 'warning', message, { agentId, value, baseline, deviation, ...data });
    }
  }

  setConfig(agentId: string, config: Partial<PerAgentConfig>): PerAgentConfig {
    const merged = PerAgentConfigSchema.parse({ ...this.defaultConfig, ...config });
    this.configs.set(agentId, merged);
    return merged;
  }

  getConfigForAgent(agentId: string): PerAgentConfig {
    return this.getConfig(agentId);
  }

  removeConfig(agentId: string): boolean {
    return this.configs.delete(agentId);
  }

  costSpikeDetector(input: DetectorWindow): void {
    const cfg = this.getConfig(input.current.agentId).costSpike;
    if (!cfg.enabled) return;
    if (this.cooldownActive(input.current.agentId, 'costSpike')) return;

    const recent = [input.current, ...input.history].slice(0, cfg.windowSize);
    if (recent.length < 3) return;

    const sum = recent.reduce((s, r) => s + r.cost, 0);
    const avg = sum / recent.length;
    if (avg <= 0) return;

    const current = input.current.cost;
    const ratio = current / avg;
    const threshold = cfg.sensitivity * (cfg.thresholdMultiplier - 1) + 1;

    if (ratio >= threshold) {
      const pct = Math.round((ratio - 1) * 100);
      this.emit(
        input.current.agentId, 'costSpike', 'cost_spike',
        ratio >= threshold * 1.5 ? 'critical' : 'warning',
        `Cost spike: $${current.toFixed(2)} is ${pct}% above baseline $${avg.toFixed(2)} (threshold: ${threshold}x)`,
        current, avg, ratio,
        { recentAvg: avg, threshold, windowSize: recent.length },
      );
    }
  }

  errorSurgeDetector(input: DetectorWindow): void {
    const cfg = this.getConfig(input.current.agentId).errorSurge;
    if (!cfg.enabled) return;
    if (this.cooldownActive(input.current.agentId, 'errorSurge')) return;

    const recent = [input.current, ...input.history].slice(0, cfg.windowSize);
    if (recent.length < 5) return;

    const errors = recent.filter(r => !r.success).length;
    const errorRate = errors / recent.length;

    const baselineRecent = [...input.history].slice(0, cfg.windowSize);
    const baselineErrors = baselineRecent.filter(r => !r.success).length;
    const baselineRate = baselineRecent.length > 0 ? baselineErrors / baselineRecent.length : 0;

    const threshold = cfg.sensitivity * 0.4 + 0.05;
    if (errorRate > threshold && baselineRate <= threshold) {
      const pct = Math.round(errorRate * 100);
      const basePct = Math.round(baselineRate * 100);
      this.emit(
        input.current.agentId, 'errorSurge', 'error_surge',
        errorRate > threshold * 2 ? 'critical' : 'warning',
        `Error surge: ${pct}% error rate vs ${basePct}% baseline (threshold: ${Math.round(threshold * 100)}%)`,
        errorRate, baselineRate, errorRate / Math.max(baselineRate, 0.001),
        { errorRate, baselineRate, threshold, errorsInWindow: errors, totalInWindow: recent.length },
      );
    }
  }

  latencyJumpDetector(input: DetectorWindow): void {
    const cfg = this.getConfig(input.current.agentId).latencyJump;
    if (!cfg.enabled) return;
    if (this.cooldownActive(input.current.agentId, 'latencyJump')) return;

    const recent = [input.current, ...input.history].slice(0, cfg.windowSize);
    if (recent.length < 3) return;

    const sum = recent.reduce((s, r) => s + r.latencyMs, 0);
    const avg = sum / recent.length;
    if (avg <= 0) return;

    const current = input.current.latencyMs;
    const ratio = current / avg;
    const threshold = cfg.sensitivity * (cfg.thresholdMultiplier - 1) + 1;

    if (ratio >= threshold) {
      const pct = Math.round((ratio - 1) * 100);
      this.emit(
        input.current.agentId, 'latencyJump', 'latency_jump',
        ratio >= threshold * 1.5 ? 'critical' : 'warning',
        `Latency jump: ${current}ms is ${pct}% above baseline ${Math.round(avg)}ms (threshold: ${threshold}x)`,
        current, avg, ratio,
        { recentAvgMs: Math.round(avg), threshold, windowSize: recent.length },
      );
    }
  }

  toolCallDriftDetector(input: DetectorWindow): void {
    const cfg = this.getConfig(input.current.agentId).toolCallDrift;
    if (!cfg.enabled) return;
    if (this.cooldownActive(input.current.agentId, 'toolCallDrift')) return;

    const recent = [input.current, ...input.history].slice(0, cfg.windowSize);
    if (recent.length < 5) return;

    const avgCalls = recent.reduce((s, r) => s + r.toolCalls, 0) / recent.length;
    const current = input.current.toolCalls;

    if (avgCalls <= 0 && current > 5) {
      this.emit(
        input.current.agentId, 'toolCallDrift', 'tool_call_drift',
        'info',
        `Tool call anomaly: ${current} tool calls when baseline is ~0 (possible loop)`,
        current, 0, current,
        { avgCalls, threshold: cfg.thresholdMultiplier },
      );
      return;
    }

    if (avgCalls <= 0) return;
    const ratio = current / avgCalls;
    const threshold = cfg.sensitivity * (cfg.thresholdMultiplier - 1) + 1;

    if (ratio >= threshold) {
      this.emit(
        input.current.agentId, 'toolCallDrift', 'tool_call_drift',
        ratio >= threshold * 2 ? 'warning' : 'info',
        `Tool call drift: ${current} calls is ${Math.round((ratio - 1) * 100)}% above avg ${Math.round(avgCalls)} (threshold: ${threshold}x)`,
        current, avgCalls, ratio,
        { avgCalls, threshold, windowSize: recent.length },
      );
    }
  }

  volumeDropDetector(input: DetectorWindow): void {
    const cfg = this.getConfig(input.current.agentId).volumeDrop;
    if (!cfg.enabled) return;
    if (this.cooldownActive(input.current.agentId, 'volumeDrop')) return;

    const history = [...input.history].slice(0, cfg.windowSize);
    if (history.length < 5) return;

    const recentActivity = [input.current, ...history].slice(0, Math.min(5, cfg.windowSize));
    const pastActivity = history.slice(Math.max(0, history.length - cfg.windowSize));

    if (pastActivity.length < 5) return;

    const recentActive = recentActivity.filter(r => r.cost > 0 || r.toolCalls > 0 || r.latencyMs > 0).length;
    const pastActive = pastActivity.filter(r => r.cost > 0 || r.toolCalls > 0 || r.latencyMs > 0).length;

    const recentRate = recentActive / recentActivity.length;
    const pastRate = pastActive / pastActivity.length;

    const threshold = 1 - cfg.sensitivity * 0.7;

    if (pastRate > 0.5 && recentRate <= threshold) {
      const dropPct = Math.round((1 - recentRate / Math.max(pastRate, 0.001)) * 100);
      this.emit(
        input.current.agentId, 'volumeDrop', 'volume_drop',
        'warning',
        `Volume drop: activity dropped ${dropPct}% (recent: ${Math.round(recentRate * 100)}%, past: ${Math.round(pastRate * 100)}%)`,
        recentRate, pastRate, recentRate / Math.max(pastRate, 0.001),
        { recentRate, pastRate, threshold },
      );
    }
  }

  check(agentId: string, current: DetectorInput, history: DetectorInput[]): AnomalyEvent[] {
    const before = this.events.length;
    const window: DetectorWindow = { current, history };

    this.costSpikeDetector(window);
    this.errorSurgeDetector(window);
    this.latencyJumpDetector(window);
    this.toolCallDriftDetector(window);
    this.volumeDropDetector(window);

    return this.events.slice(before);
  }

  getEvents(opts?: { agentId?: string; severity?: string; limit?: number; since?: string }): AnomalyEvent[] {
    let result = [...this.events];
    if (opts?.agentId) result = result.filter(e => e.agentId === opts.agentId);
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

  getStats(): EngineStats {
    const unacknowledged = this.events.filter(e => !e.acknowledged);
    return EngineStatsSchema.parse({
      totalEvents: this.events.length,
      unacknowledged: unacknowledged.length,
      critical: unacknowledged.filter(e => e.severity === 'critical').length,
      warning: unacknowledged.filter(e => e.severity === 'warning').length,
      info: unacknowledged.filter(e => e.severity === 'info').length,
      agentsTracked: new Set(this.events.map(e => e.agentId)).size,
      detectorsFired: { ...this.detectorCounts },
      lastCheckAt: this.events.length > 0 ? this.events[this.events.length - 1].timestamp : null,
    });
  }

  health(): EngineHealth {
    return {
      status: this.events.length < this.config.maxEvents * 0.9 ? 'healthy' : 'degraded',
      eventsStored: this.events.length,
      maxEvents: this.config.maxEvents,
      configCount: this.configs.size,
      uptimeMs: Date.now() - this.startTime,
    };
  }

  exportData(): { events: AnomalyEvent[]; configs: Record<string, PerAgentConfig>; engineConfig: AnomalyEngineConfig } {
    const configs: Record<string, PerAgentConfig> = {};
    for (const [id, cfg] of this.configs) configs[id] = cfg;
    return { events: [...this.events], configs, engineConfig: this.config };
  }

  importData(data: { events?: AnomalyEvent[]; configs?: Record<string, PerAgentConfig> }): number {
    let count = 0;
    if (data.events) {
      for (const event of data.events) {
        if (AnomalyEventSchema.safeParse(event).success) {
          this.events.push(event);
          count++;
        }
      }
      if (this.events.length > this.config.maxEvents) {
        this.events = this.events.slice(this.events.length - this.config.maxEvents);
      }
    }
    if (data.configs) {
      for (const [id, cfg] of Object.entries(data.configs)) {
        const parsed = PerAgentConfigSchema.safeParse(cfg);
        if (parsed.success) {
          this.configs.set(id, parsed.data);
        }
      }
    }
    return count;
  }
}

export const anomalyEngine = new AnomalyEngine();
