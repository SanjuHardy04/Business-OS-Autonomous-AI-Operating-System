import * as fs from 'fs';
import * as path from 'path';
import { FLOWS_DIR, HISTORY_RETENTION_DAYS, MAX_DEFINITIONS, MAX_HISTORY_RECORDS } from './types';
import type { Flow, FlowExecution, FlowCheckpoint, FlowStore, HistoryStore, StepExecution } from './types';
import { FlowSchema } from './types';
import { withFileLockSync } from '../lib/FileLock';
import { logger } from '../observability/logger';
import { ApiError } from '../lib/ApiError';

const TAG = 'ORCH_STORE';

const FLOWS_FILE = 'flows.json';
const HISTORY_FILE = 'history.jsonl';
const CHECKPOINTS_DIR = 'checkpoints';

export class FlowFileStore implements FlowStore {
  private dataDir: string;
  private memoryCache: Map<string, Flow>;

  constructor(dataDir: string) {
    this.dataDir = dataDir;
    this.memoryCache = new Map();
    this.initialize();
  }

  private initialize(): void {
    const flowsDir = path.join(this.dataDir, FLOWS_DIR);
    if (!fs.existsSync(flowsDir)) {
      fs.mkdirSync(flowsDir, { recursive: true });
    }

    const checkpointsDir = path.join(this.dataDir, CHECKPOINTS_DIR);
    if (!fs.existsSync(checkpointsDir)) {
      fs.mkdirSync(checkpointsDir, { recursive: true });
    }

    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    const filePath = path.join(this.dataDir, FLOWS_DIR, FLOWS_FILE);
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, '[]', 'utf-8');
      return;
    }

    try {
      const raw = fs.readFileSync(filePath, 'utf-8');
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) {
        logger.warn(TAG, `Flows file is not an array — resetting`);
        fs.writeFileSync(filePath, '[]', 'utf-8');
        return;
      }
      for (const item of arr) {
        const parsed = FlowSchema.safeParse(item);
        if (parsed.success) {
          this.memoryCache.set(parsed.data.id, parsed.data);
        } else {
          logger.warn(TAG, `Skipping invalid flow in storage`, { errors: parsed.error.flatten() });
        }
      }
      logger.info(TAG, `Loaded ${this.memoryCache.size} flow definitions from disk`);
    } catch (err) {
      logger.error(TAG, `Failed to load flows from disk`, { error: String(err) });
      fs.writeFileSync(filePath, '[]', 'utf-8');
    }
  }

  private flush(): void {
    const filePath = path.join(this.dataDir, FLOWS_DIR, FLOWS_FILE);
    withFileLockSync(filePath, () => {
      const arr = Array.from(this.memoryCache.values());
      fs.writeFileSync(filePath, JSON.stringify(arr, null, 2), 'utf-8');
    });
  }

  listFlows(): Flow[] {
    return Array.from(this.memoryCache.values());
  }

  getFlow(id: string): Flow | undefined {
    return this.memoryCache.get(id);
  }

  saveFlow(flow: Flow): boolean {
    if (this.memoryCache.size >= MAX_DEFINITIONS && !this.memoryCache.has(flow.id)) {
      throw ApiError.conflict(`Max flow definitions reached (${MAX_DEFINITIONS})`);
    }
    this.memoryCache.set(flow.id, flow);
    this.flush();
    return true;
  }

  deleteFlow(id: string): boolean {
    const existed = this.memoryCache.has(id);
    this.memoryCache.delete(id);
    this.flush();
    return existed;
  }

  health(): Record<string, unknown> {
    return {
      totalFlows: this.memoryCache.size,
      storagePath: path.join(this.dataDir, FLOWS_DIR),
      maxDefinitions: MAX_DEFINITIONS,
      status: 'ok',
    };
  }
}

export class HistoryFileStore implements HistoryStore {
  private dataDir: string;
  private memoryCache: Map<string, FlowExecution>;

  constructor(dataDir: string) {
    this.dataDir = dataDir;
    this.memoryCache = new Map();
    this.initialize();
  }

