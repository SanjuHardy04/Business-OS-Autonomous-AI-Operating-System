import { existsSync, readFileSync, writeFileSync, copyFileSync, renameSync, mkdirSync, openSync, fsyncSync, closeSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';

export interface BaseFileStoreConfig {
  domain: string;
  fileName: string;
  subDir?: string;
  dataDir?: string;
  createIfMissing?: boolean;
}

class MultiFileMutex {
  private readonly locks = new Map<string, { queue: (() => void)[]; locked: boolean }>();

  async acquire(key: string): Promise<void> {
    let lock = this.locks.get(key);
    if (!lock) {
      lock = { queue: [], locked: false };
      this.locks.set(key, lock);
    }
    if (!lock.locked) {
      lock.locked = true;
      return;
    }
    return new Promise<void>(resolve => {
      lock!.queue.push(() => {
        lock!.locked = true;
        resolve();
      });
    });
  }

  release(key: string): void {
    const lock = this.locks.get(key);
    if (!lock) return;
    if (lock.queue.length > 0) {
      const next = lock.queue.shift()!;
      next();
    } else {
      lock.locked = false;
    }
  }
}

const globalMutex = new MultiFileMutex();

export abstract class BaseFileStore<T> {
  protected readonly domain: string;
  protected readonly filePath: string;
  protected readonly tmpPath: string;
  protected readonly backupPath: string;
  protected readonly dataDir: string;
  protected readonly createIfMissing: boolean;

  protected cache: T | null = null;
  protected writeCount = 0;

  constructor(config: BaseFileStoreConfig) {
    this.domain = config.domain;
    this.dataDir = config.dataDir ?? join(homedir(), '.business-os', config.subDir ?? 'config');
    this.filePath = join(this.dataDir, config.fileName);
    this.tmpPath = this.filePath + '.tmp';
    this.backupPath = this.filePath + '.bak';
    this.createIfMissing = config.createIfMissing ?? true;
  }

  protected log(level: string, msg: string, extra?: unknown): void {
    const ts = new Date().toISOString();
    const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
    console.error(`[${ts}] [${this.domain}] [${level}] ${msg}${extraStr}`);
  }

  protected ensureDir(): void {
    if (!existsSync(this.dataDir)) {
      mkdirSync(this.dataDir, { recursive: true });
    }
  }

  protected parseStored(data: string): T {
    return JSON.parse(data) as T;
  }

  protected stringifyStored(value: T): string {
    return JSON.stringify(value, null, 2);
  }

  protected loadFromDisk(): T | null {
    if (!existsSync(this.filePath)) return null;
    try {
      const raw = readFileSync(this.filePath, 'utf-8').trim();
      if (!raw) return null;
      return this.parseStored(raw);
    } catch (err) {
      this.log('ERROR', `Failed to parse ${this.filePath}`, {
        error: err instanceof Error ? err.message : 'Unknown',
      });
      if (existsSync(this.backupPath)) {
        try {
          const raw = readFileSync(this.backupPath, 'utf-8').trim();
          if (!raw) return null;
          this.log('WARN', `Recovered from backup ${this.backupPath}`);
          return this.parseStored(raw);
        } catch {
          this.log('ERROR', `Backup corrupt for ${this.backupPath}`);
        }
      }
      return null;
    }
  }

  doAtomicWrite(data: T): boolean {
    try {
      this.ensureDir();
      const str = this.stringifyStored(data);
      if (existsSync(this.filePath)) {
        copyFileSync(this.filePath, this.backupPath);
      }
      writeFileSync(this.tmpPath, str, 'utf-8');
      const fd = openSync(this.tmpPath, 'r');
      try {
        fsyncSync(fd);
      } finally {
        closeSync(fd);
      }
      renameSync(this.tmpPath, this.filePath);
      const fd2 = openSync(this.filePath, 'r');
      try {
        fsyncSync(fd2);
      } finally {
        closeSync(fd2);
      }
      this.writeCount++;
      return true;
    } catch (err) {
      this.log('ERROR', `Write failed ${this.filePath}`, {
        error: err instanceof Error ? err.message : 'Unknown',
      });
      if (existsSync(this.backupPath) && !existsSync(this.filePath)) {
        try {
          copyFileSync(this.backupPath, this.filePath);
          this.log('WARN', `Restored ${this.filePath} from backup after write failure`);
        } catch {
          this.log('ERROR', `Failed to restore from backup after write failure`);
        }
      }
      return false;
    }
  }

  async acquireMutex(): Promise<void> {
    return globalMutex.acquire(this.filePath);
  }

  releaseMutex(): void {
    globalMutex.release(this.filePath);
  }

  async doWriteWithMutex(data: T): Promise<boolean> {
    await this.acquireMutex();
    try {
      return this.doAtomicWrite(data);
    } finally {
      this.releaseMutex();
    }
  }

  protected getRaw(): T | null {
    if (this.cache !== null) return this.cache;
    const loaded = this.loadFromDisk();
    if (loaded !== null) {
      this.cache = loaded;
      return loaded;
    }
    if (this.createIfMissing) {
      const defaultValue = this.createDefault();
      if (defaultValue !== null) {
        this.doAtomicWrite(defaultValue);
        this.cache = defaultValue;
        return defaultValue;
      }
    }
    return null;
  }

  protected abstract createDefault(): T | null;

  invalidateCache(): void {
    this.cache = null;
  }

  health(): Record<string, unknown> {
    return {
      ok: true,
      filePath: this.filePath,
      exists: existsSync(this.filePath),
      backupExists: existsSync(this.backupPath),
      writeCount: this.writeCount,
    };
  }

  reset(archive = true): boolean {
    this.cache = null;
    if (archive && existsSync(this.filePath)) {
      try {
        const archivePath = this.filePath + '.reset.' + Date.now();
        renameSync(this.filePath, archivePath);
        if (existsSync(this.backupPath)) {
          renameSync(this.backupPath, this.backupPath + '.reset.' + Date.now());
        }
        return true;
      } catch (err) {
        this.log('ERROR', 'Reset failed', {
          error: err instanceof Error ? err.message : 'Unknown',
        });
        return false;
      }
    }
    try {
      if (existsSync(this.filePath)) renameSync(this.filePath, this.filePath + '.reset.' + Date.now());
      return true;
    } catch {
      return false;
    }
  }
}
