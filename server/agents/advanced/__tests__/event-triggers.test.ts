import { describe, it, expect } from 'bun:test';
import {
  EventTriggerEngine, eventTriggerEngine,
  EventTriggerSpecSchema, EventTriggerRecordSchema,
  EventTriggerConfigSchema, EventTriggerStatsSchema, EventTriggerHealthSchema,
  EventTriggerMatchSchema,
} from '../event-triggers';

function createEngine(config?: any) {
  return new EventTriggerEngine(config);
}

describe('EventTriggerEngine — Zod Schemas', () => {
  it('validates EventTriggerSpec with defaults', () => {
    const result = EventTriggerSpecSchema.parse({ name: 'test-trigger', eventType: 'customer.created' });
    expect(result.name).toBe('test-trigger');
    expect(result.eventType).toBe('customer.created');
    expect(result.enabled).toBe(true);
    expect(result.description).toBe('');
    expect(result.metadata).toEqual({});
  });

  it('validates EventTriggerSpec with all fields', () => {
    const result = EventTriggerSpecSchema.parse({
      name: 'signup', eventType: 'user.*', source: 'auth', maxFires: 5, cooldownMs: 60000, enabled: false,
      payloadFilter: { plan: 'premium' }, description: 'Premium signup', metadata: { dept: 'sales' },
    });
    expect(result.name).toBe('signup');
    expect(result.maxFires).toBe(5);
    expect(result.cooldownMs).toBe(60000);
    expect(result.enabled).toBe(false);
    expect(result.payloadFilter).toEqual({ plan: 'premium' });
  });

  it('validates EventTriggerRecord', () => {
    const result = EventTriggerRecordSchema.parse({
      triggerId: 't1', name: 'test', eventType: 'order.placed',
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    });
    expect(result.triggerId).toBe('t1');
    expect(result.fireCount).toBe(0);
    expect(result.enabled).toBe(true);
  });

  it('validates EventTriggerConfig with defaults', () => {
    const result = EventTriggerConfigSchema.parse({});
    expect(result.maxTriggers).toBe(1000);
    expect(result.maxFilterDepth).toBe(5);
  });

  it('validates EventTriggerStats', () => {
    const result = EventTriggerStatsSchema.parse({ totalTriggers: 3, enabledTriggers: 2, totalFires: 10, latestFireAt: null, byEventType: {} });
    expect(result.totalTriggers).toBe(3);
  });

  it('validates EventTriggerHealth', () => {
    const result = EventTriggerHealthSchema.parse({ status: 'healthy', totalTriggers: 3, enabledTriggers: 2, activeTriggers: 1, totalFires: 10 });
    expect(result.status).toBe('healthy');
  });

  it('validates EventTriggerMatch', () => {
    const result = EventTriggerMatchSchema.parse({ triggerId: 't1', name: 'test', eventType: 'order.placed', matchedAt: new Date().toISOString() });
    expect(result.triggerId).toBe('t1');
  });
});

describe('EventTriggerEngine — Config', () => {
  it('creates with default config', () => {
    const e = createEngine();
    expect(e.getConfig().maxTriggers).toBe(1000);
  });

  it('creates with custom config', () => {
    const e = createEngine({ maxTriggers: 500 });
    expect(e.getConfig().maxTriggers).toBe(500);
  });

  it('updates config', () => {
    const e = createEngine();
    e.updateConfig({ maxTriggers: 200 });
    expect(e.getConfig().maxTriggers).toBe(200);
  });
});

describe('EventTriggerEngine — Trigger Management', () => {
  it('registers a trigger', () => {
    const e = createEngine();
    const t = e.registerTrigger({ name: 'test', eventType: 'order.placed' });
    expect(t.name).toBe('test');
    expect(t.triggerId).toBeDefined();
    expect(t.fireCount).toBe(0);
    expect(t.enabled).toBe(true);
  });

  it('gets all triggers', () => {
    const e = createEngine();
    e.registerTrigger({ name: 't1', eventType: 'order.placed' });
    e.registerTrigger({ name: 't2', eventType: 'user.created' });
    expect(e.getAllTriggers().length).toBe(2);
  });

  it('gets trigger by id', () => {
    const e = createEngine();
    const t = e.registerTrigger({ name: 'test', eventType: 'order.placed' });
    expect(e.getTrigger(t.triggerId)?.name).toBe('test');
  });

  it('returns undefined for unknown trigger', () => {
    const e = createEngine();
    expect(e.getTrigger('nonexistent')).toBeUndefined();
  });

  it('removes a trigger', () => {
    const e = createEngine();
    const t = e.registerTrigger({ name: 'test', eventType: 'order.placed' });
    expect(e.removeTrigger(t.triggerId)).toBe(true);
    expect(e.getAllTriggers().length).toBe(0);
  });

  it('returns false when removing nonexistent trigger', () => {
    const e = createEngine();
    expect(e.removeTrigger('nonexistent')).toBe(false);
  });

  it('lists only enabled triggers', () => {
    const e = createEngine();
    e.registerTrigger({ name: 't1', eventType: 'order.placed' });
    e.registerTrigger({ name: 't2', eventType: 'order.placed', enabled: false });
    expect(e.getEnabledTriggers().length).toBe(1);
  });

  it('throws when max triggers reached', () => {
    const e = createEngine({ maxTriggers: 1 });
    e.registerTrigger({ name: 't1', eventType: 'order.placed' });
    expect(() => e.registerTrigger({ name: 't2', eventType: 'user.created' })).toThrow('Max triggers');
  });
});

