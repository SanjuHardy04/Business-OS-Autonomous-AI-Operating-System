import { join } from 'path';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { BaseFileStore, type BaseFileStoreConfig } from '../lib/BaseFileStore';
import { withFileLockSync } from '../lib/FileLock';
import { logger } from '../observability/logger';
import type { CronTaskRecord, CronSchedulerConfig, RunEntry, SchedulerData } from './types';
import { RunEntrySchema, SchedulerDataSchema } from './types';

export const DEFAULT_CHECK_INTERVAL_MS = 60_000;
export const DEFAULT_MAX_RUNS = 0;
export const MAX_RUN_HISTORY = 1000;

export class SchedulerFileStore extends BaseFileStore<SchedulerData> {
  constructor(config: Partial<BaseFileStoreConfig> & { dataDir?: string }) {
    super({
      domain: 'scheduler',
      fileName: 'scheduler.json',
      subDir: 'scheduler',
      createIfMissing: true,
      ...config,
    });
  }

  protected createDefault(): SchedulerData {
    return {
      tasks: [],
      taskRunCount: 0,
      config: {
        checkIntervalMs: DEFAULT_CHECK_INTERVAL_MS,
        maxTaskRuns: DEFAULT_MAX_RUNS,
      },
    };
  }

  loadData(): SchedulerData {
    const raw = this.getRaw();
    if (!raw) return this.createDefault();
    const parsed = SchedulerDataSchema.safeParse(raw);
    if (!parsed.success) {
      logger.error('scheduler', 'Corrupt scheduler data, using defaults', { error: parsed.error.issues });
      return this.createDefault();
    }
    return parsed.data;
  }

  saveData(data: SchedulerData): boolean {
    this.cache = data;
    return this.doAtomicWrite(data);
  }
}

export class RunHistoryStore {
  private filePath: string;
  private entries: RunEntry[] = [];

  constructor(baseDir: string) {
    this.filePath = join(baseDir, 'run-history.jsonl');
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    if (!existsSync(this.filePath)) return;
    try {
      const raw = readFileSync(this.filePath, 'utf-8');
      const lines = raw.split('\n').filter(Boolean);
      this.entries = [];
      for (const line of lines) {
        try {
          const parsed = RunEntrySchema.parse(JSON.parse(line));
          this.entries.push(parsed);
        } catch {
          // skip corrupt lines
        }
      }
      if (this.entries.length > MAX_RUN_HISTORY) {
        this.entries = this.entries.slice(this.entries.length - MAX_RUN_HISTORY);
        this.flush();
      }
    } catch {
      this.entries = [];
    }
  }

  append(entry: RunEntry): void {
    this.entries.push(entry);
    if (this.entries.length > MAX_RUN_HISTORY) {
      this.entries = this.entries.slice(this.entries.length - MAX_RUN_HISTORY);
    }
    this.flush();
  }

  getAll(): RunEntry[] {
    return [...this.entries];
  }

  getRecent(n: number = 50): RunEntry[] {
    return this.entries.slice(-n);
  }

  getByTaskId(taskId: string): RunEntry[] {
    return this.entries.filter(e => e.taskId === taskId);
  }

  clear(): void {
    this.entries = [];
    this.flush();
  }

  private flush(): void {
    withFileLockSync(this.filePath, () => {
      const lines = this.entries.map(e => JSON.stringify(e)).join('\n') + '\n';
      writeFileSync(this.filePath, lines, 'utf-8');
    });
  }

  health(): { entryCount: number; filePath: string } {
    return { entryCount: this.entries.length, filePath: this.filePath };
  }
}
