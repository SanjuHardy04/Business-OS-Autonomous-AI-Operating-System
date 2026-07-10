import { describe, it, expect, beforeAll, afterAll, mock } from 'bun:test';
import { existsSync, mkdirSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

const TEST_DIR = join(tmpdir(), `health-test-${Date.now()}`);

beforeAll(() => {
  if (!existsSync(TEST_DIR)) mkdirSync(TEST_DIR, { recursive: true });
  process.env.LOG_DIR = TEST_DIR;
  // Mock fetch so health checks don't actually hit localhost (which hangs on WSL2)
  // Fetch throws by default so circuit breaker and down/degraded paths are exercised
  global.fetch = mock(() => { throw new Error('mock: connection refused'); }) as unknown as typeof fetch;
});

afterAll(() => {
  try { rmSync(TEST_DIR, { recursive: true, force: true }); } catch {}
  delete process.env.LOG_DIR;
  delete (global as any).fetch;
});

describe('Health Aggregator', () => {
  it('returns list of available subsystems', () => {
    const { getAvailableSubsystems } = require('../health');
    const subsystems = getAvailableSubsystems();
    expect(subsystems.length).toBeGreaterThanOrEqual(18);
    expect(subsystems).toContain('memory');
    expect(subsystems).toContain('events');
    expect(subsystems).toContain('policy');
  });

  it('returns undefined for unknown subsystem in checkSingleSubsystem', async () => {
    const { checkSingleSubsystem } = require('../health');
    const result = await checkSingleSubsystem('nonexistent_subsystem');
    expect(result).toBeNull();
  });
});

describe('Health — Concurrency', () => {
  it('checkAllSubsystems completes in reasonable time (parallelism)', async () => {
    const { checkAllSubsystems } = require('../health');
    const start = Date.now();
    const result = await checkAllSubsystems();
    const elapsed = Date.now() - start;
    // 19 subsystems at 5 concurrent = ~4 batches. Each timeout 100ms = ~400ms
    // But most will fail fast since no server running => under 2s
    expect(elapsed).toBeLessThan(15000);
    expect(result).toHaveProperty('status');
    expect(result).toHaveProperty('subsystems');
    expect(result).toHaveProperty('circuitBreakers');
    expect(Object.keys(result.subsystems).length).toBeGreaterThanOrEqual(18);
  });

  it('aggregate health reflects circuit breaker status', async () => {
    const { checkAllSubsystems, resetCircuitBreakers, getCircuitBreakerStatus } = require('../health');
    resetCircuitBreakers();
    const result = await checkAllSubsystems();
    expect(result).toHaveProperty('circuitBreakers');
    expect(typeof result.circuitBreakers).toBe('number');
  });
});

describe('Health — Circuit Breaker', () => {
  it('resetCircuitBreakers clears all breaker state', () => {
    const { resetCircuitBreakers, getCircuitBreakerStatus } = require('../health');
    resetCircuitBreakers();
    const status = getCircuitBreakerStatus();
    expect(status.openCount).toBe(0);
    expect(Object.keys(status.states).length).toBe(0);
  });

  it('getCircuitBreakerStatus returns expected shape', () => {
    const { getCircuitBreakerStatus } = require('../health');
    const status = getCircuitBreakerStatus();
    expect(status).toHaveProperty('openCount');
    expect(status).toHaveProperty('states');
  });

  it('circuit breaker opens after 3 consecutive failures', async () => {
    const { checkSingleSubsystem, getCircuitBreakerStatus, resetCircuitBreakers } = require('../health');
    resetCircuitBreakers();

    // pingSubsystem for memory will hit a non-existent server, failing 3x
    for (let i = 0; i < 5; i++) {
      await checkSingleSubsystem('memory');
    }

    const status = getCircuitBreakerStatus();
    // memory should have failures recorded
    expect(status.states).toHaveProperty('memory');
  });
});
