import { describe, it, expect } from 'bun:test';

describe('Trace Middleware — Legacy', () => {
  it('generates a trace ID with correct format', () => {
    const { generateTraceId } = require('../../middleware/trace');
    const id = generateTraceId();
    expect(id).toMatch(/^trace_[a-f0-9]{16}$/);
  });

  it('generates unique trace IDs', () => {
    const { generateTraceId } = require('../../middleware/trace');
    const ids = new Set<string>();
    for (let i = 0; i < 100; i++) {
      ids.add(generateTraceId());
    }
    expect(ids.size).toBe(100);
  });

  it('sanitizes valid trace ID', () => {
    const { sanitizeTraceId } = require('../../middleware/trace');
    const result = sanitizeTraceId('trace_abcd1234efgh5678');
    expect(result).toBe('trace_abcd1234efgh5678');
  });

  it('rejects trace IDs that do not start with trace_', () => {
    const { sanitizeTraceId } = require('../../middleware/trace');
    const result = sanitizeTraceId('invalid_id_format');
    expect(result).toBeNull();
  });

  it('sanitizes injected HTML in trace ID header', () => {
    const { sanitizeTraceId } = require('../../middleware/trace');
    const result = sanitizeTraceId('<script>alert(1)</script>');
    expect(result).toBeNull();
  });

  it('handles empty trace ID input', () => {
    const { sanitizeTraceId } = require('../../middleware/trace');
    expect(sanitizeTraceId('')).toBeNull();
    expect(sanitizeTraceId('   ')).toBeNull();
  });

  it('truncates overly long trace IDs', () => {
    const { sanitizeTraceId } = require('../../middleware/trace');
    const longId = 'trace_' + 'a'.repeat(100);
    const result = sanitizeTraceId(longId);
    expect(result).toBeTruthy();
    expect(result!.length).toBeLessThanOrEqual(32);
  });

  it('generates unique scheduler trace IDs', () => {
    const { generateSchedulerTraceId } = require('../../middleware/trace');
    const ids = new Set<string>();
    for (let i = 0; i < 50; i++) {
      ids.add(generateSchedulerTraceId());
    }
    expect(ids.size).toBe(50);
  });

  it('generates scheduler trace IDs with correct prefix', () => {
    const { generateSchedulerTraceId } = require('../../middleware/trace');
    const id = generateSchedulerTraceId();
    expect(id).toMatch(/^trace_sched_\d+_\d+$/);
  });
});

describe('Trace Middleware — W3C', () => {
  it('exports w3cTraceMiddleware function', () => {
    const { w3cTraceMiddleware } = require('../../middleware/trace');
    expect(typeof w3cTraceMiddleware).toBe('function');
  });

  it('exports getW3cTraceId function', () => {
    const { getW3cTraceId } = require('../../middleware/trace');
    expect(typeof getW3cTraceId).toBe('function');
  });

  it('exports getW3cSpanId function', () => {
    const { getW3cSpanId } = require('../../middleware/trace');
    expect(typeof getW3cSpanId).toBe('function');
  });

  it('getW3cTraceId returns generated ID when no context set', () => {
    const { getW3cTraceId } = require('../../middleware/trace');
    const mockCtx = { get: () => undefined };
    const id = getW3cTraceId(mockCtx as any);
    expect(id).toMatch(/^[0-9a-f]{32}$/);
  });

  it('getW3cTraceId returns stored traceId', () => {
    const { getW3cTraceId } = require('../../middleware/trace');
    const mockCtx = { get: (key: string) => key === 'w3cTraceId' ? 'test123' : undefined };
    expect(getW3cTraceId(mockCtx as any)).toBe('test123');
  });

  it('getW3cSpanId returns undefined when no span stored', () => {
    const { getW3cSpanId } = require('../../middleware/trace');
    expect(getW3cSpanId({ get: () => undefined } as any)).toBeUndefined();
  });

  it('getW3cSpanId returns stored spanId', () => {
    const { getW3cSpanId } = require('../../middleware/trace');
    expect(getW3cSpanId({ get: () => 'myspan' } as any)).toBe('myspan');
  });

  it('preserves legacy traceMiddleware function', () => {
    const { traceMiddleware } = require('../../middleware/trace');
    expect(typeof traceMiddleware).toBe('function');
  });

  it('preserves getTraceId function', () => {
    const { getTraceId } = require('../../middleware/trace');
    expect(typeof getTraceId).toBe('function');
  });

  it('getTraceId returns unknown when no context', () => {
    const { getTraceId } = require('../../middleware/trace');
    expect(getTraceId({ get: () => undefined } as any)).toBe('trace_unknown');
  });

  it('backward compatible — generates trace_ prefixed IDs', () => {
    const { generateTraceId } = require('../../middleware/trace');
    const id = generateTraceId();
    expect(id.startsWith('trace_')).toBe(true);
  });
});
