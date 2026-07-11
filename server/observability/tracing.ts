import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, statSync, renameSync, createReadStream, createWriteStream } from 'fs';
import { join, extname } from 'path';
import { getSubDir } from '../config';
import { createGunzip } from 'zlib';
import { pipeline } from 'stream/promises';
import {
  type Span, type SpanEvent, type SpanStatus, type SpanKind, type SpanAttributes,
  type Trace, type TraceConfig, type SpanQuery,
  SpanSchema, TraceSchema, SpanQuerySchema, TRACE_CONFIG_DEFAULTS,
  generateSpanId, generateW3cTraceId,
} from './types';
import { observabilityConfig } from './config';
import { initWal, appendWal, readAndClearWal } from './wal';
import { exportCustomSpanToOtel } from './otel-bridge';
import { logger } from './logger';
import { withFileLock } from '../lib/FileLock';

const TAG = 'TRACING';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('TRACING', `[${ts}] [${level}] ${msg}${extraStr}`);
}

let config: TraceConfig = { ...TRACE_CONFIG_DEFAULTS };

let walInitialized = false;
function ensureWal(): void {
  if (!walInitialized) {
    initWal(getTraceDir());
    walInitialized = true;
  }
}
ensureWal();

export function updateTraceConfig(overrides: Partial<TraceConfig>): TraceConfig {
  config = { ...config, ...overrides };
  if (config.jsonlDir) {
    ensureDir(config.jsonlDir);
    initWal(config.jsonlDir);
    walInitialized = true;
  }
  return { ...config };
}

export function getTraceConfig(): TraceConfig {
  return { ...config };
}

function ensureDir(dir: string): void {
  try {
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  } catch (e: any) {
    log('ERROR', 'Failed to create trace dir', { dir, error: e?.message });
  }
}

function getTraceDir(): string {
  if (config.jsonlDir) return config.jsonlDir;
  const base = observabilityConfig.LOG_DIR || getSubDir('traces');
  return base;
}

// Ring buffer — fixed-size circular array
const ringBuffer: (Span | null)[] = [];
let ringHead = 0;
let ringSize = 0;

function ringPush(span: Span): void {
  if (ringSize < config.maxSpansInMemory) {
    ringBuffer.push(span);
    ringSize++;
  } else {
    ringBuffer[ringHead] = span;
    ringHead = (ringHead + 1) % config.maxSpansInMemory;
  }
}

// In-memory trace index
const traceIndex = new Map<string, Trace>();

let spanCounter = 0n;

const activeSpans = new Map<string, Span>();

export function startSpan(params: {
  name: string;
  traceId?: string;
  parentSpanId?: string;
  kind?: SpanKind;
  attributes?: SpanAttributes;
  serviceName?: string;
  resource?: SpanAttributes;
  scope?: string;
  links?: { traceId: string; spanId: string; attributes?: SpanAttributes }[];
}): Span {
  if (!config.enabled) {
    const fallbackId = generateSpanId();
    return SpanSchema.parse({
      traceId: params.traceId || 'disabled',
      spanId: fallbackId,
      name: params.name,
      startTime: new Date().toISOString(),
      attributes: params.attributes || {},
      serviceName: params.serviceName || 'aethos-api',
    });
  }

  const traceId = params.traceId || generateW3cTraceId();
  const spanId = generateSpanId();

  let spanDepth = 0;
  if (params.parentSpanId) {
    const parent = activeSpans.get(params.parentSpanId);
    if (parent) {
      spanDepth = (parent.spanDepth || 0) + 1;
      if (spanDepth > config.maxSpanDepth) {
        log('WARN', 'Max span depth exceeded, truncating', {
          traceId, parentSpanId: params.parentSpanId, depth: spanDepth,
          maxDepth: config.maxSpanDepth,
        });
        spanDepth = config.maxSpanDepth;
      }
    }
  }

  const now = new Date().toISOString();
  const span: Span = {
    traceId,
    spanId,
    parentSpanId: params.parentSpanId,
    name: params.name,
    kind: params.kind || 'INTERNAL',
    startTime: now,
    status: 'UNSET',
    attributes: params.attributes || {},
    events: [],
    links: (params.links || []).map(l => ({
      traceId: l.traceId,
      spanId: l.spanId,
      attributes: l.attributes || {},
    })),
    serviceName: params.serviceName || 'aethos-api',
    spanDepth,
    resource: params.resource || {},
    scope: params.scope || '',
  };

  activeSpans.set(spanId, span);
  spanCounter++;

  if (!traceIndex.has(traceId)) {
    traceIndex.set(traceId, {
      traceId,
      startTime: now,
      spanCount: 0,
      errorCount: 0,
      status: 'UNSET',
      serviceNames: [],
    });
  }
  const trace = traceIndex.get(traceId)!;
  if (trace.serviceNames.indexOf(span.serviceName) === -1) {
    trace.serviceNames.push(span.serviceName);
  }

  return span;
}

