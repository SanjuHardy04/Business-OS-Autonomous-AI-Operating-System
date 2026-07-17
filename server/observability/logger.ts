import { appendFileSync, existsSync, mkdirSync, readdirSync, renameSync, unlinkSync, statSync, createReadStream, openSync, readSync, closeSync, fstatSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import { createGzip } from 'zlib';
import { createWriteStream } from 'fs';
import { pipeline } from 'stream/promises';
import { observabilityConfig } from './config';
import { withFileLockSync } from '../lib/FileLock';

const MAX_READ_BYTES = 10 * 1024 * 1024;
const MAX_READ_LINES = 200_000;

const SENSITIVE_KEYS = new Set(['apikey', 'secret', 'password', 'token', 'pass', 'key', 'authorization', 'x-founder-key']);

let logDir: string | undefined;

function getLogDir(): string {
  if (process.env.LOG_DIR) return process.env.LOG_DIR;
  if (logDir) return logDir;
  const dir = observabilityConfig.LOG_DIR || join(homedir(), '.business-os', 'logs');
  logDir = dir;
  return dir;
}

export function initLogger(): void {
  const dir = getLogDir();
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  enforceRetention();
}

export function resetLogger(): void {
  logDir = undefined;
}

function getDateStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getLogFilePath(): string {
  return join(getLogDir(), `${getDateStr()}.jsonl`);
}

function getCostsFilePath(): string {
  return join(getLogDir(), `costs.jsonl`);
}

function getErrorsFilePath(): string {
  return join(getLogDir(), `errors.jsonl`);
}

function safeSerialize(data: unknown): string {
  if (data === undefined || data === null) return '{}';
  if (typeof data === 'string') return data;
  try {
    const seen = new WeakSet();
    return JSON.stringify(data, (key, value) => {
      if (SENSITIVE_KEYS.has(key.toLowerCase())) return '[REDACTED]';
      if (typeof value === 'object' && value !== null) {
        if (seen.has(value)) return '[Circular]';
        seen.add(value);
      }
      if (typeof value === 'bigint') return value.toString();
      return value;
    });
  } catch {
    return '{"_serializationError": true}';
  }
}

function writeToFile(filePath: string, line: string): boolean {
  try {
    withFileLockSync(filePath, () => {
      appendFileSync(filePath, line + '\n', 'utf-8');
    });
    return true;
  } catch {
    return false;
  }
}

function getFileSizeBytes(filePath: string): number {
  try {
    return statSync(filePath).size;
  } catch {
    return 0;
  }
}

function rotateIfNeeded(filePath: string): void {
  const size = getFileSizeBytes(filePath);
  const maxBytes = observabilityConfig.LOG_ROTATE_SIZE_MB * 1024 * 1024;
  if (size < maxBytes) return;

  let i = 1;
  while (existsSync(`${filePath}.${i}.gz`)) {
    i++;
  }
  const rotatedPath = `${filePath}.${i}.gz`;
  try {
    const gzip = createGzip();
    const source = createReadStream(filePath);
    const dest = createWriteStream(rotatedPath);
    pipeline(source, gzip, dest).then(() => {
      try { unlinkSync(filePath); } catch { /* best-effort */ }
    }).catch(() => { /* best-effort */ });
  } catch {
    // best-effort
  }
}

function enforceRetention(): void {
  try {
    const dir = getLogDir();
    const files = readdirSync(dir).filter(f => f.endsWith('.jsonl.gz') || f.endsWith('.jsonl'));
    const maxBytes = observabilityConfig.LOG_MAX_SIZE_MB * 1024 * 1024;
    let totalSize = 0;

    const sorted = files.map(f => {
      const fp = join(dir, f);
      try {
        return { name: f, path: fp, size: statSync(fp).size, mtime: statSync(fp).mtimeMs };
      } catch {
        return { name: f, path: fp, size: 0, mtime: 0 };
      }
    }).sort((a, b) => a.mtime - b.mtime);

    for (const file of sorted) {
      totalSize += file.size;
      if (totalSize > maxBytes) {
        try { unlinkSync(file.path); } catch { /* best-effort */ }
      }
    }
  } catch {
    // best-effort
  }
}

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export type LogHook = (entry: LogEntry) => void;
const logHooks: LogHook[] = [];

export function registerLogHook(hook: LogHook): void {
  logHooks.push(hook);
}

export function clearLogHooks(): void {
  logHooks.length = 0;
}

const LEVEL_PRIORITY: Record<LogLevel, number> = { debug: 0, info: 1, warn: 2, error: 3 };

function shouldLog(level: LogLevel): boolean {
  const envLevel = (process.env.LOG_LEVEL || observabilityConfig.LOG_LEVEL) as LogLevel;
  return LEVEL_PRIORITY[level] >= LEVEL_PRIORITY[envLevel];
}

export interface LogEntry {
  t: string;
  l: LogLevel;
  m: string;
  msg: string;
  d: Record<string, unknown>;
  traceId?: string;
}

function createEntry(level: LogLevel, module: string, message: string, data?: Record<string, unknown>, traceId?: string): LogEntry {
  return {
    t: new Date().toISOString(),
    l: level,
    m: module,
    msg: message,
    d: data || {},
    ...(traceId ? { traceId } : {}),
  };
}

function log(level: LogLevel, module: string, message: string, data?: Record<string, unknown>, traceId?: string): void {
  if (!shouldLog(level)) return;
  const entry = createEntry(level, module, message, data, traceId);
  const line = safeSerialize(entry);

  console.log(line);

  const filePath = getLogFilePath();
  rotateIfNeeded(filePath);
  writeToFile(filePath, line);

  if (level === 'error' || level === 'warn') {
    const errPath = getErrorsFilePath();
    rotateIfNeeded(errPath);
    writeToFile(errPath, line);
  }

  for (const hook of logHooks) {
    try { hook(entry); } catch { /* best-effort */ }
  }
}

export const logger = {
  debug(module: string, message: string, data?: Record<string, unknown>, traceId?: string): void {
    log('debug', module, message, data, traceId);
  },
  info(module: string, message: string, data?: Record<string, unknown>, traceId?: string): void {
    log('info', module, message, data, traceId);
  },
  warn(module: string, message: string, data?: Record<string, unknown>, traceId?: string): void {
    log('warn', module, message, data, traceId);
  },
  error(module: string, message: string, data?: Record<string, unknown>, traceId?: string): void {
    log('error', module, message, data, traceId);
  },
};

export function logCostAttribution(decisionId: string, agentId: string, model: string, tokensIn: number, tokensOut: number, cost: number, traceId?: string, extra?: Record<string, unknown>): void {
  const entry = createEntry('info', 'cost', 'Model call', {
    decisionId, agentId, model, tokensIn, tokensOut, cost, ...extra,
  }, traceId);
  const line = safeSerialize(entry);

  console.log(line);

  const filePath = getCostsFilePath();
  rotateIfNeeded(filePath);
  writeToFile(filePath, line);
}

export function readLogLines(level?: string, module?: string, limit = 200, offset = 0): LogEntry[] {
  const filePath = getLogFilePath();
  if (!existsSync(filePath)) return [];

  try {
    const fd = openSync(filePath, 'r');
    const stat = fstatSync(fd);
    const readSize = Math.min(stat.size, MAX_READ_BYTES);
    const skipBytes = Math.max(0, stat.size - readSize);
    const buffer = Buffer.alloc(readSize);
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
        const entry = JSON.parse(line) as LogEntry;
        if (level && level !== 'ALL' && entry.l !== level) continue;
        if (module && entry.m !== module) continue;
        entries.push(entry);
      } catch {
        // skip corrupt lines
      }
    }

    return entries.slice(offset, offset + limit);
  } catch {
    return [];
  }
}

