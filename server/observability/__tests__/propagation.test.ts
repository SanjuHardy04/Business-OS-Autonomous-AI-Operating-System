import { describe, it, expect } from 'bun:test';
import {
  extractFromHttpHeaders,
  extractFromHonoHeaders,
  injectIntoHttpHeaders,
  createEventTraceContext,
  extractFromEventData,
  injectIntoEventData,
  createChildContext,
  createFreshContext,
} from '../propagation';

describe('extractFromHttpHeaders', () => {
  it('extracts trace context from valid traceparent', () => {
    const ctx = extractFromHttpHeaders({
      traceparent: '00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01',
    });
    expect(ctx).not.toBeNull();
    expect(ctx!.traceId).toBe('0af7651916cd43dd8448eb211c80319c');
    expect(ctx!.spanId).toBe('b7ad6b7169203331');
  });

  it('extracts tracestate when present', () => {
    const ctx = extractFromHttpHeaders({
      traceparent: '00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01',
      tracestate: 'vendor=test123',
    });
    expect(ctx).not.toBeNull();
    expect(ctx!.tracestate).toEqual({ vendor: 'test123' });
  });

  it('returns null when traceparent is missing', () => {
    expect(extractFromHttpHeaders({})).toBeNull();
  });

  it('returns null when traceparent is empty', () => {
    expect(extractFromHttpHeaders({ traceparent: '' })).toBeNull();
  });

  it('returns null when traceparent is invalid', () => {
    expect(extractFromHttpHeaders({ traceparent: 'invalid' })).toBeNull();
  });

  it('handles missing tracestate gracefully', () => {
    const ctx = extractFromHttpHeaders({
      traceparent: '00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01',
    });
    expect(ctx!.tracestate).toBeUndefined();
  });
});

describe('extractFromHonoHeaders', () => {
  it('extracts from string[] values', () => {
    const ctx = extractFromHonoHeaders({
      traceparent: ['00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01'],
    });
    expect(ctx).not.toBeNull();
    expect(ctx!.traceId).toBe('0af7651916cd43dd8448eb211c80319c');
  });

  it('extracts from single string values', () => {
    const ctx = extractFromHonoHeaders({
      traceparent: '00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01',
    });
    expect(ctx).not.toBeNull();
  });

  it('returns null when header is missing', () => {
    expect(extractFromHonoHeaders({})).toBeNull();
  });

  it('extracts tracestate from array', () => {
    const ctx = extractFromHonoHeaders({
      traceparent: ['00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01'],
      tracestate: ['vendor=test'],
    });
    expect(ctx!.tracestate).toEqual({ vendor: 'test' });
  });
});

describe('injectIntoHttpHeaders', () => {
  it('injects traceparent header', () => {
    const headers = injectIntoHttpHeaders({
      traceId: '0af7651916cd43dd8448eb211c80319c',
      spanId: 'b7ad6b7169203331',
    });
    expect(headers.traceparent).toBe('00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01');
  });

  it('injects tracestate when present', () => {
    const headers = injectIntoHttpHeaders({
      traceId: 'a'.repeat(32),
      spanId: 'b'.repeat(16),
      tracestate: { vendor: 'test', region: 'us' },
    });
    expect(headers.tracestate).toBe('vendor=test,region=us');
  });

  it('preserves existing headers', () => {
    const headers = injectIntoHttpHeaders(
      { traceId: 'a'.repeat(32), spanId: 'b'.repeat(16) },
      { 'content-type': 'application/json' },
    );
    expect(headers['content-type']).toBe('application/json');
    expect(headers.traceparent).toBeTruthy();
  });

  it('does not inject tracestate when empty', () => {
    const headers = injectIntoHttpHeaders({
      traceId: 'a'.repeat(32),
      spanId: 'b'.repeat(16),
      tracestate: {},
    });
    expect(headers.tracestate).toBeUndefined();
  });
});

