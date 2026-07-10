import { describe, it, expect } from 'bun:test';
import {
  SpanSchema, TraceSchema, SpanEventSchema, SpanLinkSchema,
  TraceConfigSchema, SpanQuerySchema,
  generateSpanId, generateW3cTraceId,
  parseTraceparent, buildTraceparent, parseTracestate,
  TRACE_CONFIG_DEFAULTS,
} from '../types';

describe('SpanSchema validation', () => {
  it('accepts valid minimal span', () => {
    const span = SpanSchema.parse({
      traceId: 'abc123def456abc123def456abc123de',
      spanId: 'span1234567890',
      name: 'test-span',
      startTime: '2026-01-01T00:00:00.000Z',
    });
    expect(span.name).toBe('test-span');
    expect(span.status).toBe('UNSET');
    expect(span.kind).toBe('INTERNAL');
    expect(span.serviceName).toBe('aethos-api');
    expect(span.events).toEqual([]);
    expect(span.links).toEqual([]);
  });

  it('accepts valid full span', () => {
    const span = SpanSchema.parse({
      traceId: 'abc123def456abc123def456abc123de',
      spanId: 'span1234567890',
      parentSpanId: 'parent123456789',
      name: 'full-span',
      kind: 'SERVER',
      startTime: '2026-01-01T00:00:00.000Z',
      endTime: '2026-01-01T00:00:01.000Z',
      status: 'OK',
      statusMessage: 'completed successfully',
      attributes: { 'http.method': 'GET', 'http.status_code': 200 },
      events: [{ name: 'test-event', timestamp: '2026-01-01T00:00:00.500Z', attributes: { key: 'val' } }],
      links: [{ traceId: 'linkedTraceId0123456789012345678901', spanId: 'linkedSpanId1234', attributes: {} }],
      serviceName: 'custom-service',
      spanDepth: 3,
      durationMs: 1000,
      resource: { 'service.version': '1.0.0' },
      scope: 'http',
    });
    expect(span.name).toBe('full-span');
    expect(span.kind).toBe('SERVER');
    expect(span.status).toBe('OK');
    expect(span.serviceName).toBe('custom-service');
    expect(span.events.length).toBe(1);
    expect(span.links.length).toBe(1);
    expect(span.spanDepth).toBe(3);
    expect(span.durationMs).toBe(1000);
  });

  it('rejects span with empty name', () => {
    expect(() => SpanSchema.parse({
      traceId: 'abc123def456abc123def456abc123de',
      spanId: 'span1234567890',
      name: '',
      startTime: '2026-01-01T00:00:00.000Z',
    })).toThrow();
  });

  it('rejects span with invalid status', () => {
    expect(() => SpanSchema.parse({
      traceId: 'abc123def456abc123def456abc123de',
      spanId: 'span1234567890',
      name: 'test',
      startTime: '2026-01-01T00:00:00.000Z',
      status: 'INVALID',
    })).toThrow();
  });

  it('rejects span with invalid kind', () => {
    expect(() => SpanSchema.parse({
      traceId: 'abc123def456abc123def456abc123de',
      spanId: 'span1234567890',
      name: 'test',
      startTime: '2026-01-01T00:00:00.000Z',
      kind: 'INVALID',
    })).toThrow();
  });

  it('rejects span with spanDepth > 64', () => {
    expect(() => SpanSchema.parse({
      traceId: 'a'.repeat(32),
      spanId: 'b'.repeat(16),
      name: 'deep',
      startTime: '2026-01-01T00:00:00.000Z',
      spanDepth: 65,
    })).toThrow();
  });

  it('accepts all span kinds', () => {
    for (const kind of ['INTERNAL', 'SERVER', 'CLIENT', 'PRODUCER', 'CONSUMER'] as const) {
      const span = SpanSchema.parse({
        traceId: 'a'.repeat(32), spanId: 'b'.repeat(16),
        name: kind, startTime: '2026-01-01T00:00:00.000Z', kind,
      });
      expect(span.kind).toBe(kind);
    }
  });

  it('accepts all span statuses', () => {
    for (const status of ['UNSET', 'OK', 'ERROR'] as const) {
      const span = SpanSchema.parse({
        traceId: 'a'.repeat(32), spanId: 'b'.repeat(16),
        name: status, startTime: '2026-01-01T00:00:00.000Z', status,
      });
      expect(span.status).toBe(status);
    }
  });

  it('trims overly long names at schema level', () => {
    const span = SpanSchema.parse({
      traceId: 'a'.repeat(32), spanId: 'b'.repeat(16),
      name: 'x'.repeat(300), startTime: '2026-01-01T00:00:00.000Z',
    });
    expect(span.name.length).toBe(256);
  });

  it('handles numeric attribute values', () => {
    const span = SpanSchema.parse({
      traceId: 'a'.repeat(32), spanId: 'b'.repeat(16),
      name: 'num-attr', startTime: '2026-01-01T00:00:00.000Z',
      attributes: { count: 42, price: 19.99, enabled: true, tags: ['a', 'b', 1] },
    });
    expect(span.attributes.count).toBe(42);
    expect(span.attributes.price).toBe(19.99);
    expect(span.attributes.enabled).toBe(true);
  });

  it('handles null attribute values', () => {
    const span = SpanSchema.parse({
      traceId: 'a'.repeat(32), spanId: 'b'.repeat(16),
      name: 'null-attr', startTime: '2026-01-01T00:00:00.000Z',
      attributes: { nullable: null },
    });
    expect(span.attributes.nullable).toBeNull();
  });

  it('accepts span without events and links defaults to empty', () => {
    const span = SpanSchema.parse({
      traceId: 'a'.repeat(32), spanId: 'b'.repeat(16),
      name: 'defaults-test', startTime: '2026-01-01T00:00:00.000Z',
    });
    expect(span.events).toEqual([]);
    expect(span.links).toEqual([]);
  });
});

