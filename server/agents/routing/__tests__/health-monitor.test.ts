import { describe, it, expect } from 'bun:test';
import { ProviderHealthMonitor } from '../health-monitor';

function mockProvider(id: string, ok: boolean, latencyMs = 10) {
  return {
    providerId: id,
    checkFn: async () => ({ ok, latencyMs }),
    intervalMs: 60000,
    failureThreshold: 3,
    recoveryThreshold: 2,
  };
}

describe('ProviderHealthMonitor', () => {
  describe('registerProvider / unregisterProvider', () => {
    it('registers a provider with default health', () => {
      const m = new ProviderHealthMonitor();
      m.registerProvider(mockProvider('claude', true));
      const h = m.getHealth('claude');
      expect(h).toBeDefined();
      expect(h!.status).toBe('healthy');
      expect(h!.consecutiveFailures).toBe(0);
    });

    it('unregisterProvider removes provider', () => {
      const m = new ProviderHealthMonitor();
      m.registerProvider(mockProvider('claude', true));
      expect(m.unregisterProvider('claude')).toBe(true);
      expect(m.getHealth('claude')).toBeUndefined();
    });
  });

  describe('checkProvider', () => {
    it('records a successful check', async () => {
      const m = new ProviderHealthMonitor();
      m.registerProvider(mockProvider('claude', true, 25));
      const result = await m.checkProvider('claude');
      expect(result.status).toBe('healthy');
      expect(result.latencyMs).toBe(25);
      expect(result.providerId).toBe('claude');

      const h = m.getHealth('claude')!;
      expect(h.totalChecks).toBe(1);
      expect(h.successfulChecks).toBe(1);
      expect(h.avgLatencyMs).toBe(25);
    });

    it('tracks consecutive failures', async () => {
      const m = new ProviderHealthMonitor();
      m.registerProvider(mockProvider('claude', false));

      await m.checkProvider('claude');
      expect(m.getHealth('claude')!.status).toBe('degraded');
      expect(m.getHealth('claude')!.consecutiveFailures).toBe(1);

      await m.checkProvider('claude');
      expect(m.getHealth('claude')!.status).toBe('degraded');

      await m.checkProvider('claude');
      expect(m.getHealth('claude')!.status).toBe('unhealthy');
      expect(m.getHealth('claude')!.disabledAt).toBeTruthy();
    });

    it('recovers after success threshold', async () => {
      const m = new ProviderHealthMonitor();
      m.registerProvider(mockProvider('claude', false));

      for (let i = 0; i < 3; i++) await m.checkProvider('claude');
      expect(m.getHealth('claude')!.status).toBe('unhealthy');

      const cfg = m as any;
      const provider = cfg.providers.get('claude');
      provider.checkFn = async () => ({ ok: true, latencyMs: 10 });

      await m.checkProvider('claude');
      expect(m.getHealth('claude')!.status).toBe('degraded');

      await m.checkProvider('claude');
      expect(m.getHealth('claude')!.status).toBe('healthy');
    });
  });

  describe('checkAll', () => {
    it('checks all registered providers', async () => {
      const m = new ProviderHealthMonitor();
      m.registerProvider(mockProvider('claude', true));
      m.registerProvider(mockProvider('gpt', true));

      const results = await m.checkAll();
      expect(results).toHaveLength(2);
      expect(results.every(r => r.status === 'healthy')).toBe(true);
    });
  });

  describe('isHealthy / isAvailable', () => {
    it('isHealthy returns true only for healthy', async () => {
      const m = new ProviderHealthMonitor();
      m.registerProvider(mockProvider('claude', false));

      expect(m.isHealthy('claude')).toBe(true);
      expect(m.isAvailable('claude')).toBe(true);

      for (let i = 0; i < 3; i++) await m.checkProvider('claude');

      expect(m.isHealthy('claude')).toBe(false);
      expect(m.isAvailable('claude')).toBe(false);
    });
  });

  describe('getUnhealthyProviders / getHealthyProviders', () => {
    it('lists unhealthy and healthy providers', async () => {
      const m = new ProviderHealthMonitor();
      m.registerProvider(mockProvider('claude', false));
      m.registerProvider(mockProvider('gpt', true));
      m.registerProvider(mockProvider('haiku', false));

      for (let i = 0; i < 3; i++) {
        await m.checkProvider('claude');
        await m.checkProvider('haiku');
      }
      await m.checkProvider('gpt');
      await m.checkProvider('gpt');

      const unhealthy = m.getUnhealthyProviders();
      expect(unhealthy).toContain('claude');
      expect(unhealthy).toContain('haiku');
      expect(unhealthy).not.toContain('gpt');

      const healthy = m.getHealthyProviders();
      expect(healthy).toContain('gpt');
    });
  });

  describe('forceDisable / forceEnable', () => {
    it('forceDisable manually disables a provider', () => {
      const m = new ProviderHealthMonitor();
      m.registerProvider(mockProvider('claude', true));
      expect(m.forceDisable('claude', 'Maintenance')).toBe(true);
      expect(m.getHealth('claude')!.status).toBe('disabled');
      expect(m.getHealth('claude')!.disabledReason).toBe('Maintenance');
    });

    it('forceEnable re-enables a disabled provider', () => {
      const m = new ProviderHealthMonitor();
      m.registerProvider(mockProvider('claude', true));
      m.forceDisable('claude');
      expect(m.forceEnable('claude')).toBe(true);
      expect(m.getHealth('claude')!.status).toBe('healthy');
      expect(m.getHealth('claude')!.consecutiveFailures).toBe(0);
    });
  });

  describe('onStatusChange', () => {
    it('emits events on status transitions', async () => {
      const m = new ProviderHealthMonitor();
      m.registerProvider(mockProvider('claude', false));

      const events: string[] = [];
      m.onStatusChange(e => events.push(`${e.previousStatus}->${e.newStatus}`));

      await m.checkProvider('claude');
      expect(events).toContain('healthy->degraded');

      await m.checkProvider('claude');
      await m.checkProvider('claude');
      expect(events).toContain('degraded->unhealthy');
    });
  });

  describe('getSummary', () => {
    it('returns accurate counts', async () => {
      const m = new ProviderHealthMonitor();
      m.registerProvider(mockProvider('ok1', true));
      m.registerProvider(mockProvider('ok2', true));
      m.registerProvider(mockProvider('bad', false));

      for (let i = 0; i < 3; i++) await m.checkProvider('bad');
      await m.checkProvider('ok1');
      await m.checkProvider('ok2');

      const s = m.getSummary();
      expect(s.total).toBe(3);
      expect(s.healthy).toBe(2);
      expect(s.unhealthy).toBe(1);
    });
  });

  describe('resetStats', () => {
    it('resets health stats for a provider', async () => {
      const m = new ProviderHealthMonitor();
      m.registerProvider(mockProvider('claude', true));
      await m.checkProvider('claude');
      expect(m.resetStats('claude')).toBe(true);
      const h = m.getHealth('claude')!;
      expect(h.totalChecks).toBe(0);
      expect(h.avgLatencyMs).toBe(0);
    });
  });

  describe('getLastResult', () => {
    it('returns last check result', async () => {
      const m = new ProviderHealthMonitor();
      m.registerProvider(mockProvider('claude', true, 42));
      await m.checkProvider('claude');
      const r = m.getLastResult('claude');
      expect(r).toBeDefined();
      expect(r!.latencyMs).toBe(42);
      expect(r!.status).toBe('healthy');
    });
  });

  describe('error handling', () => {
    it('handles check function throwing', async () => {
      const m = new ProviderHealthMonitor();
      m.registerProvider({
        providerId: 'bad', checkFn: async () => { throw new Error('Network error'); },
        intervalMs: 60000, failureThreshold: 1, recoveryThreshold: 2,
      });
      const r = await m.checkProvider('bad');
      expect(r.status).toBe('unhealthy');
      expect(r.error).toContain('Network error');
    });
  });
});
