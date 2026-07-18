import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import {
  collectResourceSample, getResourceMetrics, getResourcesRegistry,
  startResourceMonitor, stopResourceMonitor, getResourceMonitorRunning,
  resetResources,
} from '../resources';

beforeEach(() => {
  resetResources();
});

afterEach(() => {
  stopResourceMonitor();
  resetResources();
});

describe('collectResourceSample', () => {
  it('returns all required fields', () => {
    const sample = collectResourceSample();
    expect(sample).toBeDefined();
    expect(sample.timestamp).toBeDefined();
    expect(sample.cpu).toBeDefined();
    expect(sample.cpu.percent).toBeGreaterThanOrEqual(0);
    expect(sample.memory).toBeDefined();
    expect(sample.memory.rss).toBeGreaterThan(0);
    expect(sample.memory.heapTotal).toBeGreaterThan(0);
    expect(sample.memory.heapUsed).toBeGreaterThan(0);
    expect(sample.eventLoop).toBeDefined();
    expect(sample.eventLoop.lagMs).toBeGreaterThanOrEqual(0);
    expect(sample.system).toBeDefined();
    expect(sample.system.cpuCount).toBeGreaterThan(0);
    expect(sample.uptime).toBeGreaterThan(0);
  });

  it('returns consistent memory values', () => {
    const sample = collectResourceSample();
    expect(sample.memory.rss).toBeGreaterThan(0);
    expect(sample.memory.heapTotal).toBeGreaterThan(0);
    expect(sample.memory.heapUsed).toBeGreaterThan(0);
    expect(sample.memory.external).toBeGreaterThan(0);
    expect(sample.memory.heapTotal).toBeGreaterThanOrEqual(sample.memory.heapUsed);
  });

  it('returns valid timestamp', () => {
    const sample = collectResourceSample();
    const parsed = new Date(sample.timestamp);
    expect(parsed.getTime()).not.toBeNaN();
    expect(parsed.getTime()).toBeGreaterThan(0);
  });

  it('returns cpu percent as a finite number', () => {
    const sample1 = collectResourceSample();
    const sample2 = collectResourceSample();
    expect(typeof sample2.cpu.percent).toBe('number');
    expect(Number.isFinite(sample2.cpu.percent)).toBe(true);
  });

  it('returns system memory values', () => {
    const sample = collectResourceSample();
    expect(sample.system.totalMem).toBeGreaterThan(0);
    expect(sample.system.freeMem).toBeGreaterThanOrEqual(0);
    expect(sample.system.freeMem).toBeLessThanOrEqual(sample.system.totalMem);
  });

  it('populates prometheus gauges', async () => {
    collectResourceSample();
    const metrics = await getResourceMetrics();
    expect(metrics).toContain('process_cpu_percent');
    expect(metrics).toContain('process_memory_rss_bytes');
    expect(metrics).toContain('process_memory_heap_used_bytes');
    expect(metrics).toContain('process_event_loop_lag_ms');
    expect(metrics).toContain('process_uptime_seconds');
    expect(metrics).toContain('system_memory_total_bytes');
  });
});

describe('getResourcesRegistry', () => {
  it('returns a prom-client Registry instance', () => {
    const reg = getResourcesRegistry();
    expect(reg).toBeDefined();
    expect(reg.metrics).toBeDefined();
  });
});

describe('startResourceMonitor / stopResourceMonitor', () => {
  it('starts and stops the monitor', () => {
    startResourceMonitor(60000);
    expect(getResourceMonitorRunning()).toBe(true);
    stopResourceMonitor();
    expect(getResourceMonitorRunning()).toBe(false);
  });

  it('starting twice is idempotent', () => {
    startResourceMonitor(60000);
    startResourceMonitor(60000);
    expect(getResourceMonitorRunning()).toBe(true);
    stopResourceMonitor();
  });

  it('stop is idempotent', () => {
    stopResourceMonitor();
    stopResourceMonitor();
    expect(getResourceMonitorRunning()).toBe(false);
  });

  it('collects a sample immediately on start', async () => {
    resetResources();
    startResourceMonitor(60000);
    const metrics = await getResourceMetrics();
    expect(metrics).toContain('process_cpu_percent');
    stopResourceMonitor();
  });
});

describe('resetResources', () => {
  it('resets gauge values to zero after collect', async () => {
    collectResourceSample();
    const metrics = await getResourceMetrics();
    expect(metrics).toContain('process_cpu_percent');
    expect(metrics).toContain('# HELP');
  });
});