export function endSpan(spanId: string, overrides?: {
  status?: SpanStatus;
  statusMessage?: string;
  attributes?: SpanAttributes;
  errorMessage?: string;
  errorStack?: string;
}): Span | null {
  const span = activeSpans.get(spanId);
  if (!span) {
    log('WARN', 'Attempted to end unknown span', { spanId });
    return null;
  }

  const now = new Date().toISOString();
  const start = new Date(span.startTime).getTime();
  const end = new Date(now).getTime();
  span.endTime = now;
  span.durationMs = end - start;

  if (overrides?.status) span.status = overrides.status;
  if (overrides?.statusMessage) span.statusMessage = overrides.statusMessage;
  if (overrides?.attributes) {
    span.attributes = { ...span.attributes, ...overrides.attributes };
    enforceAttrLimit(span);
  }
  if (overrides?.errorMessage) {
    span.errorMessage = overrides.errorMessage;
    if (span.status === 'UNSET') span.status = 'ERROR';
  }
  if (overrides?.errorStack) span.errorStack = overrides.errorStack;

  activeSpans.delete(spanId);

  // Enrich trace index
  const trace = traceIndex.get(span.traceId);
  if (trace) {
    trace.spanCount++;
    if (span.status === 'ERROR') trace.errorCount++;
    trace.endTime = now;
    trace.totalDurationMs = new Date(now).getTime() - new Date(trace.startTime).getTime();
    if (trace.errorCount > 0) trace.status = 'ERROR';
    else if (trace.spanCount > 0 && trace.status === 'UNSET') trace.status = 'OK';
    if (!span.parentSpanId) trace.rootSpanId = trace.rootSpanId || span.spanId;
  }

  exportSpan(span);
  appendWal(JSON.stringify(span));
  ringPush(span);

  // Export to OpenTelemetry (fire-and-forget, never throws)
  exportCustomSpanToOtel(span);

  return span;
}

function enforceAttrLimit(span: Span): void {
  const keys = Object.keys(span.attributes);
  if (keys.length > config.maxAttributesPerSpan) {
    const trimmed: SpanAttributes = {};
    for (let i = 0; i < config.maxAttributesPerSpan; i++) {
      trimmed[keys[i]] = span.attributes[keys[i]];
    }
    span.attributes = trimmed;
    span.attributes['_attr_trimmed'] = 'true';
  }
}

function enforceEventLimit(span: Span): void {
  if (span.events.length > config.maxEventsPerSpan) {
    span.events = span.events.slice(0, config.maxEventsPerSpan);
  }
}

export function addSpanEvent(spanId: string, name: string, attributes?: SpanAttributes): boolean {
  const span = activeSpans.get(spanId);
  if (!span) return false;
  span.events.push({
    name,
    timestamp: new Date().toISOString(),
    attributes: attributes || {},
  });
  enforceEventLimit(span);
  return true;
}