describe('EventTriggerEngine — Event Evaluation', () => {
  it('matches exact event type', () => {
    const e = createEngine();
    e.registerTrigger({ name: 'on-order', eventType: 'order.placed' });
    const matches = e.evaluateEvent({ type: 'order.placed' });
    expect(matches.length).toBe(1);
    expect(matches[0].name).toBe('on-order');
  });

  it('does not match different event type', () => {
    const e = createEngine();
    e.registerTrigger({ name: 'on-order', eventType: 'order.placed' });
    const matches = e.evaluateEvent({ type: 'user.created' });
    expect(matches.length).toBe(0);
  });

  it('matches glob event type', () => {
    const e = createEngine();
    e.registerTrigger({ name: 'all-orders', eventType: 'order.*' });
    expect(e.evaluateEvent({ type: 'order.placed' }).length).toBe(1);
    expect(e.evaluateEvent({ type: 'order.shipped' }).length).toBe(1);
    expect(e.evaluateEvent({ type: 'user.created' }).length).toBe(0);
  });

  it('matches wildcard event type', () => {
    const e = createEngine();
    e.registerTrigger({ name: 'all', eventType: '*' });
    expect(e.evaluateEvent({ type: 'anything' }).length).toBe(1);
  });

  it('filters by source', () => {
    const e = createEngine();
    e.registerTrigger({ name: 'auth-events', eventType: '*', source: 'auth' });
    expect(e.evaluateEvent({ type: 'login', source: 'auth' }).length).toBe(1);
    expect(e.evaluateEvent({ type: 'login', source: 'api' }).length).toBe(0);
  });

  it('filters by source with glob', () => {
    const e = createEngine();
    e.registerTrigger({ name: 'internal', eventType: '*', source: 'internal.*' });
    expect(e.evaluateEvent({ type: 'deploy', source: 'internal.ci' }).length).toBe(1);
    expect(e.evaluateEvent({ type: 'deploy', source: 'external.webhook' }).length).toBe(0);
  });

  it('filters by payload', () => {
    const e = createEngine();
    e.registerTrigger({ name: 'premium-signup', eventType: 'user.created', payloadFilter: { plan: 'premium' } });
    expect(e.evaluateEvent({ type: 'user.created', payload: { plan: 'premium' } }).length).toBe(1);
    expect(e.evaluateEvent({ type: 'user.created', payload: { plan: 'free' } }).length).toBe(0);
  });

  it('filters by nested payload', () => {
    const e = createEngine();
    e.registerTrigger({ name: 'enterprise', eventType: 'user.created', payloadFilter: { account: { tier: 'enterprise' } } });
    expect(e.evaluateEvent({ type: 'user.created', payload: { account: { tier: 'enterprise' } } }).length).toBe(1);
    expect(e.evaluateEvent({ type: 'user.created', payload: { account: { tier: 'basic' } } }).length).toBe(0);
  });

  it('does not return disabled triggers', () => {
    const e = createEngine();
    e.registerTrigger({ name: 'disabled', eventType: '*', enabled: false });
    expect(e.evaluateEvent({ type: 'anything' }).length).toBe(0);
  });

  it('does not return triggers past maxFires', () => {
    const e = createEngine();
    const t = e.registerTrigger({ name: 'one-time', eventType: '*', maxFires: 1 });
    e.fireTrigger(t.triggerId);
    expect(e.evaluateEvent({ type: 'anything' }).length).toBe(0);
  });

  it('respects cooldown', () => {
    const e = createEngine();
    const t = e.registerTrigger({ name: 'cooldown', eventType: '*', cooldownMs: 60000 });
    e.fireTrigger(t.triggerId);
    expect(e.evaluateEvent({ type: 'anything' }).length).toBe(0);
  });
});

describe('EventTriggerEngine — Fire Trigger', () => {
  it('increments fireCount', () => {
    const e = createEngine();
    const t = e.registerTrigger({ name: 'test', eventType: '*' });
    e.fireTrigger(t.triggerId);
    expect(e.getTrigger(t.triggerId)?.fireCount).toBe(1);
  });

  it('disables trigger when maxFires reached', () => {
    const e = createEngine();
    const t = e.registerTrigger({ name: 'limited', eventType: '*', maxFires: 2 });
    e.fireTrigger(t.triggerId);
    e.fireTrigger(t.triggerId);
    expect(e.getTrigger(t.triggerId)?.enabled).toBe(false);
  });

  it('stores lastFireResult', () => {
    const e = createEngine();
    const t = e.registerTrigger({ name: 'test', eventType: '*' });
    e.fireTrigger(t.triggerId, 'completed');
    expect(e.getTrigger(t.triggerId)?.lastFireResult).toBe('completed');
  });

  it('returns undefined for unknown trigger', () => {
    const e = createEngine();
    expect(e.fireTrigger('nonexistent')).toBeUndefined();
  });
});

