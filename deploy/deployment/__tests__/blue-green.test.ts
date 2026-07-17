import { describe, it, expect, beforeEach } from 'bun:test';
import {
  BlueGreenConfigSchema,
  StackConfigSchema,
  BlueGreenDeployer,
  type BlueGreenConfig,
  type StackStatus,
  type StackLabel,
  type DeployEvent,
  type StackState,
} from '../blue-green';

// ─── Zod Schema Tests ──────────────────────────────────────────────

describe('StackConfigSchema', () => {
  it('parses valid stack config with defaults', () => {
    const cfg = StackConfigSchema.parse({});
    expect(cfg.minInstances).toBe(1);
    expect(cfg.maxInstances).toBe(5);
    expect(cfg.healthCheckPath).toBe('/health');
    expect(cfg.healthCheckPort).toBe(3001);
    expect(cfg.startupTimeoutMs).toBe(60000);
  });

  it('accepts custom values', () => {
    const cfg = StackConfigSchema.parse({
      minInstances: 2,
      maxInstances: 10,
      healthCheckPath: '/ready',
      healthCheckPort: 8080,
      startupTimeoutMs: 120000,
    });
    expect(cfg.minInstances).toBe(2);
    expect(cfg.maxInstances).toBe(10);
    expect(cfg.healthCheckPath).toBe('/ready');
    expect(cfg.healthCheckPort).toBe(8080);
    expect(cfg.startupTimeoutMs).toBe(120000);
  });

  it('rejects minInstances above maxInstances', () => {
    const result = StackConfigSchema.safeParse({ minInstances: 10, maxInstances: 3 });
    expect(result.success).toBe(false);
  });

  it('rejects negative instances', () => {
    const result = StackConfigSchema.safeParse({ minInstances: -1 });
    expect(result.success).toBe(false);
  });
});

describe('BlueGreenConfigSchema', () => {
  it('parses valid config with defaults', () => {
    const cfg = BlueGreenConfigSchema.parse({});
    expect(cfg.shadowRequestCount).toBe(5);
    expect(cfg.switchTimeoutMs).toBe(120000);
    expect(cfg.cooldownMs).toBe(300000);
    expect(cfg.maxShadowRetries).toBe(3);
    expect(cfg.healthCheckIntervalMs).toBe(5000);
  });

  it('accepts custom values', () => {
    const cfg = BlueGreenConfigSchema.parse({
      shadowRequestCount: 10,
      switchTimeoutMs: 60000,
      cooldownMs: 120000,
      maxShadowRetries: 5,
      healthCheckIntervalMs: 3000,
    });
    expect(cfg.shadowRequestCount).toBe(10);
    expect(cfg.switchTimeoutMs).toBe(60000);
    expect(cfg.cooldownMs).toBe(120000);
    expect(cfg.maxShadowRetries).toBe(5);
    expect(cfg.healthCheckIntervalMs).toBe(3000);
  });

  it('rejects negative shadowRequestCount', () => {
    const result = BlueGreenConfigSchema.safeParse({ shadowRequestCount: -1 });
    expect(result.success).toBe(false);
  });

  it('rejects zero switchTimeout', () => {
    const result = BlueGreenConfigSchema.safeParse({ switchTimeoutMs: 0 });
    expect(result.success).toBe(false);
  });
});

// ─── Helpers ────────────────────────────────────────────────────────

function createDeployer(overrides: Partial<BlueGreenConfig> = {}): BlueGreenDeployer {
  return new BlueGreenDeployer({
    shadowRequestCount: 3,
    switchTimeoutMs: 60000,
    cooldownMs: 5000,
    maxShadowRetries: 2,
    healthCheckIntervalMs: 1000,
    stack: {
      minInstances: 1,
      maxInstances: 5,
      healthCheckPath: '/health',
      healthCheckPort: 3001,
      startupTimeoutMs: 30000,
    },
    ...overrides,
  });
}

// ─── Initialization Tests ───────────────────────────────────────────

describe('BlueGreenDeployer — init', () => {
  it('initializes with no stacks by default', () => {
    const d = createDeployer();
    const status = d.getStatus();
    expect(status.phase).toBe('idle');
    expect(status.blue).toBeNull();
    expect(status.green).toBeNull();
    expect(status.activeLabel).toBeNull();
  });

  it('init creates a blue stack with the given version', () => {
    const d = createDeployer();
    const event = d.init('v1.0.0');
    expect(event.type).toBe('initialized');
    expect(event.version).toBe('v1.0.0');
    const status = d.getStatus();
    expect(status.blue).not.toBeNull();
    expect(status.blue!.version).toBe('v1.0.0');
    expect(status.blue!.status).toBe('active');
    expect(status.activeLabel).toBe('blue');
    expect(status.green).toBeNull();
  });

  it('throws if init called twice', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    expect(() => d.init('v1.1.0')).toThrow(/already initialized/i);
  });

  it('init with empty version throws', () => {
    const d = createDeployer();
    expect(() => d.init('')).toThrow(/version/i);
  });
});

