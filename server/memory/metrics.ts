let readTimestamps: number[] = [];
let writeTimestamps: number[] = [];
let readLatencies: number[] = [];
let metricsResetTimer: ReturnType<typeof setInterval> | null = null;

const METRICS_WINDOW_MS = 60_000;
const METRICS_LATENCY_SAMPLE_MAX = 10_000;
const METRICS_SAMPLE_MAX = METRICS_LATENCY_SAMPLE_MAX;

export function trackRead(latencyMs: number): void {
  const now = Date.now();
  readTimestamps.push(now);
  if (readTimestamps.length > METRICS_SAMPLE_MAX) {
    readTimestamps = readTimestamps.slice(-METRICS_SAMPLE_MAX);
  }
  readLatencies.push(latencyMs);
  if (readLatencies.length > METRICS_LATENCY_SAMPLE_MAX) {
    readLatencies = readLatencies.slice(-METRICS_LATENCY_SAMPLE_MAX);
  }
}

export function trackWrite(): void {
  writeTimestamps.push(Date.now());
  if (writeTimestamps.length > METRICS_SAMPLE_MAX) {
    writeTimestamps = writeTimestamps.slice(-METRICS_SAMPLE_MAX);
  }
}

export function getReadsLastMinute(): number {
  const cutoff = Date.now() - METRICS_WINDOW_MS;
  readTimestamps = readTimestamps.filter(t => t > cutoff);
  return readTimestamps.length;
}

export function getWritesLastMinute(): number {
  const cutoff = Date.now() - METRICS_WINDOW_MS;
  writeTimestamps = writeTimestamps.filter(t => t > cutoff);
  return writeTimestamps.length;
}

export function getP95ReadLatency(): number {
  if (readLatencies.length === 0) return 0;
  const sorted = [...readLatencies].sort((a, b) => a - b);
  const idx = Math.ceil(sorted.length * 0.95) - 1;
  return sorted[Math.max(0, idx)];
}

export function getMemoryMetrics() {
  return {
    readsLastMinute: getReadsLastMinute(),
    writesLastMinute: getWritesLastMinute(),
    p95ReadLatency: getP95ReadLatency(),
  };
}

export function startMetricsCollection(): void {
  if (metricsResetTimer) return;
  metricsResetTimer = setInterval(() => {
    const cutoff = Date.now() - METRICS_WINDOW_MS;
    readTimestamps = readTimestamps.filter(t => t > cutoff);
    writeTimestamps = writeTimestamps.filter(t => t > cutoff);
  }, METRICS_WINDOW_MS);
}