describe('EventTriggerEngine — Stats & Health', () => {
  it('reports zero stats initially', () => {
    const e = createEngine();
    expect(e.getStats().totalTriggers).toBe(0);
    expect(e.getStats().totalFires).toBe(0);
  });

  it('tracks total triggers', () => {
    const e = createEngine();
    e.registerTrigger({ name: 't1', eventType: 'order.placed' });
    e.registerTrigger({ name: 't2', eventType: 'user.created' });
    expect(e.getStats().totalTriggers).toBe(2);
  });

  it('tracks byEventType', () => {
    const e = createEngine();
    e.registerTrigger({ name: 't1', eventType: 'order.placed' });
    e.registerTrigger({ name: 't2', eventType: 'order.placed' });
    e.registerTrigger({ name: 't3', eventType: 'user.created' });
    const stats = e.getStats();
    expect(stats.byEventType['order.placed']).toBe(2);
    expect(stats.byEventType['user.created']).toBe(1);
  });

  it('reports health as degraded with zero triggers', () => {
    const e = createEngine();
    expect(e.getHealth().status).toBe('degraded');
  });

  it('reports healthy with registered triggers', () => {
    const e = createEngine();
    e.registerTrigger({ name: 't1', eventType: '*' });
    expect(e.getHealth().status).toBe('healthy');
  });
});

describe('EventTriggerEngine — Export/Import', () => {
  it('exports full state', () => {
    const e = createEngine();
    const t = e.registerTrigger({ name: 'export-test', eventType: '*' });
    e.fireTrigger(t.triggerId);
    const data = e.exportData();
    expect(data.triggers.length).toBe(1);
    expect(data.totalFires).toBe(1);
  });

  it('imports triggers and state', () => {
    const e1 = createEngine();
    const t = e1.registerTrigger({ name: 'import-test', eventType: '*' });
    const data = e1.exportData();

    const e2 = createEngine();
    const result = e2.importData(data);
    expect(result.triggers).toBe(1);
    expect(e2.getTrigger(t.triggerId)?.name).toBe('import-test');
  });

  it('import preserves config', () => {
    const e1 = createEngine({ maxTriggers: 777 });
    const data = e1.exportData();
    const e2 = createEngine();
    e2.importData(data);
    expect(e2.getConfig().maxTriggers).toBe(777);
  });
});

describe('EventTriggerEngine — Singleton', () => {
  it('is an instance of EventTriggerEngine', () => {
    expect(eventTriggerEngine).toBeInstanceOf(EventTriggerEngine);
  });
});

describe('EventTriggerEngine — Edge Cases', () => {
  it('generates unique triggerId when not provided', () => {
    const e = createEngine();
    const t1 = e.registerTrigger({ name: 't1', eventType: '*' });
    const t2 = e.registerTrigger({ name: 't2', eventType: '*' });
    expect(t1.triggerId).not.toBe(t2.triggerId);
  });

  it('preserves provided triggerId', () => {
    const e = createEngine();
    const t = e.registerTrigger({ name: 'test', eventType: '*', triggerId: 'my-custom-id' });
    expect(t.triggerId).toBe('my-custom-id');
  });

  it('handles empty engine gracefully', () => {
    const e = createEngine();
    expect(e.evaluateEvent({ type: 'anything' })).toEqual([]);
    expect(e.getStats().totalTriggers).toBe(0);
    expect(e.getHealth().totalTriggers).toBe(0);
  });

  it('handles multiple fires across triggers', () => {
    const e = createEngine();
    const t1 = e.registerTrigger({ name: 't1', eventType: '*' });
    const t2 = e.registerTrigger({ name: 't2', eventType: '*' });
    e.fireTrigger(t1.triggerId);
    e.fireTrigger(t1.triggerId);
    e.fireTrigger(t2.triggerId);
    expect(e.getStats().totalFires).toBe(3);
  });

  it('fires trigger does not affect other triggers', () => {
    const e = createEngine();
    const t1 = e.registerTrigger({ name: 't1', eventType: '*', maxFires: 1 });
    const t2 = e.registerTrigger({ name: 't2', eventType: '*' });
    e.fireTrigger(t1.triggerId);
    expect(e.getTrigger(t1.triggerId)?.enabled).toBe(false);
    expect(e.getTrigger(t2.triggerId)?.enabled).toBe(true);
  });

  it('evaluate returns multiple matches for one event', () => {
    const e = createEngine();
    e.registerTrigger({ name: 'catch-all', eventType: '*' });
    e.registerTrigger({ name: 'catch-order', eventType: 'order.*' });
    const matches = e.evaluateEvent({ type: 'order.placed' });
    expect(matches.length).toBe(2);
  });
});