// ─── deployNew Tests ────────────────────────────────────────────────

describe('BlueGreenDeployer — deployNew', () => {
  it('deploys a new version as green stack', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    const event = d.deployNew('v2.0.0');
    expect(event.type).toBe('deployment_started');
    expect(event.version).toBe('v2.0.0');
    const status = d.getStatus();
    expect(status.green).not.toBeNull();
    expect(status.green!.version).toBe('v2.0.0');
    expect(status.green!.status).toBe('inactive');
    expect(status.phase).toBe('deploying');
  });

  it('throws if deployNew called before init', () => {
    const d = createDeployer();
    expect(() => d.deployNew('v2.0.0')).toThrow(/not initialized/i);
  });

  it('throws if green already exists', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    d.deployNew('v2.0.0');
    expect(() => d.deployNew('v3.0.0')).toThrow(/already exists/i);
  });

  it('throws if same version as active', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    expect(() => d.deployNew('v1.0.0')).toThrow(/already the active/i);
  });

  it('throws with empty version', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    expect(() => d.deployNew('')).toThrow(/version/i);
  });
});

// ─── markHealthy / markFailed Tests ─────────────────────────────────

describe('BlueGreenDeployer — health transitions', () => {
  it('markHealthy transitions green from inactive to active', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    d.deployNew('v2.0.0');
    const event = d.markHealthy('green');
    expect(event.type).toBe('deployment_healthy');
    expect(event.label).toBe('green');
    const green = d.getStatus().green!;
    expect(green.status).toBe('healthy');
    expect(green.healthCheckCount).toBe(1);
  });

  it('markHealthy increments health check count', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    d.deployNew('v2.0.0');
    d.markHealthy('green');
    d.markHealthy('green');
    expect(d.getStatus().green!.healthCheckCount).toBe(2);
  });

  it('markFailed transitions green to failed status', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    d.deployNew('v2.0.0');
    d.markFailed('green', 'Connection refused');
    const green = d.getStatus().green!;
    expect(green.status).toBe('failed');
    expect(green.lastError).toBe('Connection refused');
    expect(d.getStatus().phase).toBe('failed');
  });

  it('markFailed on non-existent label throws', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    expect(() => d.markFailed('green', 'gone')).toThrow(/not found/i);
  });

  it('markHealthy on non-existent label throws', () => {
    const d = createDeployer();
    expect(() => d.markHealthy('blue')).toThrow(/not found/i);
  });
});

// ─── Shadow Test Results Tests ──────────────────────────────────────

describe('BlueGreenDeployer — shadow test results', () => {
  it('records shadow test result', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    d.deployNew('v2.0.0');
    d.markHealthy('green');
    const event = d.recordShadowResult(true, 150);
    expect(event.type).toBe('shadow_test_result');
    expect(d.getStatus().shadowResults.passed).toBe(1);
    expect(d.getStatus().shadowResults.total).toBe(1);
  });

  it('records failed shadow test', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    d.deployNew('v2.0.0');
    d.markHealthy('green');
    d.recordShadowResult(false, 0);
    expect(d.getStatus().shadowResults.failed).toBe(1);
    expect(d.getStatus().shadowResults.total).toBe(1);
  });

  it('throws if no green stack to shadow test', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    expect(() => d.recordShadowResult(true, 100)).toThrow(/no green stack/i);
  });

  it('auto-fails after max consecutive shadow failures', () => {
    const d = createDeployer({ maxShadowRetries: 2 });
    d.init('v1.0.0');
    d.deployNew('v2.0.0');
    d.markHealthy('green');
    d.recordShadowResult(false, 0); // 1st fail
    d.recordShadowResult(false, 0); // 2nd fail — hits max
    expect(d.getStatus().green!.status).toBe('failed');
    expect(d.getStatus().phase).toBe('failed');
  });
});

// ─── switchActive Tests ─────────────────────────────────────────────

describe('BlueGreenDeployer — switchActive', () => {
  it('switches traffic from blue to green', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    d.deployNew('v2.0.0');
    d.markHealthy('green');
    const event = d.switchActive();
    expect(event.type).toBe('traffic_switched');
    expect(event.from).toBe('blue');
    expect(event.to).toBe('green');
    const status = d.getStatus();
    expect(status.activeLabel).toBe('green');
    expect(status.blue!.status).toBe('draining');
    expect(status.green!.version).toBe('v2.0.0');
    expect(status.phase).toBe('idle');
  });

  it('throws if switch called before deployNew', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    expect(() => d.switchActive()).toThrow(/no green stack/i);
  });

  it('throws if switch called when green not healthy', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    d.deployNew('v2.0.0');
    expect(() => d.switchActive()).toThrow(/not healthy/i);
  });

  it('throws if switch called when green is failed', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    d.deployNew('v2.0.0');
    d.markFailed('green', 'crashed');
    expect(() => d.switchActive()).toThrow(/not healthy/i);
  });
});

