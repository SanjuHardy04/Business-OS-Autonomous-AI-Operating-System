export type ProviderStatus = 'healthy' | 'degraded' | 'unhealthy' | 'disabled';

export interface HealthCheckResult {
  providerId: string;
  status: ProviderStatus;
  latencyMs: number;
  error?: string;
  timestamp: string;
}

export interface ProviderHealth {
  providerId: string;
  status: ProviderStatus;
  consecutiveFailures: number;
  consecutiveSuccesses: number;
  lastCheck: string | null;
  lastSuccess: string | null;
  lastFailure: string | null;
  totalChecks: number;
  successfulChecks: number;
  failedChecks: number;
  avgLatencyMs: number;
  uptimePercent: number;
  disabledAt: string | null;
  disabledReason: string | null;
}

export interface ProviderConfig {
  providerId: string;
  checkFn: () => Promise<{ ok: boolean; latencyMs: number; error?: string }>;
  intervalMs: number;
  failureThreshold: number;
  recoveryThreshold: number;
}

export interface StatusChangeEvent {
  providerId: string;
  previousStatus: ProviderStatus;
  newStatus: ProviderStatus;
  timestamp: string;
  reason: string;
}

const DEFAULT_CONFIG = {
  intervalMs: 30000,
  failureThreshold: 3,
  recoveryThreshold: 2,
};

function now(): string {
  return new Date().toISOString();
}

export class ProviderHealthMonitor {
  private providers = new Map<string, ProviderConfig>();
  private health = new Map<string, ProviderHealth>();
  private lastResults = new Map<string, HealthCheckResult>();
  private timers = new Map<string, ReturnType<typeof setInterval>>();
  private statusListeners: ((event: StatusChangeEvent) => void)[] = [];
  private running = false;

  registerProvider(config: ProviderConfig): void {
    const merged = { ...DEFAULT_CONFIG, ...config };
    this.providers.set(config.providerId, merged);
    this.health.set(config.providerId, {
      providerId: config.providerId,
      status: 'healthy',
      consecutiveFailures: 0,
      consecutiveSuccesses: 0,
      lastCheck: null,
      lastSuccess: null,
      lastFailure: null,
      totalChecks: 0,
      successfulChecks: 0,
      failedChecks: 0,
      avgLatencyMs: 0,
      uptimePercent: 100,
      disabledAt: null,
      disabledReason: null,
    });
  }

  unregisterProvider(providerId: string): boolean {
    this.stopProvider(providerId);
    return this.providers.delete(providerId) && this.health.delete(providerId);
  }

  onStatusChange(listener: (event: StatusChangeEvent) => void): void {
    this.statusListeners.push(listener);
  }

  private emit(event: StatusChangeEvent): void {
    for (const l of this.statusListeners) {
      try { l(event); } catch { /* ignore */ }
    }
  }

  private updateHealth(pid: string, result: { ok: boolean; latencyMs: number; error?: string }): void {
    const h = this.health.get(pid)!;
    const config = this.providers.get(pid)!;
    const previousStatus = h.status;

    h.lastCheck = now();
    h.totalChecks++;

    if (result.ok) {
      h.successfulChecks++;
      h.consecutiveSuccesses++;
      h.lastSuccess = now();
      h.consecutiveFailures = 0;
      h.avgLatencyMs = h.avgLatencyMs === 0
        ? result.latencyMs
        : Math.round((h.avgLatencyMs * (h.totalChecks - 1) + result.latencyMs) / h.totalChecks);
      h.uptimePercent = Math.round((h.successfulChecks / h.totalChecks) * 10000) / 100;

      if (previousStatus !== 'healthy' && previousStatus !== 'disabled') {
        if (previousStatus === 'degraded' || h.consecutiveSuccesses >= config.recoveryThreshold) {
          h.status = 'healthy';
          h.status = 'healthy';
          h.disabledAt = null;
          h.disabledReason = null;
          this.emit({ providerId: pid, previousStatus, newStatus: 'healthy', timestamp: now(), reason: 'Recovery threshold reached' });
        } else {
          h.status = 'degraded';
          this.emit({ providerId: pid, previousStatus, newStatus: 'degraded', timestamp: now(), reason: 'Recovering after failure' });
        }
      }
    } else {
      h.failedChecks++;
      h.consecutiveSuccesses = 0;
      h.lastFailure = now();
      h.consecutiveFailures++;

      if (h.consecutiveFailures >= config.failureThreshold) {
        h.status = 'unhealthy';
        h.disabledAt = now();
        h.disabledReason = result.error || `Failed ${h.consecutiveFailures} consecutive checks`;
        this.emit({ providerId: pid, previousStatus, newStatus: 'unhealthy', timestamp: now(), reason: h.disabledReason });
      } else if (previousStatus === 'healthy') {
        h.status = 'degraded';
        this.emit({ providerId: pid, previousStatus, newStatus: 'degraded', timestamp: now(), reason: result.error || 'Check failed' });
      }
    }

    this.lastResults.set(pid, {
      providerId: pid,
      status: h.status,
      latencyMs: result.latencyMs,
      error: result.error,
      timestamp: now(),
    });
  }