export function readCostLines(agentId?: string, limit = 200): LogEntry[] {
  const filePath = getCostsFilePath();
  if (!existsSync(filePath)) return [];

  try {
    const fd = openSync(filePath, 'r');
    const stat = fstatSync(fd);
    const readSize = Math.min(stat.size, MAX_READ_BYTES);
    const skipBytes = Math.max(0, stat.size - readSize);
    const buffer = Buffer.alloc(readSize);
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
        const entry = JSON.parse(line) as LogEntry;
        if (agentId && entry.d?.agentId !== agentId) continue;
        entries.push(entry);
      } catch {
        // skip corrupt lines
      }
    }

    return entries.slice(0, limit);
  } catch {
    return [];
  }
}

export function getLogStats(): { totalEntries: number; oldestEntry: string | null; newestEntry: string | null; fileSizeBytes: number } {
  const filePath = getLogFilePath();
  if (!existsSync(filePath)) {
    return { totalEntries: 0, oldestEntry: null, newestEntry: null, fileSizeBytes: 0 };
  }

  const size = getFileSizeBytes(filePath);
  const maxScanBytes = Math.min(size, MAX_READ_BYTES);

  try {
    const fd = openSync(filePath, 'r');

    const headBuf = Buffer.alloc(Math.min(maxScanBytes, 65536));
    const headBytes = readSync(fd, headBuf, 0, headBuf.length, 0);
    const headLines = headBuf.toString('utf-8', 0, headBytes).split('\n').filter(Boolean);

    const tailOffset = Math.max(0, size - 65536);
    const tailBuf = Buffer.alloc(Math.min(size - tailOffset, 65536));
    const tailBytes = readSync(fd, tailBuf, 0, tailBuf.length, tailOffset);
    closeSync(fd);

    const tailContent = tailBuf.toString('utf-8', 0, tailBytes);
    const firstNewline = tailContent.indexOf('\n');
    const cleanTail = firstNewline >= 0 ? tailContent.slice(firstNewline + 1) : tailContent;
    const tailLines = cleanTail.split('\n').filter(Boolean);

    const totalLines = headLines.length + tailLines.length;
    if (totalLines === 0) return { totalEntries: 0, oldestEntry: null, newestEntry: null, fileSizeBytes: size };

    let oldestEntry: string | null = null;
    let newestEntry: string | null = null;

    try {
      if (headLines.length > 0) {
        const first = JSON.parse(headLines[0]) as LogEntry;
        oldestEntry = first.t;
      }
      if (tailLines.length > 0) {
        const last = JSON.parse(tailLines[tailLines.length - 1]) as LogEntry;
        newestEntry = last.t;
      }
    } catch { /* best-effort */ }

    return { totalEntries: size > MAX_READ_BYTES ? size > 1_000_000_000 ? 999999 : Math.round(size / 200) : totalLines, oldestEntry, newestEntry, fileSizeBytes: size };
  } catch {
    return { totalEntries: 0, oldestEntry: null, newestEntry: null, fileSizeBytes: size };
  }
}
