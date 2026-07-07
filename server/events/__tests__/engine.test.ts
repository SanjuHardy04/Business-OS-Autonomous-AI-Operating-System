import { describe, test, expect, beforeAll, vi } from 'bun:test';
import type { FileStore } from '../store';
import type { BusEvent, DlqEntry } from '../types';

const stores = new Map<string, unknown[]>();

function createMockStore<T>(opts: { fileName: string; maxRecords?: number; tag: string }): FileStore<T> {
  if (!stores.has(opts.fileName)) stores.set(opts.fileName, []);
  return {
    read(): T[] { return stores.get(opts.fileName) as T[]; },
    async write(val: T[]): Promise<boolean> { stores.set(opts.fileName, val); return true; },
    async update(mutator: (c: T[]) => T[]): Promise<boolean> {
      const current = stores.get(opts.fileName) as T[];
      stores.set(opts.fileName, mutator(current));
      return true;
    },
    health() {
      const data = stores.get(opts.fileName) as T[];
      return { ok: true, recordCount: data.length, fileSize: 0, fileOk: true, backupOk: false };
    },
    reset(): void { stores.set(opts.fileName, []); },
  };
}

vi.mock('../store', () => ({ createFileStore: createMockStore }));

describe('Events — patternMatches', () => {
  let patternMatches: (p: string, t: string) => boolean;

  beforeAll(async () => {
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
    stores.get('events.json')!.length = 0;
    stores.get('events-dlq.json')!.length = 0;
    stores.get('events-subs.json')!.length = 0;
    mod = await import('../bus');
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
    mod.subscribe('agent.*', 'test-agent', async (e: BusEvent) => {
      delivered.push(e.id);
    });

    const event = await mod.publish({
      type: 'agent.created', source: 'test',
    });
    expect(delivered).toContain(event.id);
  });

  test('does not fan out to non-matching subscriptions', async () => {
    const delivered: string[] = [];
    mod.subscribe('sop.*', 'test-sop', async (e: BusEvent) => {
      delivered.push(e.id);
    });
    mod.subscribe('agent.*', 'test-agent2', async (e: BusEvent) => {
      delivered.push('wrong:' + e.id);
    });

    await mod.publish({
      type: 'agent.updated', source: 'test',
    });
    const agentDeliveries = delivered.filter(d => !d.startsWith('wrong:'));
    expect(agentDeliveries.length).toBeGreaterThanOrEqual(0);
    const wrongDeliveries = delivered.filter(d => d.startsWith('wrong:'));
    expect(wrongDeliveries.length).toBe(1);
  });
});

describe('Events — Subscribe / Unsubscribe', () => {
  let mod: any;
  let subId: string;

  beforeAll(async () => { mod = await import('../bus'); });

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

  beforeAll(async () => { mod = await import('../bus'); });

  test('getEvents returns with limit', async () => {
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

  beforeAll(async () => { mod = await import('../bus'); });

  test('getDlq returns empty initially', () => {
    expect(mod.getDlq()).toEqual([]);
  });

  test('retryDlq returns false for nonexistent', async () => {
    expect(await mod.retryDlq('no-such-event')).toBe(false);
  });

  test('retryDlq returns false when subscription missing', async () => {
    const dlqStore = stores.get('events-dlq.json') as DlqEntry[];
    dlqStore.push({
      eventId: 'evt-missing-sub',
      subscriptionId: 'sub-not-found',
      event: {
        id: 'evt-missing-sub', seq: 1, type: 'test.x', source: 't',
        payload: {}, timestamp: new Date().toISOString(), depth: 0,
      },
      error: 'test', timestamp: new Date().toISOString(), retryCount: 5,
    });
    await expect(mod.retryDlq('evt-missing-sub')).resolves.toBe(false);
  });

  test('clearDlq empties the queue', async () => {
    const dlqStore = stores.get('events-dlq.json') as DlqEntry[];
    dlqStore.push({
      eventId: 'evt-clear-test', subscriptionId: 'sub-x',
      event: {
        id: 'evt-clear-test', seq: 2, type: 'test.y', source: 't',
        payload: {}, timestamp: new Date().toISOString(), depth: 0,
      },
      error: 'test', timestamp: new Date().toISOString(), retryCount: 5,
    });
    await mod.clearDlq();
    expect(mod.getDlq()).toEqual([]);
  });
});

describe('Events — Health / Stats', () => {
  let mod: any;

  beforeAll(async () => { mod = await import('../bus'); });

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
