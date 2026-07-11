import { BaseFileStore } from '../lib/BaseFileStore';

export interface FileStore<T> {
  read(): T[];
  write(val: T[]): Promise<boolean>;
  update(mutator: (current: T[]) => T[]): Promise<boolean>;
  health(): { ok: boolean; recordCount: number; fileSize: number; fileOk: boolean; backupOk: boolean };
  reset(): void;
}

class InnerFileStore<T> extends BaseFileStore<T[]> {
  constructor(fileName: string, domain: string) {
    super({ domain, fileName });
  }
  protected createDefault(): T[] { return []; }
  getAll(): T[] { return this.getRaw() ?? []; }
}

export function createFileStore<T>(opts: {
  fileName: string;
  maxRecords?: number;
  tag: string;
}): FileStore<T> {
  const store = new InnerFileStore<T>(opts.fileName, opts.tag);
  let data: T[] = store.getAll();

  function persist(source: T[]): boolean {
    let toWrite = source;
    if (opts.maxRecords && toWrite.length > opts.maxRecords) {
      toWrite = toWrite.slice(0, opts.maxRecords);
    }
    return store.doAtomicWrite(toWrite);
  }

  return {
    read(): T[] {
      return [...data];
    },

    async write(val: T[]): Promise<boolean> {
      data = val;
      return store.doWriteWithMutex(val);
    },

    async update(mutator: (current: T[]) => T[]): Promise<boolean> {
      data = mutator(data);
      return store.doWriteWithMutex(data);
    },

    health() {
      const h = store.health();
      return {
        ok: h.ok as boolean ?? true,
        recordCount: h.recordCount as number ?? 0,
        fileSize: h.fileSize as number ?? 0,
        fileOk: h.fileOk as boolean ?? true,
        backupOk: h.backupOk as boolean ?? true,
      };
    },

    reset(): void {
      data = [];
      store.doAtomicWrite([]);
    },
  };
}