export function recordSpanException(spanId: string, error: Error, attributes?: SpanAttributes): boolean {
  const span = activeSpans.get(spanId);
  if (!span) return false;
  span.events.push({
    name: 'exception',
    timestamp: new Date().toISOString(),
    attributes: {
      'exception.type': error.name,
      'exception.message': error.message,
      'exception.stacktrace': error.stack || '',
      ...(attributes || {}),
    },
  });
  enforceEventLimit(span);
  span.status = 'ERROR';
  span.errorMessage = error.message;
  span.errorStack = error.stack;
  return true;
}

export function getActiveSpan(spanId: string): Span | undefined {
  return activeSpans.get(spanId);
}

export function isSpanActive(spanId: string): boolean {
  return activeSpans.has(spanId);
}

// JSONL Export

function getExportFilePath(): string {
  const dir = getTraceDir();
  ensureDir(dir);
  const date = new Date().toISOString().slice(0, 10);
  return join(dir, `spans-${date}.jsonl`);
}

function exportSpan(span: Span): void {
  try {
    const line = JSON.stringify(span) + '\n';
    const fp = getExportFilePath();
    withFileLock(fp, () => {
      appendFileSync(fp, line, 'utf-8');
    }).catch(e => logger.warn('[TRACE] Lock-based export write failed', (e as Error)?.message));
  } catch (e: any) {
    log('ERROR', 'Failed to export span', { spanId: span.spanId, error: e?.message });
  }
}

// Query API

export function querySpans(query: SpanQuery): { spans: Span[]; total: number } {
  if (!config.enabled) return { spans: [], total: 0 };

  const matches: Span[] = [];

  const allSpans = ringBuffer.filter((s): s is Span => s !== null);

  for (const span of allSpans) {
    if (query.traceId && span.traceId !== query.traceId) continue;
    if (query.serviceName && span.serviceName !== query.serviceName) continue;
    if (query.status && span.status !== query.status) continue;
    if (query.kind && span.kind !== query.kind) continue;
    if (query.name && !span.name.toLowerCase().includes(query.name.toLowerCase())) continue;
    if (query.minDurationMs !== undefined && (span.durationMs ?? 0) < query.minDurationMs) continue;
    if (query.maxDurationMs !== undefined && (span.durationMs ?? 0) > query.maxDurationMs) continue;
    if (query.startTime && span.startTime < query.startTime) continue;
    if (query.endTime && (span.endTime ?? span.startTime) > query.endTime) continue;
    if (query.attributes) {
      let attrMatch = true;
      for (const [key, val] of Object.entries(query.attributes)) {
        if (String(span.attributes[key] ?? '') !== val) { attrMatch = false; break; }
      }
      if (!attrMatch) continue;
    }
    matches.push(span);
  }

  // Sort
  const sortKey = query.sortBy || 'startTime';
  const sortOrder = query.sortOrder || 'desc';
  matches.sort((a, b) => {
    let cmp = 0;
    if (sortKey === 'startTime') cmp = a.startTime.localeCompare(b.startTime);
    else if (sortKey === 'durationMs') cmp = (a.durationMs ?? 0) - (b.durationMs ?? 0);
    else if (sortKey === 'name') cmp = a.name.localeCompare(b.name);
    return sortOrder === 'desc' ? -cmp : cmp;
  });

  const total = matches.length;
  const paged = matches.slice(query.offset, query.offset + query.limit);
  return { spans: paged, total };
}

export function getTrace(traceId: string): { trace: Trace | null; spans: Span[] } {
  const trace = traceIndex.get(traceId) || null;
  const parsed = SpanQuerySchema.safeParse({ traceId, limit: 1000 });
  const spans = parsed.success ? querySpans(parsed.data).spans : [];
  return { trace, spans };
}

