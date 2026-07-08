import { observabilityConfig } from './config';

interface SubsystemMetrics {
  requestCount: number;
  errorCount: number;
  latencies: number[];
  lastMinuteTimestamps: number[];
}

const subsystemMetrics = new Map<string, SubsystemMetrics>();
const METRICS_WINDOW_MS = 60_000;
const MAX_LATENCY_SAMPLES = 10_000;
let metricsInterval: ReturnType<typeof setInterval> | null = null;

function getOrCreate(name: string): SubsystemMetrics {
  let metrics = subsystemMetrics.get(name);
  if (!metrics) {
    metrics = { requestCount: 0, errorCount: 0, latencies: [], lastMinuteTimestamps: [] };
    subsystemMetrics.set(name, metrics);
  }
  return metrics;
}

export function trackRequest(subsystem: string, latencyMs: number, isError = false): void {
  const metrics = getOrCreate(subsystem);
  metrics.requestCount++;
  if (isError) metrics.errorCount++;
  metrics.latencies.push(latencyMs);
  metrics.lastMinuteTimestamps.push(Date.now());

  if (metrics.latencies.length > MAX_LATENCY_SAMPLES) {
    metrics.latencies = metrics.latencies.slice(-MAX_LATENCY_SAMPLES);
  }
}

function pruneStale(): void {
  const cutoff = Date.now() - METRICS_WINDOW_MS;
  for (const [, metrics] of subsystemMetrics) {
    metrics.lastMinuteTimestamps = metrics.lastMinuteTimestamps.filter(t => t > cutoff);
  }
}

export function startMetricsCollection(): void {
  if (metricsInterval) return;
  metricsInterval = setInterval(pruneStale, METRICS_WINDOW_MS);
}

export function stopMetricsCollection(): void {
  if (metricsInterval) {
    clearInterval(metricsInterval);
    metricsInterval = null;
  }
}

export function resetMetrics(): void {
  subsystemMetrics.clear();
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.ceil(sorted.length * (p / 100)) - 1;
  return sorted[Math.max(0, idx)];
}

export function getSubsystemMetrics(subsystem: string): {
  requestsLastMinute: number;
  errorsLastMinute: number;
  errorRate: number;
  avgLatency: number;
  p50Latency: number;
  p95Latency: number;
  p99Latency: number;
} | null {
  const metrics = subsystemMetrics.get(subsystem);
  if (!metrics) return null;

  const cutoff = Date.now() - METRICS_WINDOW_MS;
  const recentTimestamps = metrics.lastMinuteTimestamps.filter(t => t > cutoff);
  const recentRequests = recentTimestamps.length;

  const errorRatio = recentRequests > 0 ? metrics.errorCount / Math.max(metrics.requestCount, 1) : 0;
  const recentErrorCount = Math.round(errorRatio * recentRequests);

  const sorted = [...metrics.latencies].sort((a, b) => a - b);

  return {
    requestsLastMinute: recentRequests,
    errorsLastMinute: recentErrorCount,
    errorRate: errorRatio,
    avgLatency: sorted.length > 0 ? sorted.reduce((a, b) => a + b, 0) / sorted.length : 0,
    p50Latency: percentile(sorted, 50),
    p95Latency: percentile(sorted, 95),
    p99Latency: percentile(sorted, 99),
  };
}

export function getAllMetrics(): Record<string, ReturnType<typeof getSubsystemMetrics>> {
  const result: Record<string, ReturnType<typeof getSubsystemMetrics>> = {};
  for (const [name] of subsystemMetrics) {
    result[name] = getSubsystemMetrics(name);
  }
  return result;
}

export function getAggregatedHealth(): { totalRequests: number; totalErrors: number; overallErrorRate: number; subsystems: number } {
  let totalRequests = 0;
  let totalErrors = 0;
  let subsystems = 0;

  for (const [, metrics] of subsystemMetrics) {
    const cutoff = Date.now() - METRICS_WINDOW_MS;
    const recent = metrics.lastMinuteTimestamps.filter(t => t > cutoff).length;
    totalRequests += recent;
    const errorRatio = recent > 0 ? metrics.errorCount / Math.max(metrics.requestCount, 1) : 0;
    totalErrors += Math.round(errorRatio * recent);
    subsystems++;
  }

  return {
    totalRequests,
    totalErrors,
    overallErrorRate: totalRequests > 0 ? totalErrors / totalRequests : 0,
    subsystems,
  };
}

export function getPrometheusMetrics(): string {
  const lines: string[] = [];

  for (const [name] of subsystemMetrics) {
    const m = getSubsystemMetrics(name);
    if (!m) continue;

    const safeName = name.replace(/[^a-zA-Z0-9_]/g, '_');
    lines.push(`# HELP ${safeName}_requests_last_minute Request count in last minute`);
    lines.push(`# TYPE ${safeName}_requests_last_minute gauge`);
    lines.push(`${safeName}_requests_last_minute ${m.requestsLastMinute}`);

    lines.push(`# HELP ${safeName}_errors_last_minute Error count in last minute`);
    lines.push(`# TYPE ${safeName}_errors_last_minute gauge`);
    lines.push(`${safeName}_errors_last_minute ${m.errorsLastMinute}`);

    lines.push(`# HELP ${safeName}_error_rate Error rate`);
    lines.push(`# TYPE ${safeName}_error_rate gauge`);
    lines.push(`${safeName}_error_rate ${m.errorRate}`);

    lines.push(`# HELP ${safeName}_p95_latency_ms P95 latency in ms`);
    lines.push(`# TYPE ${safeName}_p95_latency_ms gauge`);
    lines.push(`${safeName}_p95_latency_ms ${m.p95Latency}`);

    lines.push(`# HELP ${safeName}_p99_latency_ms P99 latency in ms`);
    lines.push(`# TYPE ${safeName}_p99_latency_ms gauge`);
    lines.push(`${safeName}_p99_latency_ms ${m.p99Latency}`);
  }

  return lines.join('\n');
}