describe('createEventTraceContext', () => {
  it('creates new trace context for event', () => {
    const ctx = createEventTraceContext('test.event');
    expect(ctx.traceId).toMatch(/^[0-9a-f]{32}$/);
    expect(ctx.spanId).toMatch(/^[0-9a-f]{16}$/);
    expect(ctx.tracestate!['event.type']).toBe('test.event');
  });

  it('inherits parent traceId when provided', () => {
    const parent = {
      traceId: 'abc123def456abc123def456abc123de',
      spanId: 'parent1234567890',
    };
    const ctx = createEventTraceContext('child.event', parent);
    expect(ctx.traceId).toBe(parent.traceId);
    expect(ctx.spanId).not.toBe(parent.spanId);
  });

  it('inherits parent tracestate', () => {
    const parent = {
      traceId: 'a'.repeat(32),
      spanId: 'b'.repeat(16),
      tracestate: { existing: 'value' },
    };
    const ctx = createEventTraceContext('test.event', parent);
    expect(ctx.tracestate!['existing']).toBe('value');
  });
});

describe('extractFromEventData', () => {
  it('extracts context from event data', () => {
    const ctx = extractFromEventData({
      _traceId: 'abc123def456abc123def456abc123de',
      _spanId: 'span1234567890',
      body: 'test',
    });
    expect(ctx).not.toBeNull();
    expect(ctx!.traceId).toBe('abc123def456abc123def456abc123de');
    expect(ctx!.spanId).toBe('span1234567890');
  });

  it('returns null when no trace fields', () => {
    expect(extractFromEventData({ body: 'test' })).toBeNull();
  });

  it('returns null when traceId is not a string', () => {
    expect(extractFromEventData({ _traceId: 123, _spanId: 'abc' })).toBeNull();
  });

  it('returns null when spanId is missing', () => {
    expect(extractFromEventData({ _traceId: 'abc' })).toBeNull();
  });
});

describe('injectIntoEventData', () => {
  it('injects trace context into event data', () => {
    const data = injectIntoEventData(
      { body: 'test', user: '123' },
      { traceId: 'abc', spanId: 'def' },
    );
    expect(data._traceId).toBe('abc');
    expect(data._spanId).toBe('def');
    expect(data.body).toBe('test');
  });

  it('injects tracestate when present', () => {
    const data = injectIntoEventData(
      {},
      { traceId: 'abc', spanId: 'def', tracestate: { vendor: 'x' } },
    );
    expect(data._tracestate).toBe(JSON.stringify({ vendor: 'x' }));
  });

  it('does not mutate original data object', () => {
    const original = { body: 'test' };
    const injected = injectIntoEventData(original, { traceId: 'abc', spanId: 'def' });
    expect(original).not.toHaveProperty('_traceId');
    expect(injected._traceId).toBe('abc');
  });
});

describe('createChildContext', () => {
  it('creates child context with same traceId', () => {
    const parent = { traceId: 'abc123', spanId: 'parent123' };
    const child = createChildContext(parent);
    expect(child.traceId).toBe('abc123');
    expect(child.spanId).not.toBe('parent123');
    expect(child.spanId).toMatch(/^[0-9a-f]{16}$/);
  });

  it('copies tracestate from parent', () => {
    const parent = { traceId: 'abc', spanId: 'def', tracestate: { key: 'val' } };
    const child = createChildContext(parent);
    expect(child.tracestate).toEqual({ key: 'val' });
  });

  it('handles parent without tracestate', () => {
    const child = createChildContext({ traceId: 'abc', spanId: 'def' });
    expect(child.tracestate).toBeUndefined();
  });
});

describe('createFreshContext', () => {
  it('creates new trace context with unique IDs', () => {
    const ctx = createFreshContext();
    expect(ctx.traceId).toMatch(/^[0-9a-f]{32}$/);
    expect(ctx.spanId).toMatch(/^[0-9a-f]{16}$/);
  });

  it('creates unique contexts on subsequent calls', () => {
    const a = createFreshContext();
    const b = createFreshContext();
    expect(a.traceId).not.toBe(b.traceId);
    expect(a.spanId).not.toBe(b.spanId);
  });
});