export function listTraces(params?: {
  status?: SpanStatus;
  serviceName?: string;
  minDurationMs?: number;
  limit?: number;
  offset?: number;
}): { traces: Trace[]; total: number } {
  const limit = params?.limit || 50;
  const offset = params?.offset || 0;

  const all = Array.from(traceIndex.values()).filter(t => {
    if (params?.status && t.status !== params.status) return false;
    if (params?.serviceName && !t.serviceNames.includes(params.serviceName)) return false;
    if (params?.minDurationMs !== undefined && (t.totalDurationMs ?? 0) < params.minDurationMs) return false;
    return true;
  });

  all.sort((a, b) => b.startTime.localeCompare(a.startTime));
  return { traces: all.slice(offset, offset + limit), total: all.length };
}

export function getTraceStatus(): {
  enabled: boolean;
  spansInMemory: number;
  activeSpanCount: number;
  traceCount: number;
  spanCounter: number;
  ringUsage: number;
  maxSpansInMemory: number;
} {
  return {
    enabled: config.enabled,
    spansInMemory: ringSize,
    activeSpanCount: activeSpans.size,
    traceCount: traceIndex.size,
    spanCounter: Number(spanCounter),
    ringUsage: Math.round((ringSize / config.maxSpansInMemory) * 10000) / 100,
    maxSpansInMemory: config.maxSpansInMemory,
  };
}

// Retention

let retentionInterval: ReturnType<typeof setInterval> | null = null;

export function startRetentionScheduler(): void {
  if (retentionInterval) return;
  log('INFO', 'Starting trace retention scheduler');
  retentionInterval = setInterval(() => {
    runRetention().catch(e => logger.warn('[TRACE] Retention run failed', (e as Error)?.message));
  }, 3600_000);
  runRetentionSweep();
}

export function stopRetentionScheduler(): void {
  if (retentionInterval) {
    clearInterval(retentionInterval);
    retentionInterval = null;
  }
}

async function runRetention(): Promise<void> {
  const dir = getTraceDir();
  if (!existsSync(dir)) return;

  const cutoffMs = Date.now() - config.retentionHours * 3600_000;
  let deleted = 0;

  try {
    const files = readdirSync(dir).filter(f => f.startsWith('spans-') && (f.endsWith('.jsonl') || f.endsWith('.jsonl.gz')));
    for (const file of files) {
      const fp = join(dir, file);
      try {
        const stat = statSync(fp);
        if (stat.mtimeMs < cutoffMs) {
          unlinkSync(fp);
          deleted++;
        }
      } catch { /* best-effort */ }
    }
  } catch { /* best-effort */ }

  if (deleted > 0) log('INFO', `Trace retention swept ${deleted} files`);
}

function runRetentionSweep(): void {
  runRetention().catch(e => logger.warn('[TRACE] Retention sweep failed', (e as Error)?.message));
}

