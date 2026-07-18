import * as os from 'os';
import { performance } from 'perf_hooks';
import { Gauge, Registry } from 'prom-client';
import { logger } from './logger';

const registry = new Registry();

const cpuPercentGauge = new Gauge({
  name: 'process_cpu_percent',
  help: 'CPU usage percentage of the process',
  registers: [registry],
});

const memoryRssGauge = new Gauge({
  name: 'process_memory_rss_bytes',
  help: 'Resident set size in bytes',
  registers: [registry],
});

const memoryHeapTotalGauge = new Gauge({
  name: 'process_memory_heap_total_bytes',
  help: 'Total heap size in bytes',
  registers: [registry],
});

const memoryHeapUsedGauge = new Gauge({
  name: 'process_memory_heap_used_bytes',
  help: 'Heap used in bytes',
  registers: [registry],
});

const memoryExternalGauge = new Gauge({
  name: 'process_memory_external_bytes',
  help: 'External memory in bytes',
  registers: [registry],
});

const eventLoopLagGauge = new Gauge({
  name: 'process_event_loop_lag_ms',
  help: 'Event loop lag in milliseconds',
  registers: [registry],
});

const gcPauseGauge = new Gauge({
  name: 'process_gc_pause_ms',
  help: 'Garbage collection pause duration in milliseconds',
  registers: [registry],
});

const cpuCountGauge = new Gauge({
  name: 'process_cpu_count',
  help: 'Number of logical CPU cores',
  registers: [registry],
});

const uptimeGauge = new Gauge({
  name: 'process_uptime_seconds',
  help: 'Process uptime in seconds',
  registers: [registry],
});

const loadAvg1mGauge = new Gauge({
  name: 'system_load_avg_1m',
  help: 'System load average over 1 minute',
  registers: [registry],
});

const loadAvg5mGauge = new Gauge({
  name: 'system_load_avg_5m',
  help: 'System load average over 5 minutes',
  registers: [registry],
});

const loadAvg15mGauge = new Gauge({
  name: 'system_load_avg_15m',
  help: 'System load average over 15 minutes',
  registers: [registry],
});

const freeMemoryGauge = new Gauge({
  name: 'system_memory_free_bytes',
  help: 'Free system memory in bytes',
  registers: [registry],
});

const totalMemoryGauge = new Gauge({
  name: 'system_memory_total_bytes',
  help: 'Total system memory in bytes',
  registers: [registry],
});

let sampleInterval: ReturnType<typeof setInterval> | null = null;
let lastCpuUsage = process.cpuUsage();
let lastCpuTime = performance.now();
let lastEventLoopCheck = performance.now();
let lastGcPause = 0;

export interface ResourceSample {
  timestamp: string;
  cpu: { percent: number; user: number; system: number };
  memory: { rss: number; heapTotal: number; heapUsed: number; external: number };
  eventLoop: { lagMs: number };
  gc: { pauseMs: number };
  system: { loadAvg1m: number; loadAvg5m: number; loadAvg15m: number; freeMem: number; totalMem: number; cpuCount: number };
  uptime: number;
}

export function resetResources(): void {
  registry.resetMetrics();
  lastCpuUsage = process.cpuUsage();
  lastCpuTime = performance.now();
  lastEventLoopCheck = performance.now();
  lastGcPause = 0;
}

export function getResourcesRegistry(): Registry {
  return registry;
}

export async function getResourceMetrics(): Promise<string> {
  return registry.metrics();
}

function sampleCpu(): { percent: number; user: number; system: number } {
  const now = performance.now();
  const currentUsage = process.cpuUsage();
  const elapsedMs = now - lastCpuTime;

  let percent = 0;
  if (elapsedMs > 0) {
    const userDiff = currentUsage.user - lastCpuUsage.user;
    const systemDiff = currentUsage.system - lastCpuUsage.system;
    const totalMicros = userDiff + systemDiff;
    percent = Math.min(100, (totalMicros / (elapsedMs * 1000)) * 100);
  }

  const result = {
    percent: Math.round(percent * 100) / 100,
    user: currentUsage.user,
    system: currentUsage.system,
  };

  lastCpuUsage = currentUsage;
  lastCpuTime = now;
  return result;
}

function sampleMemory() {
  return process.memoryUsage();
}

function sampleEventLoopLag(): number {
  const now = performance.now();
  const lag = Math.max(0, now - lastEventLoopCheck - 100);
  lastEventLoopCheck = now;
  return Math.round(lag * 100) / 100;
}

export function collectResourceSample(): ResourceSample {
  const cpu = sampleCpu();
  const mem = sampleMemory();
  const lag = sampleEventLoopLag();
  const now = Date.now();

  cpuPercentGauge.set(cpu.percent);
  memoryRssGauge.set(mem.rss);
  memoryHeapTotalGauge.set(mem.heapTotal);
  memoryHeapUsedGauge.set(mem.heapUsed);
  memoryExternalGauge.set(mem.external);
  eventLoopLagGauge.set(lag);
  cpuCountGauge.set(os.cpus().length);
  uptimeGauge.set(process.uptime());
  gcPauseGauge.set(lastGcPause);

  try {
    const loadAvg = os.loadavg();
    loadAvg1mGauge.set(loadAvg[0]);
    loadAvg5mGauge.set(loadAvg[1]);
    loadAvg15mGauge.set(loadAvg[2]);
  } catch {
    // loadavg may not be available on all platforms
  }

  freeMemoryGauge.set(os.freemem());
  totalMemoryGauge.set(os.totalmem());

  lastGcPause = 0;

  return {
    timestamp: new Date(now).toISOString(),
    cpu: { percent: cpu.percent, user: cpu.user, system: cpu.system },
    memory: { rss: mem.rss, heapTotal: mem.heapTotal, heapUsed: mem.heapUsed, external: mem.external },
    eventLoop: { lagMs: lag },
    gc: { pauseMs: 0 },
    system: {
      loadAvg1m: os.loadavg()[0] || 0,
      loadAvg5m: os.loadavg()[1] || 0,
      loadAvg15m: os.loadavg()[2] || 0,
      freeMem: os.freemem(),
      totalMem: os.totalmem(),
      cpuCount: os.cpus().length,
    },
    uptime: process.uptime(),
  };
}

export function startResourceMonitor(intervalMs = 10_000): void {
  if (sampleInterval) return;

  collectResourceSample();

  sampleInterval = setInterval(() => {
    try {
      collectResourceSample();
    } catch (e: any) {
      logger.warn('resources', 'Resource monitoring sample failed', { error: e.message });
    }
  }, intervalMs);

  logger.info('resources', 'Resource monitor started', { intervalMs });
}

export function stopResourceMonitor(): void {
  if (sampleInterval) {
    clearInterval(sampleInterval);
    sampleInterval = null;
  }
}

export function getResourceMonitorRunning(): boolean {
  return sampleInterval !== null;
}