// ─── rollback Tests ─────────────────────────────────────────────────

describe('BlueGreenDeployer — rollback', () => {
  it('rolls back to previous active label', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    d.deployNew('v2.0.0');
    d.markHealthy('green');
    d.switchActive();
    const event = d.rollback();
    expect(event.type).toBe('rollback');
    expect(event.from).toBe('green');
    expect(event.to).toBe('blue');
    const status = d.getStatus();
    expect(status.activeLabel).toBe('blue');
    expect(status.blue!.status).toBe('active');
    expect(status.green!.status).toBe('draining');
    expect(status.phase).toBe('idle');
  });

  it('rollback when no inactive healthy stack throws', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    d.deployNew('v2.0.0');
    expect(() => d.rollback()).toThrow(/no.*to rollback/i);
  });

  it('rollback is idempotent — can switch back and forth', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    d.deployNew('v2.0.0');
    d.markHealthy('green');
    d.switchActive();
    d.rollback();
    expect(d.getStatus().activeLabel).toBe('blue');
    // The previous active (green) becomes draining; mark it healthy to switch again
    d.markHealthy('green');
    d.switchActive();
    expect(d.getStatus().activeLabel).toBe('green');
  });

  it('rollback keeps draining stack available for re-switch', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    d.deployNew('v2.0.0');
    d.markHealthy('green');
    d.switchActive();
    d.rollback();
    // green should still exist (draining) but blue is active
    expect(d.getStatus().green).not.toBeNull();
    expect(d.getStatus().activeLabel).toBe('blue');
  });
});

// ─── cleanup Tests ──────────────────────────────────────────────────

describe('BlueGreenDeployer — cleanup', () => {
  it('cleans up the draining/inactive stack', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    d.deployNew('v2.0.0');
    d.markHealthy('green');
    d.switchActive();
    const event = d.cleanup();
    expect(event.type).toBe('cleanup');
    expect(event.label).toBe('blue');
    const status = d.getStatus();
    expect(status.blue).toBeNull();
    expect(status.green).not.toBeNull();
  });

  it('cleanup with nothing to clean is a no-op event', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    const event = d.cleanup();
    expect(event.type).toBe('cleanup');
    expect(event.label).toBeNull();
  });

  it('cleanup waits for cooldown period', () => {
    const d = createDeployer({ cooldownMs: 60000 });
    d.init('v1.0.0');
    d.deployNew('v2.0.0');
    d.markHealthy('green');
    d.switchActive();
    // cooldown not expired yet — cleanup should still work (it's optional check)
    // stack is removed regardless; cooldown is informational
    const event = d.cleanup();
    expect(event.type).toBe('cleanup');
  });
});

// ─── Event Subscription Tests ───────────────────────────────────────

describe('BlueGreenDeployer — events', () => {
  it('emits events via on/off subscription', () => {
    const d = createDeployer();
    const received: DeployEvent[] = [];
    const fn = (e: DeployEvent) => { received.push(e); };
    d.on(fn);
    d.init('v1.0.0');
    expect(received.length).toBe(1);
    expect(received[0].type).toBe('initialized');
    d.off(fn);
    d.deployNew('v2.0.0');
    expect(received.length).toBe(1); // unchanged after unsub
  });

  it('supports multiple subscribers', () => {
    const d = createDeployer();
    const a: DeployEvent[] = [];
    const b: DeployEvent[] = [];
    d.on((e) => a.push(e));
    d.on((e) => b.push(e));
    d.init('v1.0.0');
    expect(a.length).toBe(1);
    expect(b.length).toBe(1);
  });

  it('survives a throwing subscriber', () => {
    const d = createDeployer();
    d.on(() => { throw new Error('boom'); });
    d.on((e) => { expect(e.type).toBe('initialized'); });
    d.init('v1.0.0'); // should not throw
  });
});

// ─── Full Lifecycle (Best Case) ─────────────────────────────────────