describe('SpanEventSchema validation', () => {
  it('accepts valid event', () => {
    const event = SpanEventSchema.parse({
      name: 'exception',
      timestamp: '2026-01-01T00:00:00.000Z',
      attributes: { key: 'value' },
    });
    expect(event.name).toBe('exception');
  });

  it('rejects event with empty name', () => {
    expect(() => SpanEventSchema.parse({
      name: '',
      timestamp: '2026-01-01T00:00:00.000Z',
    })).toThrow();
  });

  it('defaults attributes to empty object', () => {
    const event = SpanEventSchema.parse({
      name: 'test',
      timestamp: '2026-01-01T00:00:00.000Z',
    });
    expect(event.attributes).toEqual({});
  });
});

describe('SpanLinkSchema validation', () => {
  it('accepts valid link', () => {
    const link = SpanLinkSchema.parse({
      traceId: 'abc123def456abc123def456abc123de',
      spanId: 'span1234567890',
    });
    expect(link.traceId).toBe('abc123def456abc123def456abc123de');
  });

  it('rejects link with empty traceId', () => {
    expect(() => SpanLinkSchema.parse({
      traceId: '',
      spanId: 'span1234567890',
    })).toThrow();
  });
});

describe('TraceSchema validation', () => {
  it('accepts valid trace', () => {
    const trace = TraceSchema.parse({
      traceId: 'abc123def456abc123def456abc123de',
      startTime: '2026-01-01T00:00:00.000Z',
      spanCount: 5,
      errorCount: 1,
      status: 'ERROR',
      serviceNames: ['service-a', 'service-b'],
    });
    expect(trace.spanCount).toBe(5);
    expect(trace.errorCount).toBe(1);
    expect(trace.status).toBe('ERROR');
  });

  it('defaults spanCount and errorCount to 0', () => {
    const trace = TraceSchema.parse({
      traceId: 'abc123def456abc123def456abc123de',
      startTime: '2026-01-01T00:00:00.000Z',
    });
    expect(trace.spanCount).toBe(0);
    expect(trace.errorCount).toBe(0);
    expect(trace.status).toBe('UNSET');
  });
});

