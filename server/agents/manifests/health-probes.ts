import { z } from 'zod';
import { AgentManifest } from './manifest-types';

export type HealthStatus = 'healthy' | 'degraded' | 'unhealthy' | 'unknown';

export const HealthProbeResultSchema = z.object({
  agentId: z.string().min(1),
  status: z.enum(['healthy', 'degraded', 'unhealthy', 'unknown']),
  timestamp: z.number(),
  latencyMs: z.number().nonnegative(),
  error: z.string().optional(),
  details: z.record(z.string(), z.any()).optional(),
});

export type HealthProbeResult = z.infer<typeof HealthProbeResultSchema>;

export const ProbeConfigSchema = z.object({
  smokeCommand: z.string().optional(),
  httpEndpoint: z.string().url().optional(),
  interval: z.number().positive().default(60000),
  timeout: z.number().positive().default(10000),
  healthyThreshold: z.number().int().min(1).default(1),
  degradedThreshold: z.number().int().min(0).default(2),
  consecutiveFailures: z.number().int().min(1).default(3),
});

export type ProbeConfig = z.infer<typeof ProbeConfigSchema>;

const MAX_HISTORY = 100;

export class HealthProbeStore {
  private results = new Map<string, HealthProbeResult[]>();
  private statusCache = new Map<string, HealthStatus>();

  recordResult(result: HealthProbeResult): void {
    const list = this.results.get(result.agentId) || [];
    list.push(result);
    if (list.length > MAX_HISTORY) list.splice(0, list.length - MAX_HISTORY);
    this.results.set(result.agentId, list);
    this.statusCache.set(result.agentId, result.status);
  }

  getStatus(agentId: string): HealthStatus {
    return this.statusCache.get(agentId) || 'unknown';
  }

  getHistory(agentId: string, limit = 20): HealthProbeResult[] {
    const list = this.results.get(agentId) || [];
    return list.slice(-limit);
  }

  getLatestResult(agentId: string): HealthProbeResult | null {
    const list = this.results.get(agentId);
    if (!list || list.length === 0) return null;
    return list[list.length - 1];
  }

  getAllStatuses(): Record<string, HealthStatus> {
    const out: Record<string, HealthStatus> = {};
    for (const [id] of this.results) {
      out[id] = this.getStatus(id);
    }
    return out;
  }

  clear(agentId: string): void {
    this.results.delete(agentId);
    this.statusCache.delete(agentId);
  }

  clearAll(): void {
    this.results.clear();
    this.statusCache.clear();
  }
}

function computeStatus(history: HealthProbeResult[], config: ProbeConfig, rawStatus: HealthStatus): HealthStatus {
  const recent = history.slice(-config.consecutiveFailures);
  const healthy = recent.filter((r) => r.status === 'healthy').length;
  const unhealthy = recent.filter((r) => r.status === 'unhealthy').length;

  if (unhealthy >= config.consecutiveFailures) return 'unhealthy';
  if (healthy >= config.healthyThreshold) return 'healthy';
  if (unhealthy >= config.degradedThreshold && config.degradedThreshold > 0) return 'degraded';
  return rawStatus;
}

export interface HealthCheckFn {
  (): Promise<{ ok: boolean; latencyMs: number; details?: Record<string, unknown> }>;
}

export class HealthProbeRunner {
  private store: HealthProbeStore;
  private intervals = new Map<string, ReturnType<typeof setInterval>>();

  constructor(store: HealthProbeStore) {
    this.store = store;
  }

  async runSmokeCheck(smokeCommand: string, timeoutMs: number): Promise<{ ok: boolean; latencyMs: number; details?: Record<string, unknown> }> {
    const start = Date.now();
    try {
      const { execSync } = await import('node:child_process');
      execSync(smokeCommand, { timeout: timeoutMs, stdio: 'pipe', shell: process.platform === 'win32' ? 'cmd.exe' : undefined });
      return { ok: true, latencyMs: Date.now() - start };
    } catch {
      return { ok: false, latencyMs: Date.now() - start, details: { error: 'smoke command failed' } };
    }
  }

  async runHttpCheck(url: string, timeoutMs: number): Promise<{ ok: boolean; latencyMs: number; details?: Record<string, unknown> }> {
    const start = Date.now();
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      const latencyMs = Date.now() - start;
      const ok = response.ok || response.status < 500;
      return { ok, latencyMs, details: { status: response.status, statusText: response.statusText } };
    } catch {
      const latencyMs = Date.now() - start;
      return { ok: false, latencyMs, details: { error: 'http request failed' } };
    }
  }

  async evaluateAgent(manifest: AgentManifest, config?: Partial<ProbeConfig>): Promise<HealthProbeResult> {
    const cfg = ProbeConfigSchema.parse(config || {});
    const start = Date.now();

    let ok = true;
    let details: Record<string, unknown> = {};

    if (cfg.smokeCommand || manifest.runtime.healthProbe.smokeCommand) {
      const cmd = cfg.smokeCommand || manifest.runtime.healthProbe.smokeCommand!;
      const result = await this.runSmokeCheck(cmd, cfg.timeout);
      ok = ok && result.ok;
      details.smoke = result;
    }

    if (cfg.httpEndpoint) {
      const result = await this.runHttpCheck(cfg.httpEndpoint, cfg.timeout);
      ok = ok && result.ok;
      details.http = result;
    }

    const latencyMs = Date.now() - start;
    const history = this.store.getHistory(manifest.id, cfg.consecutiveFailures);
    const result: HealthProbeResult = {
      agentId: manifest.id,
      status: ok ? 'healthy' : 'unhealthy',
      timestamp: Date.now(),
      latencyMs,
      details: Object.keys(details).length > 0 ? details : undefined,
    };
    this.store.recordResult(result);

    result.status = computeStatus([...history, result], cfg, result.status);
    return result;
  }

  startPeriodicCheck(agentId: string, fn: HealthCheckFn, intervalMs: number, config: ProbeConfig): void {
    this.stopPeriodicCheck(agentId);
    const run = async () => {
      try {
        const start = Date.now();
        const { ok, latencyMs, details } = await fn();
        const history = this.store.getHistory(agentId, config.consecutiveFailures);
        const result: HealthProbeResult = {
          agentId,
          status: ok ? 'healthy' : 'unhealthy',
          timestamp: Date.now(),
          latencyMs,
          details,
        };
        this.store.recordResult(result);
        result.status = computeStatus([...history, result], config, result.status);
        this.store.recordResult(result);
      } catch {
        const result: HealthProbeResult = {
          agentId,
          status: 'unhealthy',
          timestamp: Date.now(),
          latencyMs: 0,
          error: 'periodic check threw',
        };
        this.store.recordResult(result);
      }
    };
    this.intervals.set(agentId, setInterval(run, intervalMs));
  }

  stopPeriodicCheck(agentId: string): void {
    const existing = this.intervals.get(agentId);
    if (existing) {
      clearInterval(existing);
      this.intervals.delete(agentId);
    }
  }

  stopAll(): void {
    for (const [id] of this.intervals) this.stopPeriodicCheck(id);
  }

  getStore(): HealthProbeStore {
    return this.store;
  }
}
