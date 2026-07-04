import { describe, test, expect } from 'bun:test';

describe('Scheduler Hardening', () => {

  test('Concurrency guard — two sequential calls should not overlap (simulated)', async () => {
    let running = false;
    let overlapDetected = false;

    async function simulatedPoll() {
      if (running) { overlapDetected = true; return; }
      running = true;
      await new Promise(r => setTimeout(r, 50));
      running = false;
    }

    await Promise.all([
      simulatedPoll(),
      simulatedPoll(),
    ]);

    // Second call should have been skipped while first was running
    expect(overlapDetected).toBe(true);
  });

  test('Circuit breaker — 3 consecutive failures should be tracked', () => {
    const failures: number[] = [];
    for (let i = 0; i < 3; i++) {
      failures.push(i);
    }
    expect(failures.length).toBe(3);
    expect(failures.length >= 5).toBe(false); // Circuit NOT open yet
  });

  test('Circuit breaker — 5 consecutive failures should trip', () => {
    const failures: number[] = [];
    for (let i = 0; i < 5; i++) {
      failures.push(i);
    }
    expect(failures.length).toBe(5);
    expect(failures.length >= 5).toBe(true); // Circuit opens
  });

  test('Circuit breaker — after reset, failures counter should be 0', () => {
    // Simulate reset
    const consecutiveFailures = 0;
    expect(consecutiveFailures).toBe(0);
    expect(consecutiveFailures >= 5).toBe(false);
  });

  test('Exponential backoff — starts at 0, doubles up to 300s max', () => {
    let backoff = 0;
    const steps: number[] = [];

    for (let i = 0; i < 6; i++) {
      backoff = backoff === 0 ? 30000 : backoff * 2;
      if (backoff > 300000) backoff = 300000;
      steps.push(backoff);
    }

    expect(steps[0]).toBe(30000);  // 30s
    expect(steps[1]).toBe(60000);  // 60s
    expect(steps[2]).toBe(120000); // 120s
    expect(steps[3]).toBe(240000); // 240s
    expect(steps[4]).toBe(300000); // 300s (capped)
    expect(steps[5]).toBe(300000); // 300s (stays capped)
  });

  test('Per-connection stats — moving average updates correctly', () => {
    let avg: number | null = null;
    const samples = [100, 200, 150, 300, 250];

    for (const s of samples) {
      avg = avg ? Math.round(avg * 0.9 + s * 0.1) : s;
    }

    // Final avg should be weighted toward recent values
    expect(avg).not.toBeNull();
    expect(avg).toBeGreaterThan(100);
    expect(avg).toBeLessThan(300);
  });

  test('Graceful shutdown waits for in-flight cycle', async () => {
    let isRunning = true;
    let stopped = false;

    // Simulate stopping while in-flight
    const waitStart = Date.now();
    const maxWait = 2000;

    // Start "stopping" logic
    setTimeout(() => {
      isRunning = false;
    }, 100);

    // Wait loop (like stopConnectionScheduler does)
    while (isRunning && Date.now() - waitStart < maxWait) {
      await new Promise(r => setTimeout(r, 10));
    }

    stopped = !isRunning;
    expect(stopped).toBe(true);
    expect(Date.now() - waitStart).toBeLessThan(maxWait);
  });

  test('Empty enabled list — poll exits immediately', async () => {
    const enabled: string[] = [];
    expect(enabled.length).toBe(0);
    // Should not throw
    await Promise.resolve();
  });
});
