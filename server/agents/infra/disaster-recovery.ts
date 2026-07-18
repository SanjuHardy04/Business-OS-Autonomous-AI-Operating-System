export interface DRSnapshot {
  storeName: string;
  timestamp: string;
  data: unknown;
  sizeBytes: number;
}

export interface DRStore {
  exportData(): unknown;
  importData(data: unknown): { imported: number };
}

export interface DRConfig {
  maxSnapshotsPerStore: number;
}

export interface DRStats {
  totalSnapshots: number;
  registeredStores: number;
  snapshotsPerStore: Record<string, number>;
  totalSizeBytes: number;
}

export interface DRHealth {
  status: 'healthy' | 'degraded';
  registeredStores: number;
  totalSnapshots: number;
  oldestSnapshot: string | null;
  newestSnapshot: string | null;
}

const DEFAULT_CONFIG: DRConfig = {
  maxSnapshotsPerStore: 10,
};

export class DisasterRecovery {
  private stores = new Map<string, DRStore>();
  private snapshots = new Map<string, DRSnapshot[]>();
  private config: DRConfig;

  constructor(config?: Partial<DRConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  registerStore(name: string, store: DRStore): void {
    if (this.stores.has(name)) {
      throw new Error(`Store '${name}' is already registered`);
    }
    this.stores.set(name, store);
  }

  unregisterStore(name: string): boolean {
    if (!this.stores.has(name)) return false;
    this.stores.delete(name);
    this.snapshots.delete(name);
    return true;
  }

  getStore(name: string): DRStore | undefined {
    return this.stores.get(name);
  }

  listStores(): string[] {
    return [...this.stores.keys()];
  }

  snapshot(storeName?: string): DRSnapshot[] {
    if (storeName) {
      const store = this.stores.get(storeName);
      if (!store) throw new Error(`Store '${storeName}' not registered`);
      return [this.takeSnapshot(storeName, store)];
    }
    const results: DRSnapshot[] = [];
    for (const [name, store] of this.stores) {
      results.push(this.takeSnapshot(name, store));
    }
    return results;
  }

  private takeSnapshot(name: string, store: DRStore): DRSnapshot {
    const data = store.exportData();
    const snapshot: DRSnapshot = {
      storeName: name,
      timestamp: new Date().toISOString(),
      data,
      sizeBytes: new TextEncoder().encode(JSON.stringify(data)).length,
    };
    const existing = this.snapshots.get(name) ?? [];
    existing.push(snapshot);
    this.snapshots.set(name, existing);
    this.prune(name, existing);
    return snapshot;
  }

  private prune(name: string, list: DRSnapshot[]): void {
    if (list.length > this.config.maxSnapshotsPerStore) {
      const excess = list.length - this.config.maxSnapshotsPerStore;
      this.snapshots.set(name, list.slice(excess));
    }
  }

  listSnapshots(storeName: string): DRSnapshot[] {
    return this.snapshots.get(storeName) ?? [];
  }

  listAllSnapshots(): DRSnapshot[] {
    const all: DRSnapshot[] = [];
    for (const list of this.snapshots.values()) {
      all.push(...list);
    }
    return all.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  }

  restore(storeName: string, timestamp: string): { restored: number } | undefined {
    const store = this.stores.get(storeName);
    if (!store) return undefined;
    const list = this.snapshots.get(storeName);
    if (!list || list.length === 0) return undefined;
    const snap = list.find((s) => s.timestamp === timestamp);
    if (!snap) return undefined;
    const result = store.importData(snap.data);
    return { restored: result.imported };
  }

  restoreLatest(storeName: string): { restored: number } | undefined {
    const list = this.snapshots.get(storeName);
    if (!list || list.length === 0) return undefined;
    return this.restore(storeName, list[list.length - 1].timestamp);
  }

  exportSnapshot(storeName: string, timestamp: string): DRSnapshot | undefined {
    const list = this.snapshots.get(storeName);
    if (!list) return undefined;
    return list.find((s) => s.timestamp === timestamp);
  }

  importSnapshot(storeName: string, data: unknown, timestamp?: string): DRSnapshot {
    const snap: DRSnapshot = {
      storeName,
      timestamp: timestamp ?? new Date().toISOString(),
      data,
      sizeBytes: new TextEncoder().encode(JSON.stringify(data)).length,
    };
    const existing = this.snapshots.get(storeName) ?? [];
    existing.push(snap);
    this.snapshots.set(storeName, existing);
    this.prune(storeName, existing);
    return snap;
  }

  clearSnapshots(storeName?: string): void {
    if (storeName) {
      this.snapshots.delete(storeName);
    } else {
      this.snapshots.clear();
    }
  }

  getStats(): DRStats {
    const snapshotsPerStore: Record<string, number> = {};
    let totalSizeBytes = 0;
    for (const [name, list] of this.snapshots) {
      snapshotsPerStore[name] = list.length;
      for (const s of list) {
        totalSizeBytes += s.sizeBytes;
      }
    }
    return {
      totalSnapshots: this.listAllSnapshots().length,
      registeredStores: this.stores.size,
      snapshotsPerStore,
      totalSizeBytes,
    };
  }

  health(): DRHealth {
    const all = this.listAllSnapshots();
    return {
      status: this.stores.size > 0 ? 'healthy' : 'degraded',
      registeredStores: this.stores.size,
      totalSnapshots: all.length,
      oldestSnapshot: all.length > 0 ? all[0].timestamp : null,
      newestSnapshot: all.length > 0 ? all[all.length - 1].timestamp : null,
    };
  }
}

export const disasterRecovery = new DisasterRecovery();
