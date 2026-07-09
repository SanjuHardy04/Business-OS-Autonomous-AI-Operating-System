import { BaseFileStore } from '../lib/BaseFileStore';

export function safeParseDate(str: string | undefined | null): Date | null {
  if (!str) return null;
  try {
    const d = new Date(str);
    if (isNaN(d.getTime())) return null;
    return d;
  } catch {
    return null;
  }
}

export function safeParseDateMs(str: string | undefined | null): number {
  const d = safeParseDate(str);
  return d ? d.getTime() : 0;
}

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
  label: string;
}): FileStore<T> {
  const store = new InnerFileStore<T>(opts.fileName, opts.label);
  let data: T[] = store.getAll();

  return {
    read(): T[] {
      return data;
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