  private initialize(): void {
    const historyFile = path.join(this.dataDir, HISTORY_FILE);
    if (!fs.existsSync(historyFile)) {
      fs.writeFileSync(historyFile, '', 'utf-8');
      return;
    }
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    const historyFile = path.join(this.dataDir, HISTORY_FILE);
    try {
      const raw = fs.readFileSync(historyFile, 'utf-8');
      const lines = raw.split('\n').filter(l => l.trim());
      for (const line of lines) {
        try {
          const exec = JSON.parse(line) as FlowExecution;
          this.memoryCache.set(exec.runId, exec);
        } catch {
          // Skip malformed lines
        }
      }
      logger.info(TAG, `Loaded ${this.memoryCache.size} execution records from history`);
    } catch (err) {
      logger.error(TAG, `Failed to load history from disk`, { error: String(err) });
      fs.writeFileSync(historyFile, '', 'utf-8');
    }
  }

  append(execution: FlowExecution): boolean {
    this.memoryCache.set(execution.runId, execution);
    this.appendToHistoryFile(execution);
    this.enforceRetention();
    return true;
  }

  update(execution: FlowExecution): boolean {
    this.memoryCache.set(execution.runId, execution);
    this.appendToHistoryFile(execution);
    return true;
  }

  private appendToHistoryFile(execution: FlowExecution): void {
    const historyFile = path.join(this.dataDir, HISTORY_FILE);
    withFileLockSync(historyFile, () => {
      fs.appendFileSync(historyFile, JSON.stringify(execution) + '\n', 'utf-8');
    });
  }

  private enforceRetention(): void {
    if (this.memoryCache.size <= MAX_HISTORY_RECORDS) return;

    const sorted = Array.from(this.memoryCache.entries())
      .sort(([, a], [, b]) => a.startedAt.localeCompare(b.startedAt));

    while (this.memoryCache.size > MAX_HISTORY_RECORDS) {
      const [oldestKey] = sorted.shift()!;
      this.memoryCache.delete(oldestKey);
    }

    const historyFile = path.join(this.dataDir, HISTORY_FILE);
    withFileLockSync(historyFile, () => {
      const lines = Array.from(this.memoryCache.values())
        .map(e => JSON.stringify(e))
        .join('\n');
      fs.writeFileSync(historyFile, lines + '\n', 'utf-8');
    });
  }

  list(flowId?: string, limit?: number): FlowExecution[] {
    let results = Array.from(this.memoryCache.values());
    if (flowId) {
      results = results.filter(e => e.flowId === flowId);
    }
    results.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    if (limit && limit > 0) {
      results = results.slice(0, limit);
    }
    return results;
  }

  get(runId: string): FlowExecution | undefined {
    return this.memoryCache.get(runId);
  }

  health(): Record<string, unknown> {
    return {
      totalRecords: this.memoryCache.size,
      maxRecords: MAX_HISTORY_RECORDS,
      retentionDays: HISTORY_RETENTION_DAYS,
      status: 'ok',
    };
  }
}

export class CheckpointStore {
  private dataDir: string;

  constructor(dataDir: string) {
    this.dataDir = dataDir;
    const cpDir = path.join(dataDir, CHECKPOINTS_DIR);
    if (!fs.existsSync(cpDir)) {
      fs.mkdirSync(cpDir, { recursive: true });
    }
  }

  saveCheckpoint(checkpoint: FlowCheckpoint): boolean {
    const filePath = this.getPath(checkpoint.runId);
    try {
      fs.writeFileSync(filePath, JSON.stringify(checkpoint, null, 2), 'utf-8');
      return true;
    } catch (err) {
      logger.error(TAG, `Failed to save checkpoint for ${checkpoint.runId}`, { error: String(err) });
      return false;
    }
  }

  loadCheckpoint(runId: string): FlowCheckpoint | undefined {
    const filePath = this.getPath(runId);
    if (!fs.existsSync(filePath)) return undefined;
    try {
      const raw = fs.readFileSync(filePath, 'utf-8');
      return JSON.parse(raw) as FlowCheckpoint;
    } catch (err) {
      logger.error(TAG, `Failed to load checkpoint for ${runId}`, { error: String(err) });
      return undefined;
    }
  }

  deleteCheckpoint(runId: string): boolean {
    const filePath = this.getPath(runId);
    if (!fs.existsSync(filePath)) return false;
    try {
      fs.unlinkSync(filePath);
      return true;
    } catch (err) {
      logger.error(TAG, `Failed to delete checkpoint for ${runId}`, { error: String(err) });
      return false;
    }
  }

  private getPath(runId: string): string {
    const safe = runId.replace(/[^a-zA-Z0-9_-]/g, '_');
    return path.join(this.dataDir, CHECKPOINTS_DIR, `${safe}.json`);
  }
}
