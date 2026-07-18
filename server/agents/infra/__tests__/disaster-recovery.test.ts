import { describe, test, expect, beforeEach } from 'bun:test';
import { DisasterRecovery, disasterRecovery } from '../disaster-recovery';
import type { DRStore } from '../disaster-recovery';

describe('DisasterRecovery', () => {
  let dr: DisasterRecovery;
  let testStore: DRStore;
  let emptyStore: DRStore;

  beforeEach(() => {
    dr = new DisasterRecovery();
    testStore = {
      exportData: () => ({ items: ['a', 'b', 'c'], count: 3 }),
      importData: (data: any) => {
        const imported = Array.isArray(data?.items) ? data.items.length : 0;
        return { imported };
      },
    };
    emptyStore = {
      exportData: () => ({ items: [], count: 0 }),
      importData: () => ({ imported: 0 }),
    };
  });

  test('registerStore adds a store', () => {
    dr.registerStore('test', testStore);
    expect(dr.listStores()).toEqual(['test']);
  });

  test('registerStore throws for duplicate', () => {
    dr.registerStore('test', testStore);
    expect(() => dr.registerStore('test', testStore)).toThrow(
      "Store 'test' is already registered",
    );
  });

  test('unregisterStore removes store and its snapshots', () => {
    dr.registerStore('test', testStore);
    dr.snapshot('test');
    expect(dr.unregisterStore('test')).toBe(true);
    expect(dr.listStores()).toEqual([]);
    expect(dr.listSnapshots('test')).toEqual([]);
  });

  test('unregisterStore returns false for unknown', () => {
    expect(dr.unregisterStore('nonexistent')).toBe(false);
  });

  test('getStore returns registered store', () => {
    dr.registerStore('test', testStore);
    expect(dr.getStore('test')).toBe(testStore);
  });

  test('getStore returns undefined for unknown', () => {
    expect(dr.getStore('nonexistent')).toBeUndefined();
  });

  test('listStores is empty initially', () => {
    expect(dr.listStores()).toEqual([]);
  });

  test('snapshot single store returns one snapshot', () => {
    dr.registerStore('test', testStore);
    const snaps = dr.snapshot('test');
    expect(snaps).toHaveLength(1);
    expect(snaps[0].storeName).toBe('test');
    expect(snaps[0].timestamp).toBeDefined();
    expect(snaps[0].sizeBytes).toBeGreaterThan(0);
    expect(snaps[0].data).toEqual({ items: ['a', 'b', 'c'], count: 3 });
  });

  test('snapshot all stores returns multiple snapshots', () => {
    dr.registerStore('a', testStore);
    dr.registerStore('b', emptyStore);
    const snaps = dr.snapshot();
    expect(snaps).toHaveLength(2);
  });

  test('snapshot throws for unknown store', () => {
    expect(() => dr.snapshot('nonexistent')).toThrow(
      "Store 'nonexistent' not registered",
    );
  });

  test('listSnapshots returns snapshots in order', async () => {
    dr.registerStore('test', testStore);
    dr.snapshot('test');
    await new Promise((r) => setTimeout(r, 5));
    dr.snapshot('test');
    const list = dr.listSnapshots('test');
    expect(list).toHaveLength(2);
    expect(list[0].timestamp < list[1].timestamp).toBe(true);
  });

  test('listSnapshots returns empty for unknown store', () => {
    expect(dr.listSnapshots('nonexistent')).toEqual([]);
  });

  test('listSnapshots returns empty for store with no snapshots', () => {
    dr.registerStore('test', testStore);
    expect(dr.listSnapshots('test')).toEqual([]);
  });

  test('listAllSnapshots returns all across stores sorted', () => {
    dr.registerStore('a', testStore);
    dr.registerStore('b', emptyStore);
    dr.snapshot('a');
    dr.snapshot('b');
    const all = dr.listAllSnapshots();
    expect(all).toHaveLength(2);
  });

  test('restore returns count from importData', () => {
    dr.registerStore('test', testStore);
    const snap = dr.snapshot('test')[0];
    const result = dr.restore('test', snap.timestamp);
    expect(result).toEqual({ restored: 3 });
  });

  test('restore returns undefined for unknown store', () => {
    expect(dr.restore('nonexistent', 'any')).toBeUndefined();
  });

  test('restore returns undefined for store with no snapshots', () => {
    dr.registerStore('test', testStore);
    expect(dr.restore('test', 'any')).toBeUndefined();
  });

  test('restore returns undefined for nonexistent timestamp', () => {
    dr.registerStore('test', testStore);
    dr.snapshot('test');
    expect(dr.restore('test', '1970-01-01T00:00:00.000Z')).toBeUndefined();
  });

  test('restoreLatest restores the most recent snapshot', () => {
    dr.registerStore('test', testStore);
    dr.snapshot('test');
    const result = dr.restoreLatest('test');
    expect(result).toEqual({ restored: 3 });
  });

  test('restoreLatest returns undefined for store with no snapshots', () => {
    dr.registerStore('test', testStore);
    expect(dr.restoreLatest('test')).toBeUndefined();
  });

  test('exportSnapshot returns the snapshot data', () => {
    dr.registerStore('test', testStore);
    const snap = dr.snapshot('test')[0];
    const exported = dr.exportSnapshot('test', snap.timestamp);
    expect(exported).toBeDefined();
    expect(exported!.storeName).toBe('test');
    expect(exported!.data).toEqual({ items: ['a', 'b', 'c'], count: 3 });
  });

  test('exportSnapshot returns undefined for unknown store', () => {
    expect(dr.exportSnapshot('nonexistent', 'any')).toBeUndefined();
  });

  test('exportSnapshot returns undefined for nonexistent timestamp', () => {
    dr.registerStore('test', testStore);
    dr.snapshot('test');
    expect(dr.exportSnapshot('test', '1970-01-01T00:00:00.000Z')).toBeUndefined();
  });

  test('importSnapshot adds external data', () => {
    const snap = dr.importSnapshot('external', { items: ['x'], count: 1 });
    expect(snap.storeName).toBe('external');
    expect(snap.data).toEqual({ items: ['x'], count: 1 });
    expect(dr.listSnapshots('external')).toHaveLength(1);
  });

  test('importSnapshot accepts custom timestamp', () => {
    const ts = '2026-07-18T10:00:00.000Z';
    const snap = dr.importSnapshot('test', {}, ts);
    expect(snap.timestamp).toBe(ts);
  });

  test('clearSnapshots removes all for a store', () => {
    dr.registerStore('test', testStore);
    dr.snapshot('test');
    dr.clearSnapshots('test');
    expect(dr.listSnapshots('test')).toEqual([]);
  });

  test('clearSnapshots removes all for all stores', () => {
    dr.registerStore('a', testStore);
    dr.registerStore('b', emptyStore);
    dr.snapshot();
    dr.clearSnapshots();
    expect(dr.listAllSnapshots()).toHaveLength(0);
  });

  test('prunes excess snapshots beyond maxSnapshotsPerStore', () => {
    const dr2 = new DisasterRecovery({ maxSnapshotsPerStore: 2 });
    dr2.registerStore('test', testStore);
    dr2.snapshot('test');
    dr2.snapshot('test');
    dr2.snapshot('test');
    dr2.snapshot('test');
    expect(dr2.listSnapshots('test')).toHaveLength(2);
  });

  test('prune keeps the most recent snapshots', () => {
    const dr2 = new DisasterRecovery({ maxSnapshotsPerStore: 2 });
    dr2.registerStore('test', testStore);
    dr2.snapshot('test');
    dr2.snapshot('test');
    const older = dr2.listSnapshots('test')[0];
    dr2.snapshot('test');
    const list = dr2.listSnapshots('test');
    expect(list).toHaveLength(2);
    expect(list[0].timestamp).toBe(older.timestamp);
  });

  test('getStats returns correct counts with no stores', () => {
    const stats = dr.getStats();
    expect(stats.totalSnapshots).toBe(0);
    expect(stats.registeredStores).toBe(0);
    expect(stats.totalSizeBytes).toBe(0);
  });

  test('getStats reflects snapshot activity', () => {
    dr.registerStore('a', testStore);
    dr.registerStore('b', emptyStore);
    dr.snapshot('a');
    dr.snapshot('b');
    dr.snapshot('b');
    const stats = dr.getStats();
    expect(stats.registeredStores).toBe(2);
    expect(stats.snapshotsPerStore['a']).toBe(1);
    expect(stats.snapshotsPerStore['b']).toBe(2);
    expect(stats.totalSizeBytes).toBeGreaterThan(0);
  });

  test('health degraded with no stores', () => {
    const h = dr.health();
    expect(h.status).toBe('degraded');
    expect(h.registeredStores).toBe(0);
  });

  test('health healthy with stores', () => {
    dr.registerStore('test', testStore);
    const h = dr.health();
    expect(h.status).toBe('healthy');
    expect(h.registeredStores).toBe(1);
  });

  test('health tracks oldest and newest snapshots', () => {
    dr.registerStore('test', testStore);
    dr.snapshot('test');
    const h = dr.health();
    expect(h.oldestSnapshot).toBeDefined();
    expect(h.newestSnapshot).toBeDefined();
    expect(h.oldestSnapshot).toBe(h.newestSnapshot);
  });

  test('singleton is defined', () => {
    expect(disasterRecovery).toBeDefined();
    expect(disasterRecovery).toBeInstanceOf(DisasterRecovery);
  });
});
