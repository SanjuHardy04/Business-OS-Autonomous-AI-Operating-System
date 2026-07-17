import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { agentQueue } from '../../server/agents/queue';
import { getSubsystemMetrics } from '../../server/observability/metrics';

export const ScalableAgentConfigSchema = z.object({
  agentId: z.string().min(1),
  department: z.string().optional(),
  minInstances: z.number().int().min(0).default(0),
  maxInstances: z.number().int().min(1).default(10),
  scaleUpQueueThreshold: z.number().int().min(1).default(5),
  scaleDownQueueThreshold: z.number().int().min(0).default(1),
  scaleUpResponseTimeThresholdMs: z.number().min(0).default(5000),
  cooldownMs: z.number().min(0).default(60000),
});
export type ScalableAgentConfig = z.infer<typeof ScalableAgentConfigSchema>;

export const AutoScalerConfigSchema = z.object({
  evaluationIntervalMs: z.number().int().min(1000).max(600000).default(30000),
  idleCooldownMs: z.number().int().min(0).default(300000),
  agents: z.array(ScalableAgentConfigSchema).default([]),
});
export type AutoScalerConfig = z.infer<typeof AutoScalerConfigSchema>;

export type ScalingAction = 'scale_up' | 'scale_down' | 'maintain' | 'scale_to_zero' | 'scale_from_zero';

export interface AgentMetricsSnapshot {
  queueDepth: number;
  responseTimeP95Ms: number;
  activeRuns: number;
  currentInstances: number;
}

export interface ScalingDecision {
  agentId: string;
  action: ScalingAction;
  currentInstances: number;
  targetInstances: number;
  reason: string;
  metrics: AgentMetricsSnapshot;
}

export interface ScalingEvent {
  id: string;
  timestamp: string;
  agentId: string;
  action: ScalingAction;
  previousInstances: number;
  newInstances: number;
  reason: string;
}

export interface MetricsProvider {
  getQueueDepth(agentId: string): number;
  getTotalQueueDepth(): number;
  getActiveRuns(agentId: string): number;
  getTotalActiveRuns(): number;
  getResponseTimeP95(): number;
}

export class DefaultMetricsProvider implements MetricsProvider {
  getQueueDepth(agentId: string): number {
    return agentQueue.size(agentId);
  }

  getTotalQueueDepth(): number {
    return agentQueue.totalSize;
  }

  getActiveRuns(agentId: string): number {
    return agentQueue.stats().perAgent[agentId]?.running ?? 0;
  }

  getTotalActiveRuns(): number {
    return agentQueue.stats().totalRunning;
  }

  getResponseTimeP95(): number {
    const metrics = getSubsystemMetrics('agents');
    return metrics?.p95Latency ?? 0;
  }
}

export function evaluateAgentScaling(
  config: ScalableAgentConfig,
  metrics: AgentMetricsSnapshot,
  now: number,
  lastScaleUpAt: number,
  lastScaleDownAt: number,
  lastActiveAt: number,
  idleCooldownMs: number,
): ScalingDecision {
  const { queueDepth, responseTimeP95Ms, activeRuns, currentInstances } = metrics;
  const { minInstances, maxInstances, scaleUpQueueThreshold, scaleDownQueueThreshold, scaleUpResponseTimeThresholdMs, cooldownMs } = config;

  // Scale up: queue exceeds threshold or response time too high
  const saturating = activeRuns >= currentInstances;
  const queueAbove = queueDepth >= scaleUpQueueThreshold;
  const latencyAbove = responseTimeP95Ms > 0 && responseTimeP95Ms >= scaleUpResponseTimeThresholdMs;

  if ((queueAbove || latencyAbove) && saturating && currentInstances < maxInstances) {
    const elapsed = now - lastScaleUpAt;
    if (elapsed >= cooldownMs) {
      const target = Math.min(maxInstances, Math.max(1, Math.ceil(currentInstances * 1.5)));
      return {
        agentId: config.agentId, action: 'scale_up',
        currentInstances, targetInstances: target,
        reason: `Queue ${queueDepth} (threshold ${scaleUpQueueThreshold}), active ${activeRuns}/${currentInstances} saturated`,
        metrics,
      };
    }
  }

  // Scale up from zero: tasks queued but no instances
  if (queueDepth > 0 && currentInstances === 0 && maxInstances >= 1) {
    return {
      agentId: config.agentId, action: 'scale_from_zero',
      currentInstances: 0, targetInstances: Math.max(1, minInstances),
      reason: `Tasks queued (${queueDepth}) but zero instances configured`,
      metrics,
    };
  }

  // Scale to zero: completely idle
  if (queueDepth === 0 && activeRuns === 0 && currentInstances > 0) {
    const elapsed = now - lastActiveAt;
    if (elapsed >= idleCooldownMs) {
      return {
        agentId: config.agentId, action: 'scale_to_zero',
        currentInstances, targetInstances: 0,
        reason: `Idle for ${elapsed}ms (cooldown ${idleCooldownMs}ms)`,
        metrics,
      };
    }
  }

  // Scale down: queue is low, not saturated
  if (queueDepth <= scaleDownQueueThreshold && activeRuns < currentInstances && currentInstances > minInstances) {
    const elapsed = now - lastScaleDownAt;
    if (elapsed >= cooldownMs) {
      const target = Math.max(minInstances, Math.ceil(currentInstances * 0.5));
      return {
        agentId: config.agentId, action: 'scale_down',
        currentInstances, targetInstances: target,
        reason: `Queue ${queueDepth} (threshold ${scaleDownQueueThreshold}), active ${activeRuns}/${currentInstances} underutilized`,
        metrics,
      };
    }
  }

  return {
    agentId: config.agentId, action: 'maintain',
    currentInstances, targetInstances: currentInstances,
    reason: 'Within thresholds',
    metrics,
  };
}

