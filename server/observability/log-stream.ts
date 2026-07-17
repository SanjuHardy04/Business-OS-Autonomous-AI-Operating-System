import type { LogEntry } from './logger';

export interface StreamFilter {
  level?: string;
  module?: string;
  query?: string;
  traceId?: string;
}

export interface StreamOptions extends StreamFilter {
  sampleRate?: number;
  batchSize?: number;
  batchIntervalMs?: number;
}

export function filterEntry(entry: LogEntry, filter: StreamFilter): boolean {
  if (filter.level && entry.l !== filter.level) return false;
  if (filter.module && entry.m !== filter.module) return false;
  if (filter.traceId && entry.traceId !== filter.traceId) return false;
  if (filter.query) {
    const q = filter.query.toLowerCase();
    const msgMatch = entry.msg.toLowerCase().includes(q);
    let dataMatch = false;
    if (!msgMatch && entry.d) {
      dataMatch = JSON.stringify(entry.d).toLowerCase().includes(q);
    }
    if (!msgMatch && !dataMatch) return false;
  }
  return true;
}

export function matchesSample(entry: LogEntry, sampleRate: number): boolean {
  if (sampleRate >= 1) return true;
  if (sampleRate <= 0) return false;
  // Always pass errors and warnings regardless of sample rate
  if (entry.l === 'error' || entry.l === 'warn') return true;
  // Deterministic hash-based sampling for consistency
  const hash = hashFraction(entry.t + entry.m + entry.msg + JSON.stringify(entry.d));
  return hash < sampleRate;
}

function hashFraction(str: string): number {
  let h = 0x811C9DC5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) / 4294967296;
}

export class LogStreamBuffer {
  private buffer: LogEntry[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private destroyed = false;
  private flushInProgress = false;

  onFlush: ((entries: LogEntry[]) => void) | null = null;

  constructor(private opts: { batchSize: number; batchIntervalMs: number }) {
    if (opts.batchIntervalMs > 0) {
      this.timer = setInterval(() => this.flush(), opts.batchIntervalMs);
    }
  }

  add(entry: LogEntry): void {
    if (this.destroyed) return;
    this.buffer.push(entry);
    if (this.buffer.length >= this.opts.batchSize) {
      this.flush();
    }
  }

  private flush(): void {
    if (this.destroyed || this.flushInProgress) return;
    if (this.buffer.length === 0) return;
    this.flushInProgress = true;
    const batch = this.buffer;
    this.buffer = [];
    try {
      this.onFlush?.(batch);
    } catch {
      // ignore flush errors
    } finally {
      this.flushInProgress = false;
    }
  }

  destroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.flush();
    this.destroyed = true;
  }
}