describe('TraceConfigSchema validation', () => {
  it('accepts valid config with defaults', () => {
    const config = TraceConfigSchema.parse({});
    expect(config.enabled).toBe(true);
    expect(config.maxSpansInMemory).toBe(100_000);
    expect(config.maxSpanDepth).toBe(64);
    expect(config.retentionHours).toBe(168);
  });

  it('rejects maxSpansInMemory below 1000', () => {
    expect(() => TraceConfigSchema.parse({ maxSpansInMemory: 100 })).toThrow();
  });

  it('rejects maxSpansInMemory over 1_000_000', () => {
    expect(() => TraceConfigSchema.parse({ maxSpansInMemory: 2_000_000 })).toThrow();
  });

  it('rejects sampleRate below 0', () => {
    expect(() => TraceConfigSchema.parse({ sampleRate: -1 })).toThrow();
  });

  it('rejects sampleRate above 1', () => {
    expect(() => TraceConfigSchema.parse({ sampleRate: 1.5 })).toThrow();
  });

  it('accepts sampleRate of 0 and 1', () => {
    expect(TraceConfigSchema.parse({ sampleRate: 0 }).sampleRate).toBe(0);
    expect(TraceConfigSchema.parse({ sampleRate: 1 }).sampleRate).toBe(1);
  });

  it('rejects retentionHours below 1', () => {
    expect(() => TraceConfigSchema.parse({ retentionHours: 0 })).toThrow();
  });

  it('rejects retentionHours over 720', () => {
    expect(() => TraceConfigSchema.parse({ retentionHours: 721 })).toThrow();
  });
});

describe('SpanQuerySchema validation', () => {
  it('accepts empty query with defaults', () => {
    const query = SpanQuerySchema.parse({});
    expect(query.limit).toBe(100);
    expect(query.offset).toBe(0);
    expect(query.sortBy).toBe('startTime');
    expect(query.sortOrder).toBe('desc');
  });

  it('accepts full query with all fields', () => {
    const query = SpanQuerySchema.parse({
      traceId: 'abc123',
      serviceName: 'api',
      status: 'ERROR',
      kind: 'SERVER',
      name: 'test',
      minDurationMs: 100,
      maxDurationMs: 5000,
      startTime: '2026-01-01T00:00:00.000Z',
      endTime: '2026-01-02T00:00:00.000Z',
      limit: 50,
      offset: 10,
      sortBy: 'durationMs',
      sortOrder: 'asc',
    });
    expect(query.traceId).toBe('abc123');
    expect(query.limit).toBe(50);
    expect(query.sortBy).toBe('durationMs');
  });

  it('rejects limit over 1000', () => {
    expect(() => SpanQuerySchema.parse({ limit: 1001 })).toThrow();
  });

  it('rejects limit below 1', () => {
    expect(() => SpanQuerySchema.parse({ limit: 0 })).toThrow();
  });

  it('rejects invalid sortBy', () => {
    expect(() => SpanQuerySchema.parse({ sortBy: 'invalid' })).toThrow();
  });

  it('rejects invalid sortOrder', () => {
    expect(() => SpanQuerySchema.parse({ sortOrder: 'invalid' })).toThrow();
  });

  it('rejects invalid status filter', () => {
    expect(() => SpanQuerySchema.parse({ status: 'INVALID' })).toThrow();
  });

  it('rejects invalid kind filter', () => {
    expect(() => SpanQuerySchema.parse({ kind: 'INVALID' })).toThrow();
  });
});

describe('generateSpanId', () => {
  it('generates 16-char hex string', () => {
    const id = generateSpanId();
    expect(id).toMatch(/^[0-9a-f]{16}$/);
  });

  it('generates unique IDs', () => {
    const ids = new Set(Array.from({ length: 1000 }, () => generateSpanId()));
    expect(ids.size).toBe(1000);
  });
});

describe('generateW3cTraceId', () => {
  it('generates 32-char hex string', () => {
    const id = generateW3cTraceId();
    expect(id).toMatch(/^[0-9a-f]{32}$/);
  });

  it('generates unique IDs', () => {
    const ids = new Set(Array.from({ length: 1000 }, () => generateW3cTraceId()));
    expect(ids.size).toBe(1000);
  });
});