// Rehydrate: load JSONL files on startup
export function rehydrateFromDisk(): { spansLoaded: number; tracesReconstructed: number } {
  const dir = getTraceDir();
  if (!existsSync(dir)) return { spansLoaded: 0, tracesReconstructed: 0 };

  let spansLoaded = 0;
  let tracesReconstructed = 0;
  const seenTraceIds = new Set<string>();

  const files = readdirSync(dir)
    .filter(f => f.startsWith('spans-') && f.endsWith('.jsonl'))
    .sort()
    .slice(-30);

  for (const file of files) {
    const fp = join(dir, file);
    try {
      const content = readFileSync(fp, 'utf-8');
      for (const line of content.split('\n').filter(Boolean)) {
        try {
          const parsed = JSON.parse(line) as Span;
          const span = SpanSchema.parse(parsed);
          ringPush(span);
          spansLoaded++;

          if (!seenTraceIds.has(span.traceId)) {
            seenTraceIds.add(span.traceId);
            const endMs = span.endTime ? new Date(span.endTime).getTime() : Date.now();
            traceIndex.set(span.traceId, {
              traceId: span.traceId,
              startTime: span.startTime,
              endTime: span.endTime,
              spanCount: 1,
              errorCount: span.status === 'ERROR' ? 1 : 0,
              totalDurationMs: span.durationMs,
              status: span.status,
              serviceNames: [span.serviceName],
              ...(span.parentSpanId ? {} : { rootSpanId: span.spanId }),
            });
            tracesReconstructed++;
          } else {
            const trace = traceIndex.get(span.traceId);
            if (trace) {
              trace.spanCount++;
              if (span.status === 'ERROR') trace.errorCount++;
              if (span.endTime && (!trace.endTime || span.endTime > trace.endTime)) {
                trace.endTime = span.endTime;
              }
              if (trace.startTime === undefined || span.startTime < trace.startTime) {
                trace.startTime = span.startTime;
              }
              if (span.durationMs !== undefined) {
                trace.totalDurationMs = Math.max(trace.totalDurationMs || 0, span.durationMs);
              }
              if (trace.errorCount > 0) trace.status = 'ERROR';
              else if (trace.spanCount > 0 && trace.status === 'UNSET') trace.status = 'OK';
              if (!span.parentSpanId && !trace.rootSpanId) trace.rootSpanId = span.spanId;
              if (trace.serviceNames.indexOf(span.serviceName) === -1) {
                trace.serviceNames.push(span.serviceName);
              }
            }
          }
        } catch { /* skip corrupt */ }
      }
    } catch { /* skip unreadable */ }
  }

  // WAL replay — recover spans written before crash but not in JSONL
  const existingSpanIds = new Set<string>();
  for (const s of ringBuffer) {
    if (s !== null) existingSpanIds.add(s.spanId);
  }
  const walEntries = readAndClearWal();
  for (const line of walEntries) {
    try {
      const parsed = JSON.parse(line) as Span;
      if (existingSpanIds.has(parsed.spanId)) continue;
      const span = SpanSchema.parse(parsed);
      ringPush(span);
      spansLoaded++;

      if (!seenTraceIds.has(span.traceId)) {
        seenTraceIds.add(span.traceId);
        traceIndex.set(span.traceId, {
          traceId: span.traceId,
          startTime: span.startTime,
          endTime: span.endTime,
          spanCount: 1,
          errorCount: span.status === 'ERROR' ? 1 : 0,
          totalDurationMs: span.durationMs,
          status: span.status,
          serviceNames: [span.serviceName],
          ...(span.parentSpanId ? {} : { rootSpanId: span.spanId }),
        });
        tracesReconstructed++;
      } else {
        const trace = traceIndex.get(span.traceId);
        if (trace) {
          trace.spanCount++;
          if (span.status === 'ERROR') trace.errorCount++;
          if (span.endTime && (!trace.endTime || span.endTime > trace.endTime)) trace.endTime = span.endTime;
          if (span.durationMs !== undefined) trace.totalDurationMs = Math.max(trace.totalDurationMs || 0, span.durationMs);
          if (trace.errorCount > 0) trace.status = 'ERROR';
          else if (trace.spanCount > 0 && trace.status === 'UNSET') trace.status = 'OK';
          if (!span.parentSpanId && !trace.rootSpanId) trace.rootSpanId = span.spanId;
          if (trace.serviceNames.indexOf(span.serviceName) === -1) trace.serviceNames.push(span.serviceName);
        }
      }
    } catch { /* skip corrupt */ }
  }
  if (walEntries.length > 0) {
    log('INFO', `WAL replay: ${walEntries.length} entries, ${walEntries.length - (spansLoaded - (spansLoaded - walEntries.length))} new spans`);
  }

  return { spansLoaded, tracesReconstructed };
}

export function resetTracing(): void {
  ringBuffer.length = 0;
  ringHead = 0;
  ringSize = 0;
  traceIndex.clear();
  activeSpans.clear();
  spanCounter = 0n;
}
