import { logger } from '../../observability/logger';
import * as fs from 'fs';
import * as path from 'path';
import { withFileLock } from '../../lib/FileLock';
import {
  PromptFile,
  PromptMetadata,
  PromptAssemblyConfig,
  AssembledPrompt,
  PromptTestResult,
  PROMPT_DIR,
  STORE_FILE,
  ASSEMBLY_CONFIG_FILE,
  VERSION_HISTORY_FILE,
  TEST_RESULTS_FILE,
  CACHE_FILE,
  BACKUP_DIR,
  MAX_JSONL_ENTRIES,
  MAX_BACKUPS,
  DEFAULT_ASSEMBLY_CONFIG,
} from './types';

type StoreData = PromptMetadata[] | PromptAssemblyConfig;
type MutexTask = () => void;

export class PromptStore {
  private dataDir: string;
  private mutexQueue: MutexTask[] = [];
  private mutexBusy = false;

  constructor(dataDir: string = path.join(PROMPT_DIR, 'store')) {
    this.dataDir = dataDir;
    this.ensureDir();
    this.ensureDir(path.join(dataDir, BACKUP_DIR));
  }

  private ensureDir(dir?: string): void {
    const target = dir || this.dataDir;
    if (!fs.existsSync(target)) {
      fs.mkdirSync(target, { recursive: true });
    }
  }

  private storePath(filename: string): string {
    return path.join(this.dataDir, filename);
  }

  private backupPath(filename: string): string {
    const ts = Date.now();
    const base = path.basename(filename, path.extname(filename));
    const ext = path.extname(filename);
    return path.join(this.dataDir, BACKUP_DIR, `${base}.${ts}${ext}`);
  }

  private rotateBackups(prefix: string): void {
    try {
      const backupDir = path.join(this.dataDir, BACKUP_DIR);
      const files = fs.readdirSync(backupDir)
        .filter(f => f.startsWith(prefix))
        .sort();
      while (files.length > MAX_BACKUPS) {
        const oldest = files.shift()!;
        fs.unlinkSync(path.join(backupDir, oldest));
      }
    } catch {
      // best effort
    }
  }

  private acquireLock(): Promise<void> {
    return new Promise(resolve => {
      this.mutexQueue.push(() => {
        this.mutexBusy = true;
        resolve();
      });
      if (!this.mutexBusy) {
        const next = this.mutexQueue.shift();
        if (next) {
          this.mutexBusy = true;
          next();
        }
      }
    });
  }

  private releaseLock(): void {
    this.mutexBusy = false;
    const next = this.mutexQueue.shift();
    if (next) {
      this.mutexBusy = true;
      next();
    }
  }

  private async withLock<T>(fn: () => T): Promise<T> {
    await this.acquireLock();
    try {
      return fn();
    } finally {
      this.releaseLock();
    }
  }

  private fsyncDir(): void {
    try {
      const fd = fs.openSync(this.dataDir, 'r');
      fs.fsyncSync(fd);
      fs.closeSync(fd);
    } catch {
      // best effort on directories
    }
  }

  private readJson<T>(filename: string, fallback: T): T {
    try {
      const filePath = this.storePath(filename);
      if (!fs.existsSync(filePath)) return structuredClone(fallback);
      const raw = fs.readFileSync(filePath, 'utf-8');
      return JSON.parse(raw) as T;
    } catch {
      return structuredClone(fallback);
    }
  }

  private writeJson<T>(filename: string, data: T): boolean {
    try {
      const filePath = this.storePath(filename);
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const tmp = filePath + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      fs.renameSync(tmp, filePath);
      this.fsyncDir();
      this.createBackup(filename);
      return true;
    } catch {
      return false;
    }
  }

  private createBackup(filename: string): void {
    try {
      const src = this.storePath(filename);
      if (!fs.existsSync(src)) return;
      const dst = this.backupPath(filename);
      fs.cpSync(src, dst, { recursive: true });
      const prefix = path.basename(filename, path.extname(filename)) + '.';
      this.rotateBackups(prefix);
    } catch {
      // best effort backup
    }
  }

  private appendJsonl(filename: string, entry: Record<string, unknown>): boolean {
    try {
      const filePath = this.storePath(filename);
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      withFileLock(filePath, () => {
        fs.appendFileSync(filePath, JSON.stringify(entry) + '\n', 'utf-8');
      }).catch(e => logger.warn('prompt-assembly', 'Lock-based append failed', { error: (e as Error)?.message }));
      this.pruneJsonl(filename);
      return true;
    } catch {
      return false;
    }
  }