describe('parseTraceparent', () => {
  it('parses valid W3C traceparent', () => {
    const result = parseTraceparent('00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01');
    expect(result).not.toBeNull();
    expect(result!.traceId).toBe('0af7651916cd43dd8448eb211c80319c');
    expect(result!.spanId).toBe('b7ad6b7169203331');
    expect(result!.flags).toBe('01');
  });

  it('parses traceparent with sampled flag', () => {
    const result = parseTraceparent('00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-00');
    expect(result).not.toBeNull();
    expect(result!.flags).toBe('00');
  });

  it('returns null for non-version-00', () => {
    expect(parseTraceparent('01-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01')).toBeNull();
  });

  it('returns null for invalid trace ID (non-hex)', () => {
    expect(parseTraceparent('00-xyz7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01')).toBeNull();
  });

  it('returns null for too short trace ID', () => {
    expect(parseTraceparent('00-abc-b7ad6b7169203331-01')).toBeNull();
  });

  it('returns null for invalid span ID (non-hex)', () => {
    expect(parseTraceparent('00-0af7651916cd43dd8448eb211c80319c-xyz123456789abcd-01')).toBeNull();
  });

  it('returns null for empty header', () => {
    expect(parseTraceparent('')).toBeNull();
  });

  it('returns null for header with too few parts', () => {
    expect(parseTraceparent('00-abc-def')).toBeNull();
  });

  it('returns null for header with too many parts', () => {
    expect(parseTraceparent('00-abc-def-01-extra')).toBeNull();
  });

  it('parses traceparent from trimmed whitespace', () => {
    const result = parseTraceparent('  00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01  ');
    expect(result).not.toBeNull();
  });
});

describe('buildTraceparent', () => {
  it('builds valid traceparent string', () => {
    const result = buildTraceparent('0af7651916cd43dd8448eb211c80319c', 'b7ad6b7169203331', '01');
    expect(result).toBe('00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01');
  });

  it('builds with default flags', () => {
    const result = buildTraceparent('a'.repeat(32), 'b'.repeat(16));
    expect(result).toBe(`00-${'a'.repeat(32)}-${'b'.repeat(16)}-01`);
  });

  it('pads short traceId', () => {
    const result = buildTraceparent('abc', '1234567890123456');
    expect(result).toMatch(/^00-[a-f0-9]{32}-1234567890123456-01$/);
  });

  it('truncates long traceId', () => {
    const result = buildTraceparent('a'.repeat(40), 'b'.repeat(20));
    expect(result).toMatch(/^00-[a-f0-9]{32}-[a-f0-9]{16}-01$/);
  });
});

describe('parseTracestate', () => {
  it('parses single key-value', () => {
    const result = parseTracestate('vendora=test123');
    expect(result).toEqual({ vendora: 'test123' });
  });

  it('parses multiple entries', () => {
    const result = parseTracestate('vendora=test123,vendorb=456,rocks=coolio');
    expect(result).toEqual({ vendora: 'test123', vendorb: '456', rocks: 'coolio' });
  });

  it('returns empty for empty string', () => {
    expect(parseTracestate('')).toEqual({});
  });

  it('skips malformed entries', () => {
    const result = parseTracestate('vendora=test123,noequal,rocks=coolio');
    expect(result).toEqual({ vendora: 'test123', rocks: 'coolio' });
  });
});

describe('TRACE_CONFIG_DEFAULTS', () => {
  it('has all required defaults', () => {
    expect(TRACE_CONFIG_DEFAULTS.enabled).toBe(true);
    expect(TRACE_CONFIG_DEFAULTS.maxSpanDepth).toBe(64);
    expect(TRACE_CONFIG_DEFAULTS.maxSpansInMemory).toBe(100_000);
    expect(TRACE_CONFIG_DEFAULTS.retentionHours).toBe(168);
    expect(TRACE_CONFIG_DEFAULTS.sampleRate).toBe(1);
  });
});