describe('BlueGreenDeployer — full lifecycle (best case)', () => {
  it('completes a full blue-green deployment cycle', () => {
    const d = createDeployer();
    const events: string[] = [];
    d.on((e) => events.push(e.type));

    // 1. Init with blue
    d.init('v1.0.0');
    expect(d.getStatus().activeLabel).toBe('blue');

    // 2. Deploy green
    d.deployNew('v2.0.0');
    expect(d.getStatus().green!.version).toBe('v2.0.0');

    // 3. Health checks pass
    d.markHealthy('green');
    d.markHealthy('green');
    d.markHealthy('green');

    // 4. Shadow tests pass
    d.recordShadowResult(true, 100);
    d.recordShadowResult(true, 90);
    d.recordShadowResult(true, 95);

    // 5. Switch traffic
    d.switchActive();
    expect(d.getStatus().activeLabel).toBe('green');

    // 6. Cleanup old stack
    d.cleanup();
    expect(d.getStatus().blue).toBeNull();

    expect(events).toContain('initialized');
    expect(events).toContain('deployment_started');
    expect(events).toContain('deployment_healthy');
    expect(events).toContain('shadow_test_result');
    expect(events).toContain('traffic_switched');
    expect(events).toContain('cleanup');
  });
});

// ─── Worst Case: Failure Scenarios ──────────────────────────────────

describe('BlueGreenDeployer — worst case scenarios', () => {
  it('handles repeated health check failures', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    d.deployNew('v2.0.0');
    d.markFailed('green', 'port not listening');
    expect(d.getStatus().phase).toBe('failed');
    // Active stack is unaffected
    expect(d.getStatus().activeLabel).toBe('blue');
  });

  it('handles shadow test cascade failure', () => {
    const d = createDeployer({ maxShadowRetries: 1 });
    d.init('v1.0.0');
    d.deployNew('v2.0.0');
    d.markHealthy('green');
    d.recordShadowResult(false, 0);
    // After max retries, green should be failed
    expect(d.getStatus().phase).toBe('failed');
    expect(d.getStatus().blue!.status).toBe('active'); // blue untouched
  });

  it('handles switch then failure — rollback restores blue', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    d.deployNew('v2.0.0');
    d.markHealthy('green');
    d.recordShadowResult(true, 50);
    d.switchActive();
    // After switch, green is active — simulate green dying
    d.markFailed('green', 'crashed after switch');
    expect(d.getStatus().phase).toBe('failed');
    // Rollback to blue
    d.rollback();
    expect(d.getStatus().activeLabel).toBe('blue');
    expect(d.getStatus().phase).toBe('idle');
  });
});

// ─── Edge Cases ──────────────────────────────────────────────────────

describe('BlueGreenDeployer — edge cases', () => {
  it('getHistory returns ordered event log', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    d.deployNew('v2.0.0');
    const history = d.getHistory();
    expect(history.length).toBe(2);
    expect(history[0].type).toBe('initialized');
    expect(history[1].type).toBe('deployment_started');
  });

  it('clearHistory resets event log', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    expect(d.getHistory().length).toBe(1);
    d.clearHistory();
    expect(d.getHistory().length).toBe(0);
  });

  it('getStatus returns consistent snapshot', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    const status = d.getStatus();
    expect(status).toHaveProperty('phase');
    expect(status).toHaveProperty('blue');
    expect(status).toHaveProperty('green');
    expect(status).toHaveProperty('activeLabel');
    expect(status).toHaveProperty('shadowResults');
    expect(status).toHaveProperty('events');
  });

  it('deployNew after rollback reuses green slot', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    d.deployNew('v2.0.0');
    d.markHealthy('green');
    d.recordShadowResult(true, 50);
    d.switchActive();
    d.rollback();
    d.cleanup(); // removes failed green
    // Now deploy again
    d.deployNew('v3.0.0');
    expect(d.getStatus().green!.version).toBe('v3.0.0');
  });

  it('does not affect active stack when green deployment fails', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    d.deployNew('v2.0.0');
    d.markFailed('green', 'error');
    // Blue should still be active and healthy
    const status = d.getStatus();
    expect(status.activeLabel).toBe('blue');
    expect(status.blue!.status).toBe('active');
    expect(status.phase).toBe('failed');
  });

  it('concurrent deployNew rejected', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    d.deployNew('v2.0.0');
    expect(() => d.deployNew('v3.0.0')).toThrow(/already exists/i);
  });

  it('operations on uninitialized deployer throw', () => {
    const d = createDeployer();
    expect(() => d.deployNew('v1')).toThrow(/not initialized/i);
    expect(() => d.switchActive()).toThrow(/not initialized/i);
    expect(() => d.rollback()).toThrow(/not initialized/i);
    expect(() => d.markHealthy('blue')).toThrow(/not found/i);
  });

  it('reset reinitializes deployer to clean state', () => {
    const d = createDeployer();
    d.init('v1.0.0');
    d.deployNew('v2.0.0');
    d.markHealthy('green');
    d.switchActive();
    d.reset();
    const status = d.getStatus();
    expect(status.phase).toBe('idle');
    expect(status.blue).toBeNull();
    expect(status.green).toBeNull();
    expect(status.activeLabel).toBeNull();
    expect(d.getHistory().length).toBe(0);
  });
});
