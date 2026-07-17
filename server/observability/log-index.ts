import { existsSync, readdirSync, readFileSync, statSync, openSync, readSync, closeSync } from 'fs';
import { join } from 'path';
import { gunzipSync } from 'zlib';
import { observabilityConfig } from './config';
import type { LogLevel, LogEntry } from './logger';

const MAX_READ_BYTES = 10 * 1024 * 1024;
const MAX_READ_LINES = 200_000;

export interface SearchOptions {
  level?: string;
  module?: string;
  query?: string;
  traceId?: string;
  days?: number;
  limit?: number;
  offset?: number;
}

export interface SearchResult {
  entries: LogEntry[];
  total: number;
  hasMore: boolean;
  cursor: number;
}

function getLogDir(): string {
  return observabilityConfig.LOG_DIR || process.env.LOG_DIR || join(require('os').homedir(), '.business-os', 'logs');
}

function getDateStr(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function* dateRange(endDate: Date, daysBack: number): Generator<string> {
  for (let i = daysBack; i >= 0; i--) {
    const d = new Date(endDate.getTime() - i * 86400000);
    yield getDateStr(d);
  }
}

function readJsonlFile(filePath: string): LogEntry[] {
  if (!existsSync(filePath)) return [];
  try {
    const stat = statSync(filePath);
    if (stat.size === 0) return [];
    const readSize = Math.min(stat.size, MAX_READ_BYTES);
    const skipBytes = Math.max(0, stat.size - readSize);
    const buffer = Buffer.alloc(readSize);
    const fd = openSync(filePath, 'r');
    readSync(fd, buffer, 0, readSize, skipBytes);
    closeSync(fd);
    let content = buffer.toString('utf-8');
    if (skipBytes > 0) {
      const firstNewline = content.indexOf('\n');
      if (firstNewline >= 0) content = content.slice(firstNewline + 1);
    }
    const lines = content.split('\n').filter(Boolean).slice(-MAX_READ_LINES);
    const entries: LogEntry[] = [];
    for (const line of lines) {
      try {
        entries.push(JSON.parse(line) as LogEntry);
      } catch {
        // skip corrupt lines
      }
    }
    return entries;
  } catch {
    return [];
  }
}

function readGzFile(filePath: string): LogEntry[] {
  if (!existsSync(filePath)) return [];
  try {
    const compressed = readFileSync(filePath);
    if (compressed.length === 0) return [];
    const decompressed = gunzipSync(compressed);
    const text = decompressed.toString('utf-8');
    const lines = text.split('\n').filter(Boolean).slice(-MAX_READ_LINES);
    const entries: LogEntry[] = [];
    for (const line of lines) {
      try {
        entries.push(JSON.parse(line) as LogEntry);
      } catch {
        // skip corrupt lines
      }
    }
    return entries;
  } catch {
    return [];
  }
}

function matches(entry: LogEntry, opts: SearchOptions): boolean {
  if (opts.level && entry.l !== opts.level) return false;
  if (opts.module && entry.m !== opts.module) return false;
  if (opts.traceId && entry.traceId !== opts.traceId) return false;
  if (opts.query) {
    const q = opts.query.toLowerCase();
    const msgMatch = entry.msg.toLowerCase().includes(q);
    let dataMatch = false;
    if (!msgMatch && entry.d) {
      dataMatch = JSON.stringify(entry.d).toLowerCase().includes(q);
    }
    if (!msgMatch && !dataMatch) return false;
  }
  return true;
}

export function searchIndex(opts: SearchOptions = {}): SearchResult {
  const {
    level,
    module: mod,
    query,
    traceId,
    days = 1,
    limit = 200,
    offset = 0,
  } = opts;

  const logDir = getLogDir();
  if (!existsSync(logDir)) {
    return { entries: [], total: 0, hasMore: false, cursor: 0 };
  }

  const allEntries: LogEntry[] = [];
  const today = new Date();
  const daysBack = Math.max(0, days - 1);
  const searchOptions: SearchOptions = { level, module: mod, query, traceId };

  const files = readdirSync(logDir);

  for (const dateStr of dateRange(today, daysBack)) {
    // Read today's JSONL (non-archived)
    const jsonlPath = join(logDir, `${dateStr}.jsonl`);
    const jsonlEntries = readJsonlFile(jsonlPath);
    for (const entry of jsonlEntries) {
      if (matches(entry, searchOptions)) {
        allEntries.push(entry);
      }
    }

    // Read archived .gz files for this date
    const gzFiles = files.filter(f => f.startsWith(`${dateStr}.jsonl.`) && f.endsWith('.gz'));
    for (const gzFile of gzFiles) {
      const gzPath = join(logDir, gzFile);
      const gzEntries = readGzFile(gzPath);
      for (const entry of gzEntries) {
        if (matches(entry, searchOptions)) {
          allEntries.push(entry);
        }
      }
    }
  }

  // Sort chronologically by timestamp
  allEntries.sort((a, b) => a.t.localeCompare(b.t));

  const total = allEntries.length;
  const sliced = allEntries.slice(offset, offset + limit);

  return {
    entries: sliced,
    total,
    hasMore: offset + limit < total,
    cursor: offset + sliced.length,
  };
}

export { getLogDir };
