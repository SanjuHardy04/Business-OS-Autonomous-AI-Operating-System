import { existsSync, readFileSync, renameSync, writeFileSync, copyFileSync, mkdirSync, statSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';

const CONFIG_DIR = join(homedir(), '.business-os', 'config');

if (!existsSync(CONFIG_DIR)) {
  mkdirSync(CONFIG_DIR, { recursive: true });
}

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  console.error(`[${ts}] [PRIORITY] [${level}] ${msg}${extraStr}`);
}

class Mutex {
  private queue: (() => void)[] = [];
  private locked = false;

  async acquire(): Promise<void> {
    if (!this.locked) {
      this.locked = true;
      return;
    }
    return new Promise<void>((resolve) => {
      this.queue.push(() => {
        this.locked = true;
        resolve();
      });
    });
  }

  release(): void {
    if (this.queue.length > 0) {
      const next = this.queue.shift()!;
      next();
    } else {
      this.locked = false;
    }
  }
}

const mutexes = new Map<string, Mutex>();

function getMutex(key: string): Mutex {
  let m = mutexes.get(key);
  if (!m) {
    m = new Mutex();
    mutexes.set(key, m);
  }
  return m;
}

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

export function createFileStore<T>(opts: {
  fileName: string;
  maxRecords?: number;
  label: string;
}): FileStore<T> {
  const filePath = join(CONFIG_DIR, opts.fileName);
  const tmpPath = filePath + '.tmp';
  const bakPath = filePath + '.bak';
  const mutex = getMutex(opts.fileName);

  function loadBackup(): T[] | null {
    try {
      if (existsSync(bakPath)) {
        const raw = readFileSync(bakPath, 'utf-8');
        return JSON.parse(raw) as T[];
      }
    } catch {
      log('WARN', `Backup load failed for ${opts.fileName}`);
    }
    return null;
  }

  function load(): T[] {
    try {
      if (existsSync(filePath)) {
        const raw = readFileSync(filePath, 'utf-8');
        return JSON.parse(raw) as T[];
      }
    } catch (err) {
      log('ERROR', `Corrupt data file ${opts.fileName}, attempting recovery`, { error: String(err) });
      const backup = loadBackup();
      if (backup) {
        log('INFO', `Recovered from backup for ${opts.fileName}`, { count: backup.length });
        return backup;
      }
      try {
        if (existsSync(filePath)) {
          const corruptName = filePath + '.corrupt.' + Date.now();
          copyFileSync(filePath, corruptName);
          log('WARN', `Saved corrupt file as ${corruptName} for forensic analysis`);
        }
      } catch {}
      log('WARN', `Starting fresh for ${opts.fileName}`);
    }
    return [];
  }

  function persist(source: T[]): boolean {
    try {
      let toWrite = source;
      if (opts.maxRecords && toWrite.length > opts.maxRecords) {
        const trimmed = toWrite.length - opts.maxRecords;
        toWrite = toWrite.slice(0, opts.maxRecords);
        log('INFO', `Trimmed ${trimmed} records from ${opts.fileName} (max ${opts.maxRecords})`);
      }
      const str = JSON.stringify(toWrite, null, 2);
      writeFileSync(tmpPath, str, 'utf-8');
      if (existsSync(filePath)) {
        try { copyFileSync(filePath, bakPath); } catch {}
      }
      renameSync(tmpPath, filePath);
      return true;
    } catch (err) {
      log('ERROR', `Persist failed for ${opts.fileName}`, { error: String(err) });
      return false;
    }
  }

  let data: T[] = load();

  return {
    read(): T[] {
      return data;
    },

    async write(val: T[]): Promise<boolean> {
      await mutex.acquire();
      try {
        data = val;
        return persist(data);
      } finally {
        mutex.release();
      }
    },

    async update(mutator: (current: T[]) => T[]): Promise<boolean> {
      await mutex.acquire();
      try {
        data = mutator(data);
        return persist(data);
      } finally {
        mutex.release();
      }
    },

    health() {
      const fileExists = existsSync(filePath);
      const backupExists = existsSync(bakPath);
      let size = 0;
      if (fileExists) {
        try { size = statSync(filePath).size; } catch {}
      }
      let dataOk = false;
      try {
        if (fileExists) {
          JSON.parse(readFileSync(filePath, 'utf-8'));
          dataOk = true;
        }
      } catch {}
      return {
        ok: fileExists && dataOk && Array.isArray(data),
        recordCount: data.length,
        fileSize: size,
        fileOk: fileExists && dataOk,
        backupOk: backupExists,
      };
    },

    reset(): void {
      data = [];
      persist(data);
    },
  };
}
