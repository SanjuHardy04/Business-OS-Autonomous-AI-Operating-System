import { describe, test, expect, beforeAll } from 'bun:test';
import { setDataDirOverride } from '../../config';
import { mkdirSync, rmSync } from 'fs';
import { join } from 'path';

const TEST_DIR = join(import.meta.dir, '..', '..', '..', 'tmp-events-test');

describe('Events — patternMatches', () => {
  let patternMatches: (p: string, t: string) => boolean;

  beforeAll(async () => {
    rmSync(TEST_DIR, { recursive: true, force: true });
    mkdirSync(TEST_DIR, { recursive: true });
    setDataDirOverride(TEST_DIR);
    const mod: any = await import('../bus');
    patternMatches = mod.patternMatches;
  });

  test('** matches everything', () => {
    expect(patternMatches('**', 'anything.here')).toBe(true);
  });

  test('exact match', () => {
    expect(patternMatches('agent.created', 'agent.created')).toBe(true);
  });

  test('* matches single segment', () => {
    expect(patternMatches('agent.*', 'agent.created')).toBe(true);
  });

  test('* does not match across segments', () => {
    expect(patternMatches('agent.*', 'agent.created.sub')).toBe(false);
  });

  test('multi-segment ** matches partial path', () => {
    expect(patternMatches('agent.**', 'agent.created.sub.deep')).toBe(true);
  });

  test('mismatch returns false', () => {
    expect(patternMatches('agent.created', 'agent.deleted')).toBe(false);
  });

  test('pattern longer than type returns false', () => {
    expect(patternMatches('a.b.c', 'a.b')).toBe(false);
  });

  test('type longer than pattern without ** returns false', () => {
    expect(patternMatches('a.b', 'a.b.c')).toBe(false);
  });
});

describe('Events — Publish', () => {
  let mod: any;

  beforeAll(async () => {
    mod = await import('../bus');
    mod.resetStores();
  });

  test('publishes and returns event with id, seq, timestamp', async () => {
    const event = await mod.publish({
      type: 'agent.created',
      source: 'test',
      payload: { agentId: 'a1' },
    });
    expect(event.id).toMatch(/^evt-/);
    expect(typeof event.seq).toBe('number');
    expect(typeof event.timestamp).toBe('string');
    expect(event.type).toBe('agent.created');
    expect(event.source).toBe('test');
    expect(event.payload).toEqual({ agentId: 'a1' });
  });

  test('throws on depth > MAX_DEPTH', async () => {
    await expect(mod.publish({
      type: 'deep.event', source: 'test', depth: 99,
    })).rejects.toThrow('Max event depth exceeded');
  });

  test('throws on duplicate idempotency key', async () => {
    await mod.publish({
      type: 'test.dup', source: 'test', idempotencyKey: 'dup-key',
    });
    await expect(mod.publish({
      type: 'test.dup', source: 'test', idempotencyKey: 'dup-key',
    })).rejects.toThrow('already processed');
  });

  test('fans out to matching subscriptions', async () => {
    const delivered: string[] = [];
    mod.subscribe('agent.*', 'test-agent', async (e: any) => {
      delivered.push(e.id);
    });

    const event = await mod.publish({
      type: 'agent.created', source: 'test',
    });
    expect(delivered).toContain(event.id);
  });

  test('does not fan out to non-matching subscriptions', async () => {
    const delivered: string[] = [];
    mod.subscribe('sop.*', 'test-sop', async (e: any) => {
      delivered.push(e.id);
    });
    mod.subscribe('agent.*', 'test-agent2', async (e: any) => {
      delivered.push('wrong:' + e.id);
    });

    await mod.publish({
      type: 'agent.updated', source: 'test',
    });
    const wrongDeliveries = delivered.filter(d => d.startsWith('wrong:'));
    expect(wrongDeliveries.length).toBe(1);
  });
});

describe('Events — Subscribe / Unsubscribe', () => {
  let mod: any;
  let subId: string;

  beforeAll(async () => {
    mod = await import('../bus');
  });

  test('subscribe returns id', () => {
    subId = mod.subscribe('test.*', 'unit-test', async () => {});
    expect(subId).toMatch(/^sub-/);
  });

  test('unsubscribe returns true for existing', () => {
    expect(mod.unsubscribe(subId)).toBe(true);
  });

  test('unsubscribe returns false for missing', () => {
    expect(mod.unsubscribe('no-such-id')).toBe(false);
  });

  test('getSubscriptions returns registered subs', () => {
    const id = mod.subscribe('a.b', 'label-x', async () => {});
    const subs = mod.getSubscriptions();
    expect(subs.some((s: any) => s.id === id)).toBe(true);
    mod.unsubscribe(id);
  });
});

describe('Events — getEvents / getEvent', () => {
  let mod: any;

  beforeAll(async () => {
    mod = await import('../bus');
  });

  test('getEvents returns with limit', () => {
    const events = mod.getEvents(undefined, undefined, 10);
    expect(Array.isArray(events)).toBe(true);
    expect(events.length).toBeLessThanOrEqual(10);
  });

  test('getEvent returns undefined for missing', () => {
    expect(mod.getEvent('no-such-id')).toBeUndefined();
  });
});

describe('Events — DLQ', () => {
  let mod: any;

  beforeAll(async () => {
    mod = await import('../bus');
  });

  test('getDlq returns empty initially', () => {
    expect(mod.getDlq()).toEqual([]);
  });

  test('retryDlq returns false for nonexistent', async () => {
    expect(await mod.retryDlq('no-such-event')).toBe(false);
  });

  test('retryDlq handles missing subscription gracefully', async () => {
    await expect(mod.retryDlq('evt-missing-sub')).resolves.toBe(false);
  });

  test('clearDlq empty on new env', async () => {
    await mod.clearDlq();
    expect(mod.getDlq()).toEqual([]);
  });
});

describe('Events — Health / Stats', () => {
  let mod: any;

  beforeAll(async () => {
    mod = await import('../bus');
  });

  test('getHealth returns health object', () => {
    const h = mod.getHealth();
    expect(h.status).toBe('healthy');
    expect(typeof h.events).toBe('object');
    expect(typeof h.dlq).toBe('object');
    expect(typeof h.subs).toBe('object');
    expect(typeof h.rateLimiter).toBe('object');
    expect(typeof h.nextSeq).toBe('number');
  });

  test('getStats returns stats object', () => {
    const s = mod.getStats();
    expect(typeof s.totalEvents).toBe('number');
    expect(typeof s.totalSubs).toBe('number');
    expect(typeof s.dlqCount).toBe('number');
  });
});
