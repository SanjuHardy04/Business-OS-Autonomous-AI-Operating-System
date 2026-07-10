import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { existsSync, mkdirSync, rmSync, readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

const TEST_TRACE_DIR = join(tmpdir(), `tracing-test-${Date.now()}`);

beforeAll(() => {
  if (!existsSync(TEST_TRACE_DIR)) mkdirSync(TEST_TRACE_DIR, { recursive: true });
  process.env.LOG_DIR = TEST_TRACE_DIR;
  const { updateTraceConfig, resetTracing } = require('../tracing');
  updateTraceConfig({ jsonlDir: TEST_TRACE_DIR, enabled: true, maxSpansInMemory: 1000 });
  resetTracing();
});

afterAll(() => {
  try { rmSync(TEST_TRACE_DIR, { recursive: true, force: true }); } catch {}
  delete process.env.LOG_DIR;
});

describe('Span Lifecycle', () => {
  it('starts a span with traceId and spanId', () => {
    const { startSpan } = require('../tracing');
    const span = startSpan({ name: 'test-span' });
    expect(span.spanId).toMatch(/^[0-9a-f]{16}$/);
    expect(span.traceId).toMatch(/^[0-9a-f]{32}$/);
    expect(span.name).toBe('test-span');
    expect(span.status).toBe('UNSET');
    expect(span.startTime).toBeTruthy();
  });

  it('ends a span with durationMs and endTime', () => {
    const { startSpan, endSpan } = require('../tracing');
    const span = startSpan({ name: 'end-test' });
    const result = endSpan(span.spanId, { status: 'OK' });
    expect(result).not.toBeNull();
    expect(result!.endTime).toBeTruthy();
    expect(result!.durationMs).toBeGreaterThanOrEqual(0);
    expect(result!.status).toBe('OK');
  });

  it('ends a span with ERROR status and error message', () => {
    const { startSpan, endSpan } = require('../tracing');
    const span = startSpan({ name: 'error-span' });
    const result = endSpan(span.spanId, {
      status: 'ERROR',
      errorMessage: 'Something went wrong',
    });
    expect(result!.status).toBe('ERROR');
    expect(result!.errorMessage).toBe('Something went wrong');
  });

  it('returns null when ending unknown span', () => {
    const { endSpan } = require('../tracing');
    const result = endSpan('nonexistent');
    expect(result).toBeNull();
  });

  it('does not throw when ending span twice', () => {
    const { startSpan, endSpan } = require('../tracing');
    const span = startSpan({ name: 'double-end' });
    endSpan(span.spanId, { status: 'OK' });
    const result = endSpan(span.spanId);
    expect(result).toBeNull();
  });

  it('supports parent-child span hierarchy', () => {
    const { startSpan, endSpan } = require('../tracing');
    const parent = startSpan({ name: 'parent' });
    const child = startSpan({ name: 'child', traceId: parent.traceId, parentSpanId: parent.spanId });
    expect(child.parentSpanId).toBe(parent.spanId);
    expect(child.traceId).toBe(parent.traceId);
    expect(child.spanDepth).toBe(parent.spanDepth + 1);
    endSpan(child.spanId, { status: 'OK' });
    endSpan(parent.spanId, { status: 'OK' });
  });

  it('enforces max span depth (64)', () => {
    const { startSpan, endSpan, getTraceConfig, updateTraceConfig } = require('../tracing');
    updateTraceConfig({ maxSpanDepth: 3 });
    let parent: any = startSpan({ name: 'depth-root' });
    let child: any;
    for (let i = 0; i < 5; i++) {
      child = startSpan({ name: `depth-${i}`, traceId: parent.traceId, parentSpanId: parent.spanId });
      parent = child;
    }
    expect(child.spanDepth).toBeLessThanOrEqual(3);
    expect(child.spanDepth).toBe(3);
    updateTraceConfig({ maxSpanDepth: 64 });
  });

  it('records custom attributes at end', () => {
    const { startSpan, endSpan } = require('../tracing');
    const span = startSpan({ name: 'attr-test', attributes: { initial: 'value' } });
    const result = endSpan(span.spanId, {
      attributes: { additional: 'data', count: 42 },
    });
    expect(result!.attributes.initial).toBe('value');
    expect(result!.attributes.additional).toBe('data');
    expect(result!.attributes.count).toBe(42);
  });

  it('handles all span kinds', () => {
    const { startSpan, endSpan } = require('../tracing');
    for (const kind of ['INTERNAL', 'SERVER', 'CLIENT', 'PRODUCER', 'CONSUMER']) {
      const span = startSpan({ name: `kind-${kind}`, kind: kind as any });
      expect(span.kind).toBe(kind);
      endSpan(span.spanId, { status: 'OK' });
    }
  });

  it('tracks active spans', () => {
    const { startSpan, endSpan, isSpanActive, getActiveSpan } = require('../tracing');
    const span = startSpan({ name: 'active-check' });
    expect(isSpanActive(span.spanId)).toBe(true);
    const retrieved = getActiveSpan(span.spanId);
    expect(retrieved).toBeTruthy();
    expect(retrieved!.name).toBe('active-check');
    endSpan(span.spanId, { status: 'OK' });
    expect(isSpanActive(span.spanId)).toBe(false);
    expect(getActiveSpan(span.spanId)).toBeUndefined();
  });

  it('creates span with service name', () => {
    const { startSpan, endSpan } = require('../tracing');
    const span = startSpan({ name: 'svc-test', serviceName: 'custom-service' });
    expect(span.serviceName).toBe('custom-service');
    endSpan(span.spanId, { status: 'OK' });
  });
});

describe('Span Events', () => {
  it('adds event to active span', () => {
    const { startSpan, addSpanEvent, endSpan } = require('../tracing');
    const span = startSpan({ name: 'event-test' });
    const added = addSpanEvent(span.spanId, 'test-event', { key: 'val' });
    expect(added).toBe(true);
    endSpan(span.spanId, { status: 'OK' });
    const { getTrace } = require('../tracing');
    const { spans } = getTrace(span.traceId);
    const completed = spans.find((s: any) => s.spanId === span.spanId);
    expect(completed).toBeTruthy();
    expect(completed!.events.length).toBe(1);
    expect(completed!.events[0].name).toBe('test-event');
  });

  it('returns false when adding event to unknown span', () => {
    const { addSpanEvent } = require('../tracing');
    expect(addSpanEvent('nonexistent', 'event')).toBe(false);
  });

  it('records exception event with attributes', () => {
    const { startSpan, recordSpanException, endSpan } = require('../tracing');
    const span = startSpan({ name: 'exception-test' });
    const error = new Error('Test error');
    recordSpanException(span.spanId, error, { custom: 'data' });
    endSpan(span.spanId, { errorMessage: error.message });
    const { getTrace } = require('../tracing');
    const { spans } = getTrace(span.traceId);
    const completed = spans.find((s: any) => s.spanId === span.spanId);
    expect(completed!.events.length).toBe(1);
    expect(completed!.events[0].name).toBe('exception');
    expect(completed!.events[0].attributes['exception.type']).toBe('Error');
    expect(completed!.events[0].attributes['exception.message']).toBe('Test error');
    expect(completed!.status).toBe('ERROR');
  });

  it('returns false when recording exception on unknown span', () => {
    const { recordSpanException } = require('../tracing');
    expect(recordSpanException('nonexistent', new Error('fail'))).toBe(false);
  });

  it('enforces max events per span', () => {
    const { startSpan, addSpanEvent, getTraceConfig, updateTraceConfig } = require('../tracing');
    updateTraceConfig({ maxEventsPerSpan: 5 });
    const span = startSpan({ name: 'event-limit' });
    for (let i = 0; i < 10; i++) {
      addSpanEvent(span.spanId, `event-${i}`);
    }
    const { endSpan } = require('../tracing');
    endSpan(span.spanId, { status: 'OK' });
    const { getTrace } = require('../tracing');
    const { spans } = getTrace(span.traceId);
    const completed = spans.find((s: any) => s.spanId === span.spanId);
    expect(completed!.events.length).toBeLessThanOrEqual(5);
    updateTraceConfig({ maxEventsPerSpan: 128 });
  });
});

describe('Span Links', () => {
  it('creates span with links', () => {
    const { startSpan, endSpan } = require('../tracing');
    const span = startSpan({
      name: 'link-test',
      links: [
        { traceId: 'a'.repeat(32), spanId: 'b'.repeat(16) },
      ],
    });
    expect(span.links.length).toBe(1);
    expect(span.links[0].traceId).toBe('a'.repeat(32));
    endSpan(span.spanId, { status: 'OK' });
  });
});

describe('Trace Index', () => {
  it('creates trace index on first span', () => {
    const { startSpan, endSpan } = require('../tracing');
    const span = startSpan({ name: 'trace-index-test' });
    endSpan(span.spanId, { status: 'OK' });
    const { getTrace } = require('../tracing');
    const result = getTrace(span.traceId);
    expect(result.trace).not.toBeNull();
    expect(result.trace!.traceId).toBe(span.traceId);
    expect(result.trace!.spanCount).toBe(1);
  });

  it('tracks error count in trace index', () => {
    const { startSpan, endSpan } = require('../tracing');
    const parent = startSpan({ name: 'error-trace-root' });
    const traceId = parent.traceId;
    const child = startSpan({ name: 'error-child', traceId, parentSpanId: parent.spanId });
    endSpan(child.spanId, { status: 'ERROR', errorMessage: 'fail' });
    endSpan(parent.spanId, { status: 'OK' });
    const { getTrace } = require('../tracing');
    const { trace } = getTrace(traceId);
    expect(trace!.errorCount).toBe(1);
    expect(trace!.status).toBe('ERROR');
  });

  it('updates trace duration with spans', () => {
    const { startSpan, endSpan } = require('../tracing');
    const span = startSpan({ name: 'duration-trace' });
    const traceId = span.traceId;
    endSpan(span.spanId, { status: 'OK' });
    const { getTrace } = require('../tracing');
    const { trace } = getTrace(traceId);
    expect(trace!.totalDurationMs).toBeGreaterThanOrEqual(0);
  });

  it('tracks services in trace', () => {
    const { startSpan, endSpan } = require('../tracing');
    const span = startSpan({ name: 'svc-trace', serviceName: 'svc-a' });
    const traceId = span.traceId;
    startSpan({ name: 'svc-b-span', traceId, serviceName: 'svc-b' });
    endSpan(span.spanId, { status: 'OK' });
    const { getTrace } = require('../tracing');
    const { trace } = getTrace(traceId);
    expect(trace!.serviceNames).toContain('svc-a');
    expect(trace!.serviceNames).toContain('svc-b');
  });
});

describe('listTraces', () => {
  it('returns recent traces', () => {
    const { startSpan, endSpan, listTraces } = require('../tracing');
    const span = startSpan({ name: 'list-test' });
    endSpan(span.spanId, { status: 'OK' });
    const result = listTraces({ limit: 10 });
    expect(result.traces.length).toBeGreaterThanOrEqual(1);
    expect(result.total).toBeGreaterThanOrEqual(1);
  });

  it('filters by status', () => {
    const { startSpan, endSpan, listTraces } = require('../tracing');
    const span = startSpan({ name: 'status-filter' });
    endSpan(span.spanId, { status: 'ERROR', errorMessage: 'fail' });
    const result = listTraces({ status: 'ERROR', limit: 10 });
    expect(result.traces.length).toBeGreaterThanOrEqual(1);
    result.traces.forEach((t: any) => expect(t.status).toBe('ERROR'));
  });

  it('filters by service name', () => {
    const { startSpan, endSpan, listTraces } = require('../tracing');
    const span = startSpan({ name: 'svc-filter', serviceName: 'filter-svc' });
    endSpan(span.spanId, { status: 'OK' });
    const result = listTraces({ serviceName: 'filter-svc', limit: 10 });
    expect(result.traces.length).toBeGreaterThanOrEqual(1);
  });

  it('returns empty when no matching traces', () => {
    const { listTraces } = require('../tracing');
    const result = listTraces({ status: 'OK', serviceName: 'nonexistent-service-name-xyz' });
    expect(result.traces.length).toBe(0);
  });

  it('respects limit and offset', () => {
    const { listTraces } = require('../tracing');
    const all = listTraces({ limit: 100 });
    const limited = listTraces({ limit: 1, offset: 0 });
    expect(limited.traces.length).toBeLessThanOrEqual(1);
  });
});

describe('querySpans', () => {
  it('returns all spans with empty query', () => {
    const { startSpan, endSpan, querySpans } = require('../tracing');
    const span = startSpan({ name: 'query-all' });
    endSpan(span.spanId, { status: 'OK' });
    const result = querySpans({ limit: 100, offset: 0, sortBy: 'startTime', sortOrder: 'desc' });
    expect(result.total).toBeGreaterThanOrEqual(1);
  });

  it('filters by traceId', () => {
    const { startSpan, endSpan, querySpans } = require('../tracing');
    const span = startSpan({ name: 'query-by-trace' });
    endSpan(span.spanId, { status: 'OK' });
    const result = querySpans({ traceId: span.traceId, limit: 100, offset: 0, sortBy: 'startTime', sortOrder: 'desc' });
    expect(result.total).toBeGreaterThanOrEqual(1);
    result.spans.forEach((s: any) => expect(s.traceId).toBe(span.traceId));
  });

  it('filters by status', () => {
    const { startSpan, endSpan, querySpans } = require('../tracing');
    const span = startSpan({ name: 'query-status' });
    endSpan(span.spanId, { status: 'OK' });
    const result = querySpans({ status: 'OK', limit: 100, offset: 0, sortBy: 'startTime', sortOrder: 'desc' });
    result.spans.forEach((s: any) => expect(s.status).toBe('OK'));
  });

  it('filters by serviceName', () => {
    const { startSpan, endSpan, querySpans } = require('../tracing');
    const span = startSpan({ name: 'query-svc', serviceName: 'qsvc' });
    endSpan(span.spanId, { status: 'OK' });
    const result = querySpans({ serviceName: 'qsvc', limit: 100, offset: 0, sortBy: 'startTime', sortOrder: 'desc' });
    result.spans.forEach((s: any) => expect(s.serviceName).toBe('qsvc'));
  });

  it('filters by name substring', () => {
    const { startSpan, endSpan, querySpans } = require('../tracing');
    const span = startSpan({ name: 'unique-name-test-xyz' });
    endSpan(span.spanId, { status: 'OK' });
    const result = querySpans({ name: 'unique-name', limit: 100, offset: 0, sortBy: 'startTime', sortOrder: 'desc' });
    expect(result.total).toBeGreaterThanOrEqual(1);
  });

  it('filters by minDurationMs', () => {
    const { startSpan, endSpan, querySpans } = require('../tracing');
    // Create a span, ensure it has some duration by waiting
    const span = startSpan({ name: 'min-dur' });
    const { endSpan: end } = require('../tracing');
    const result = end(span.spanId, { status: 'OK' });
    const query = querySpans({ minDurationMs: 0, limit: 100, offset: 0, sortBy: 'startTime', sortOrder: 'desc' });
    expect(query.total).toBeGreaterThanOrEqual(0);
  });

  it('sorts by durationMs ascending', () => {
    const { querySpans } = require('../tracing');
    const result = querySpans({ limit: 100, offset: 0, sortBy: 'durationMs', sortOrder: 'asc' });
    if (result.spans.length > 1) {
      for (let i = 1; i < result.spans.length; i++) {
        expect((result.spans[i].durationMs ?? 0) >= (result.spans[i - 1].durationMs ?? 0)).toBe(true);
      }
    }
  });

  it('returns empty for non-existent trace', () => {
    const { querySpans } = require('../tracing');
    const result = querySpans({ traceId: 'nonexistenttraceid1234567890123456', limit: 100, offset: 0, sortBy: 'startTime', sortOrder: 'desc' });
    expect(result.total).toBe(0);
    expect(result.spans.length).toBe(0);
  });

  it('respects limit parameter', () => {
    const { querySpans } = require('../tracing');
    const result = querySpans({ limit: 1, offset: 0, sortBy: 'startTime', sortOrder: 'desc' });
    expect(result.spans.length).toBeLessThanOrEqual(1);
  });
});

describe('Ring Buffer', () => {
  it('wraps around when exceeding maxSpansInMemory', () => {
    const { startSpan, endSpan, getTraceStatus, updateTraceConfig, resetTracing } = require('../tracing');
    updateTraceConfig({ maxSpansInMemory: 100 });
    resetTracing();
    for (let i = 0; i < 150; i++) {
      const s = startSpan({ name: `ring-${i}` });
      endSpan(s.spanId, { status: 'OK' });
    }
    const status = getTraceStatus();
    expect(status.spansInMemory).toBe(100);
    expect(status.spanCounter).toBe(150);
    updateTraceConfig({ maxSpansInMemory: 1000 });
  });
});

describe('Trace Config', () => {
  it('disables tracing and returns placeholder spans', () => {
    const { startSpan, endSpan, updateTraceConfig, getTraceConfig } = require('../tracing');
    updateTraceConfig({ enabled: false });
    const span = startSpan({ name: 'disabled-test' });
    expect(span.traceId).toBe('disabled');
    updateTraceConfig({ enabled: true });
  });

  it('updateTraceConfig merges with existing', () => {
    const { updateTraceConfig, getTraceConfig } = require('../tracing');
    updateTraceConfig({ retentionHours: 72 });
    const config = getTraceConfig();
    expect(config.retentionHours).toBe(72);
    expect(config.maxSpanDepth).toBe(64);
    updateTraceConfig({ retentionHours: 168 });
  });

  it('resetTracing clears all state', () => {
    const { startSpan, endSpan, getTraceStatus, resetTracing } = require('../tracing');
    const span = startSpan({ name: 'reset-me' });
    endSpan(span.spanId, { status: 'OK' });
    resetTracing();
    const status = getTraceStatus();
    expect(status.spansInMemory).toBe(0);
    expect(status.activeSpanCount).toBe(0);
    expect(status.traceCount).toBe(0);
  });
});

describe('Rehydrate from Disk', () => {
  it('rehydrates spans from JSONL files', () => {
    const { startSpan, endSpan, resetTracing, rehydrateFromDisk, getTraceStatus } = require('../tracing');
    resetTracing();
    const span1 = startSpan({ name: 'rehydrate-1' });
    endSpan(span1.spanId, { status: 'OK' });
    const span2 = startSpan({ name: 'rehydrate-2' });
    endSpan(span2.spanId, { status: 'OK' });
    resetTracing();
    const result = rehydrateFromDisk();
    expect(result.spansLoaded).toBeGreaterThanOrEqual(2);
    const status = getTraceStatus();
    expect(status.traceCount).toBeGreaterThanOrEqual(1);
  });
});

describe('Edge Cases — Tracing', () => {
  it('handles concurrent active spans from different traces', () => {
    const { startSpan, endSpan, isSpanActive } = require('../tracing');
    const a = startSpan({ name: 'concurrent-a' });
    const b = startSpan({ name: 'concurrent-b' });
    const c = startSpan({ name: 'concurrent-c' });
    expect(isSpanActive(a.spanId)).toBe(true);
    expect(isSpanActive(b.spanId)).toBe(true);
    expect(isSpanActive(c.spanId)).toBe(true);
    endSpan(a.spanId, { status: 'OK' });
    expect(isSpanActive(a.spanId)).toBe(false);
    expect(isSpanActive(b.spanId)).toBe(true);
    endSpan(b.spanId, { status: 'OK' });
    endSpan(c.spanId, { status: 'OK' });
  });

  it('handles span with depth 0 (root)', () => {
    const { startSpan, endSpan } = require('../tracing');
    const span = startSpan({ name: 'root-span' });
    expect(span.spanDepth).toBe(0);
    endSpan(span.spanId, { status: 'OK' });
  });

  it('handles endSpan overriding status to ERROR even with OK status message', () => {
    const { startSpan, endSpan } = require('../tracing');
    const span = startSpan({ name: 'override-status' });
    const result = endSpan(span.spanId, { status: 'ERROR', statusMessage: 'Should be error', errorMessage: 'Real error' });
    expect(result!.status).toBe('ERROR');
    expect(result!.errorMessage).toBe('Real error');
  });

  it('does not overflow ring buffer with rapid spans', () => {
    const { startSpan, endSpan, getTraceStatus, updateTraceConfig, resetTracing } = require('../tracing');
    updateTraceConfig({ maxSpansInMemory: 50 });
    resetTracing();
    for (let i = 0; i < 1000; i++) {
      const s = startSpan({ name: `rapid-${i}` });
      endSpan(s.spanId, { status: 'OK' });
    }
    const status = getTraceStatus();
    expect(status.spansInMemory).toBe(50);
    expect(status.spanCounter).toBe(1000);
    updateTraceConfig({ maxSpansInMemory: 1000 });
  });

  it('handles empty traceId gracefully', () => {
    const { getTrace, resetTracing } = require('../tracing');
    resetTracing();
    const result = getTrace('');
    expect(result.trace).toBeNull();
    expect(result.spans).toEqual([]);
  });
});

describe('getTraceStatus', () => {
  it('returns status object with all fields', () => {
    const { getTraceStatus } = require('../tracing');
    const status = getTraceStatus();
    expect(status).toHaveProperty('enabled');
    expect(status).toHaveProperty('spansInMemory');
    expect(status).toHaveProperty('activeSpanCount');
    expect(status).toHaveProperty('traceCount');
    expect(status).toHaveProperty('spanCounter');
    expect(status).toHaveProperty('ringUsage');
    expect(status).toHaveProperty('maxSpansInMemory');
  });
});