  async checkProvider(providerId: string): Promise<HealthCheckResult> {
    const config = this.providers.get(providerId);
    if (!config) throw new Error(`Unknown provider: ${providerId}`);

    try {
      const result = await config.checkFn();
      this.updateHealth(providerId, result);
      return this.lastResults.get(providerId)!;
    } catch (err) {
      this.updateHealth(providerId, { ok: false, latencyMs: 0, error: String(err) });
      return this.lastResults.get(providerId)!;
    }
  }

  async checkAll(): Promise<HealthCheckResult[]> {
    const results: HealthCheckResult[] = [];
    for (const pid of this.providers.keys()) {
      results.push(await this.checkProvider(pid));
    }
    return results;
  }

  start(providerId?: string): void {
    if (providerId) {
      const config = this.providers.get(providerId);
      if (!config) throw new Error(`Unknown provider: ${providerId}`);
      if (this.timers.has(providerId)) return;
      const timer = setInterval(() => this.checkProvider(providerId), config.intervalMs);
      this.timers.set(providerId, timer);
      return;
    }

    if (this.running) return;
    this.running = true;
    for (const [pid, config] of this.providers) {
      if (!this.timers.has(pid)) {
        const timer = setInterval(() => this.checkProvider(pid), config.intervalMs);
        this.timers.set(pid, timer);
      }
    }
  }

  stop(providerId?: string): void {
    if (providerId) {
      this.stopProvider(providerId);
    } else {
      for (const pid of this.timers.keys()) {
        this.stopProvider(pid);
      }
      this.running = false;
    }
  }

  private stopProvider(providerId: string): void {
    const timer = this.timers.get(providerId);
    if (timer) {
      clearInterval(timer);
      this.timers.delete(providerId);
    }
  }

  getHealth(providerId: string): ProviderHealth | undefined {
    const h = this.health.get(providerId);
    return h ? { ...h } : undefined;
  }

  getAllHealth(): ProviderHealth[] {
    return [...this.health.values()].map(h => ({ ...h }));
  }

  getLastResult(providerId: string): HealthCheckResult | undefined {
    return this.lastResults.get(providerId);
  }

  isHealthy(providerId: string): boolean {
    return this.health.get(providerId)?.status === 'healthy';
  }

  isAvailable(providerId: string): boolean {
    const h = this.health.get(providerId);
    return h !== undefined && h.status !== 'unhealthy' && h.status !== 'disabled';
  }

  getUnhealthyProviders(): string[] {
    return [...this.health.values()]
      .filter(h => h.status === 'unhealthy' || h.status === 'disabled')
      .map(h => h.providerId);
  }

  getHealthyProviders(): string[] {
    return [...this.health.values()]
      .filter(h => h.status === 'healthy')
      .map(h => h.providerId);
  }

  forceDisable(providerId: string, reason?: string): boolean {
    const h = this.health.get(providerId);
    if (!h) return false;
    h.status = 'disabled';
    h.disabledAt = now();
    h.disabledReason = reason || 'Manually disabled';
    return true;
  }

  forceEnable(providerId: string): boolean {
    const h = this.health.get(providerId);
    if (!h) return false;
    h.status = 'healthy';
    h.consecutiveFailures = 0;
    h.disabledAt = null;
    h.disabledReason = null;
    return true;
  }

  getSummary(): { total: number; healthy: number; degraded: number; unhealthy: number; disabled: number } {
    const all = this.getAllHealth();
    return {
      total: all.length,
      healthy: all.filter(h => h.status === 'healthy').length,
      degraded: all.filter(h => h.status === 'degraded').length,
      unhealthy: all.filter(h => h.status === 'unhealthy').length,
      disabled: all.filter(h => h.status === 'disabled').length,
    };
  }

  resetStats(providerId: string): boolean {
    const h = this.health.get(providerId);
    if (!h) return false;
    h.totalChecks = 0;
    h.successfulChecks = 0;
    h.failedChecks = 0;
    h.consecutiveFailures = 0;
    h.avgLatencyMs = 0;
    h.uptimePercent = 100;
    h.lastCheck = null;
    h.lastSuccess = null;
    h.lastFailure = null;
    return true;
  }
}