  private pruneJsonl(filename: string): void {
    try {
      const filePath = this.storePath(filename);
      if (!fs.existsSync(filePath)) return;
      const stat = fs.statSync(filePath);
      if (stat.size < 512_000) return;
      const raw = fs.readFileSync(filePath, 'utf-8');
      const lines = raw.split('\n').filter(Boolean);
      if (lines.length <= MAX_JSONL_ENTRIES) return;
      const pruned = lines.slice(lines.length - MAX_JSONL_ENTRIES);
      this.createBackup(filename);
      const tmp = filePath + '.prune.tmp';
      fs.writeFileSync(tmp, pruned.join('\n') + '\n', 'utf-8');
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      fs.renameSync(tmp, filePath);
    } catch {
      // best effort prune
    }
  }

  private readJsonl<T>(filename: string): T[] {
    try {
      const filePath = this.storePath(filename);
      if (!fs.existsSync(filePath)) return [];
      const raw = fs.readFileSync(filePath, 'utf-8');
      return raw.split('\n').filter(Boolean).map(line => JSON.parse(line) as T);
    } catch {
      return [];
    }
  }

  getConfig(): PromptAssemblyConfig {
    return this.readJson<PromptAssemblyConfig>(ASSEMBLY_CONFIG_FILE, DEFAULT_ASSEMBLY_CONFIG);
  }

  saveConfig(config: PromptAssemblyConfig): boolean {
    return this.writeJson(ASSEMBLY_CONFIG_FILE, config);
  }

  getPromptMetadata(): PromptMetadata[] {
    return this.readJson<PromptMetadata[]>(STORE_FILE, []);
  }

  savePromptMetadata(metadata: PromptMetadata[]): boolean {
    return this.writeJson(STORE_FILE, metadata);
  }

  async addPromptMetadata(meta: PromptMetadata): Promise<boolean> {
    return this.withLock(() => {
      const existing = this.getPromptMetadata();
      const idx = existing.findIndex(m => m.id === meta.id);
      if (idx >= 0) {
        existing[idx] = meta;
      } else {
        existing.push(meta);
      }
      return this.writeJson(STORE_FILE, existing);
    });
  }

  getCachedAssemblies(): AssembledPrompt[] {
    return this.readJsonl<AssembledPrompt>(CACHE_FILE).slice(-500);
  }

  cacheAssembly(assembled: AssembledPrompt): boolean {
    return this.appendJsonl(CACHE_FILE, assembled as unknown as Record<string, unknown>);
  }

  clearCache(): boolean {
    try {
      const filePath = this.storePath(CACHE_FILE);
      if (fs.existsSync(filePath)) {
        this.createBackup(CACHE_FILE);
        fs.unlinkSync(filePath);
      }
      return true;
    } catch {
      return false;
    }
  }

  logVersionChange(entry: { from: string; to: string; agentId: string; reason: string; timestamp: string }): boolean {
    return this.appendJsonl(VERSION_HISTORY_FILE, entry);
  }

  getVersionHistory(): Array<{ from: string; to: string; agentId: string; reason: string; timestamp: string }> {
    return this.readJsonl(VERSION_HISTORY_FILE);
  }

  saveTestResult(result: PromptTestResult): boolean {
    return this.appendJsonl(TEST_RESULTS_FILE, result as unknown as Record<string, unknown>);
  }

  getTestResults(): PromptTestResult[] {
    return this.readJsonl<PromptTestResult>(TEST_RESULTS_FILE);
  }

  getLatestTestResult(promptId: string): PromptTestResult | null {
    const results = this.getTestResults().filter(r => r.promptId === promptId);
    return results.length > 0 ? results[results.length - 1] : null;
  }

  health(): { promptFileCount: number; cachedAssemblies: number; versionHistoryCount: number; testResultCount: number } {
    return {
      promptFileCount: this.getPromptMetadata().length,
      cachedAssemblies: this.getCachedAssemblies().length,
      versionHistoryCount: this.getVersionHistory().length,
      testResultCount: this.getTestResults().length,
    };
  }

  reset(): boolean {
    try {
      const files = [STORE_FILE, CACHE_FILE, VERSION_HISTORY_FILE, TEST_RESULTS_FILE, ASSEMBLY_CONFIG_FILE];
      for (const f of files) {
        const fp = this.storePath(f);
        if (fs.existsSync(fp)) {
          this.createBackup(f);
          fs.unlinkSync(fp);
        }
      }
      this.saveConfig(DEFAULT_ASSEMBLY_CONFIG);
      return true;
    } catch {
      return false;
    }
  }
}

export const promptStore = new PromptStore();