export type AutoScalerInputConfig = z.input<typeof AutoScalerConfigSchema>;

export class AutoScaler {
  private config: AutoScalerConfig;
  private metricsProvider: MetricsProvider;
  private instances = new Map<string, number>();
  private scaleHistory: ScalingEvent[] = [];
  private lastScaleUpAt = new Map<string, number>();
  private lastScaleDownAt = new Map<string, number>();
  private lastActiveAt = new Map<string, number>();
  private listeners = new Map<string, Set<(event: ScalingEvent) => void>>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastEvaluation: string | null = null;

  constructor(config: AutoScalerInputConfig, metricsProvider?: MetricsProvider) {
    this.config = AutoScalerConfigSchema.parse(config);
    this.metricsProvider = metricsProvider ?? new DefaultMetricsProvider();

    for (const agent of this.config.agents) {
      this.instances.set(agent.agentId, agent.minInstances);
      this.lastActiveAt.set(agent.agentId, Date.now());
    }
  }

  private onScaleEvent(event: ScalingEvent): void {
    this.listeners.get('scale')?.forEach(cb => { try { cb(event); } catch {} });
  }

  onScale(callback: (event: ScalingEvent) => void): () => void {
    if (!this.listeners.has('scale')) {
      this.listeners.set('scale', new Set());
    }
    this.listeners.get('scale')!.add(callback);
    return () => { this.listeners.get('scale')?.delete(callback); };
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => { this.evaluate().catch(() => {}); }, this.config.evaluationIntervalMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  get running(): boolean {
    return this.timer !== null;
  }

  async evaluate(): Promise<ScalingEvent[]> {
    const now = Date.now();
    const events: ScalingEvent[] = [];
    this.lastEvaluation = new Date().toISOString();

    for (const agentCfg of this.config.agents) {
      const decision = this.evaluateAgent(agentCfg, now);

      if (decision.action !== 'maintain') {
        this.instances.set(decision.agentId, decision.targetInstances);

        if (decision.action === 'scale_up') this.lastScaleUpAt.set(decision.agentId, now);
        if (decision.action === 'scale_down') this.lastScaleDownAt.set(decision.agentId, now);
        if (decision.action === 'scale_to_zero' || decision.action === 'scale_from_zero') {
          this.lastActiveAt.set(decision.agentId, now);
        }

        const event: ScalingEvent = {
          id: randomUUID().slice(0, 8),
          timestamp: new Date().toISOString(),
          agentId: decision.agentId,
          action: decision.action,
          previousInstances: decision.currentInstances,
          newInstances: decision.targetInstances,
          reason: decision.reason,
        };

        this.scaleHistory.push(event);
        events.push(event);
        this.onScaleEvent(event);
      }
    }

    return events;
  }

  private evaluateAgent(agentCfg: ScalableAgentConfig, now: number): ScalingDecision {
    const currentInstances = this.instances.get(agentCfg.agentId) ?? agentCfg.minInstances;
    const queueDepth = this.metricsProvider.getQueueDepth(agentCfg.agentId);
    const activeRuns = this.metricsProvider.getActiveRuns(agentCfg.agentId);
    const responseTimeP95Ms = this.metricsProvider.getResponseTimeP95();

    const metrics: AgentMetricsSnapshot = {
      queueDepth,
      responseTimeP95Ms,
      activeRuns,
      currentInstances,
    };

    return evaluateAgentScaling(
      agentCfg, metrics, now,
      this.lastScaleUpAt.get(agentCfg.agentId) ?? 0,
      this.lastScaleDownAt.get(agentCfg.agentId) ?? 0,
      this.lastActiveAt.get(agentCfg.agentId) ?? 0,
      this.config.idleCooldownMs,
    );
  }

  getInstances(agentId: string): number {
    return this.instances.get(agentId) ?? 0;
  }

  getStatus(): {
    running: boolean;
    lastEvaluation: string | null;
    totalEvents: number;
    agents: Record<string, { configured: ScalableAgentConfig; currentInstances: number }>;
  } {
    const agents: Record<string, { configured: ScalableAgentConfig; currentInstances: number }> = {};
    for (const cfg of this.config.agents) {
      agents[cfg.agentId] = {
        configured: cfg,
        currentInstances: this.instances.get(cfg.agentId) ?? cfg.minInstances,
      };
    }
    return {
      running: this.running,
      lastEvaluation: this.lastEvaluation,
      totalEvents: this.scaleHistory.length,
      agents,
    };
  }

  getHistory(limit = 50): ScalingEvent[] {
    return this.scaleHistory.slice(-limit);
  }

  clearHistory(): void {
    this.scaleHistory = [];
  }
}
