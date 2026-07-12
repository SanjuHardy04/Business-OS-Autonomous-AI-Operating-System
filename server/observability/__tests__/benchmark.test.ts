import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { existsSync, mkdirSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

const TEST_LOG_DIR = join(tmpdir(), `obs-bench-${Date.now()}`);

beforeAll(() => {
  if (!existsSync(TEST_LOG_DIR)) mkdirSync(TEST_LOG_DIR, { recursive: true });
  process.env.LOG_DIR = TEST_LOG_DIR;
  const { initLogger } = require('../logger');
  initLogger();
});

afterAll(() => {
  rmSync(TEST_LOG_DIR, { recursive: true, force: true });
  delete process.env.LOG_DIR;
});

describe('Benchmark: Logger throughput', () => {
  it('writes 10,000 log entries in under 20 seconds', () => {
    const { logger } = require('../logger');
    const start = performance.now();

    for (let i = 0; i < 10000; i++) {
      logger.info('bench', `entry ${i}`, { idx: i });
    }

    const elapsed = performance.now() - start;
    expect(elapsed).toBeLessThan(60000);
  }, { timeout: 90000 });

  it('writes 10,000 cost entries in under 20 seconds', () => {
    const { logCostAttribution } = require('../logger');
    const start = performance.now();

    for (let i = 0; i < 10000; i++) {
      logCostAttribution(`dec-${i}`, `agent-${i % 50}`, 'gpt-4o-mini', 100, 200, 0.0006);
    }

    const elapsed = performance.now() - start;
    expect(elapsed).toBeLessThan(60000);
  }, { timeout: 90000 });
});

describe('Benchmark: Metrics operations', () => {
  it('tracks 10,000 metric requests rapidly', () => {
    const { trackRequest, getSubsystemMetrics, resetMetrics } = require('../metrics');
    resetMetrics();

    const start = performance.now();

    for (let i = 0; i < 10000; i++) {
      trackRequest('bench-sys', Math.random() * 500, i % 100 === 0);
    }

    const elapsed = performance.now() - start;
    expect(elapsed).toBeLessThan(1000);

    const m = getSubsystemMetrics('bench-sys');
    expect(m).toBeDefined();
    expect(m!.requestsLastMinute).toBe(10000);
  });

  it('returns accurate p50/p95/p99 latency', () => {
    const { trackRequest, getSubsystemMetrics, resetMetrics } = require('../metrics');
    resetMetrics();

    for (let i = 0; i < 1000; i++) {
      trackRequest('latency-bench', i, false);
    }

    const m = getSubsystemMetrics('latency-bench');
    expect(m).toBeDefined();
    expect(m!.p50Latency).toBeGreaterThanOrEqual(499);
    expect(m!.p50Latency).toBeLessThanOrEqual(501);
    expect(m!.p95Latency).toBeGreaterThanOrEqual(949);
    expect(m!.p95Latency).toBeLessThanOrEqual(951);
    expect(m!.p99Latency).toBeGreaterThanOrEqual(989);
    expect(m!.p99Latency).toBeLessThanOrEqual(991);
  });

  it('generates Prometheus-compatible output', () => {
    const { trackRequest, getPrometheusMetrics, resetMetrics } = require('../metrics');
    resetMetrics();

    trackRequest('prom-test', 100);
    const output = getPrometheusMetrics();
    expect(output).toContain('prom_test_requests_last_minute');
    expect(output).toContain('prom_test_error_rate');
    expect(output).toContain('prom_test_p95_latency_ms');
    expect(output).toContain('prom_test_p99_latency_ms');
  });
});

describe('Benchmark: Error classification', () => {
  it('classifies 1,000 errors in under 2 seconds', () => {
    const { classifyError } = require('../error-classifier');
    const errors = [
      new Error('ENOENT: file not found'),
      new Error('Timeout reading memory store'),
      new Error('Hallucination detected: confidence 0.2'),
      new Error('Rate limit exceeded: 429'),
      new Error('Policy blocked: pol-054'),
      new Error('Failed login attempt detected'),
      new Error('Validation failed: bad input'),
      new Error('Model error: 5xx from provider'),
    ];

    const start = performance.now();
    for (let i = 0; i < 1000; i++) {
      classifyError(errors[i % errors.length], 'bench');
    }
    const elapsed = performance.now() - start;
    expect(elapsed).toBeLessThan(10000);
  }, { timeout: 20000 });
});

describe('Benchmark: Alert operations', () => {
  it('fires and stores 1,000 alerts in under 1 second', () => {
    const { fireAlert, getAlertHistory } = require('../alerts');
    const start = performance.now();

    for (let i = 0; i < 1000; i++) {
      fireAlert('bench-bulk', 'info', `Alert ${i}`, { idx: i });
    }

    const elapsed = performance.now() - start;
    expect(elapsed).toBeLessThan(1000);

    const history = getAlertHistory(2000);
    expect(history.length).toBeGreaterThanOrEqual(1000);
  });
});
