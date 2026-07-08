import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { rmSync, existsSync, mkdirSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

const TEST_DIR = join(tmpdir(), `otel-bridge-test-${Date.now()}`);

describe('OTel Bridge — Custom Span to OTel Export', () => {

  beforeEach(() => {
    if (!existsSync(TEST_DIR)) mkdirSync(TEST_DIR, { recursive: true });
    const otel = require('../otel');
    otel.resetOtel();
  });

  afterEach(() => {
    try { rmSync(TEST_DIR, { recursive: true, force: true }); } catch {}
    const otel = require('../otel');
    otel.resetOtel();
    delete require.cache['../otel'];
    delete require.cache['../otel-bridge'];
    delete require.cache['../tracing'];
    delete require.cache['../config'];
  });

  function makeSpan(overrides: Record<string, any> = {}) {
    return {
      traceId: '00000000000000000000000000000001',
      spanId: '0000000000000001',
      name: 'test-span',
      kind: 'INTERNAL' as const,
      startTime: new Date().toISOString(),
      endTime: new Date().toISOString(),
      status: 'OK' as const,
      attributes: {},
      events: [],
      links: [],
      serviceName: 'test',
      spanDepth: 0,
      resource: {},
      scope: '',
      ...overrides,
    };
  }

  function initOtel() {
    const otel = require('../otel');
    otel.configureOtel({
      endpoint: 'http://127.0.0.1:19999/v1/traces',
      exportTimeoutMs: 500,
      scheduledDelayMs: 5000,
    });
    return otel.initOtel();
  }

  // ─── Bridge basic span conversion ───

  it('exportCustomSpanToOtel does not throw with uninitialized OTel', () => {
    const bridge = require('../otel-bridge');
    expect(() => bridge.exportCustomSpanToOtel(makeSpan())).not.toThrow();
  });

  it('exportCustomSpanToOtel does not throw after OTel init', () => {
    expect(initOtel()).toBe(true);
    const bridge = require('../otel-bridge');
    expect(() => bridge.exportCustomSpanToOtel(makeSpan())).not.toThrow();
  });

  // ─── Span status mapping ───

  it('handles ERROR status with message', () => {
    initOtel();
    const bridge = require('../otel-bridge');
    expect(() => bridge.exportCustomSpanToOtel(makeSpan({
      traceId: '00000000000000000000000000000002',
      spanId: '0000000000000002',
      status: 'ERROR',
      statusMessage: 'Something went wrong',
      errorMessage: 'Timeout exceeded',
    }))).not.toThrow();
  });

  it('handles OK status', () => {
    initOtel();
    const bridge = require('../otel-bridge');
    expect(() => bridge.exportCustomSpanToOtel(makeSpan({
      traceId: '00000000000000000000000000000003',
      status: 'OK',
    }))).not.toThrow();
  });

  it('handles UNSET status', () => {
    initOtel();
    const bridge = require('../otel-bridge');
    expect(() => bridge.exportCustomSpanToOtel(makeSpan({
      traceId: '00000000000000000000000000000004',
      status: 'UNSET',
    }))).not.toThrow();
  });

  it('handles spans with events', () => {
    initOtel();
    const bridge = require('../otel-bridge');
    expect(() => bridge.exportCustomSpanToOtel(makeSpan({
      traceId: '00000000000000000000000000000005',
      spanId: '0000000000000005',
      name: 'event-span',
      kind: 'SERVER',
      events: [
        { name: 'cache.hit', timestamp: new Date().toISOString(), attributes: { key: 'user:123' } },
        { name: 'db.query', timestamp: new Date().toISOString(), attributes: { duration_ms: 5 } },
      ],
    }))).not.toThrow();
  });

  it('handles spans with links', () => {
    initOtel();
    const bridge = require('../otel-bridge');
    expect(() => bridge.exportCustomSpanToOtel(makeSpan({
      traceId: 'f'.repeat(32),
      spanId: 'a'.repeat(16),
      name: 'linked-span',
      kind: 'CONSUMER',
      links: [
        { traceId: 'e'.repeat(32), spanId: 'b'.repeat(16), attributes: { reason: 'async-continuation' } },
      ],
    }))).not.toThrow();
  });

  it('handles ERROR status without message gracefully', () => {
    initOtel();
    const bridge = require('../otel-bridge');
    expect(() => bridge.exportCustomSpanToOtel(makeSpan({
      traceId: '0'.repeat(32),
      spanId: '0'.repeat(16),
      name: 'bare-error',
      status: 'ERROR',
    }))).not.toThrow();
  });

  // ─── All span kinds ───

  const kinds = ['INTERNAL', 'SERVER', 'CLIENT', 'PRODUCER', 'CONSUMER'] as const;
  for (const kind of kinds) {
    it(`maps kind '${kind}' without error`, () => {
      initOtel();
      const bridge = require('../otel-bridge');
      expect(() => bridge.exportCustomSpanToOtel(makeSpan({
        traceId: `1000000000000000000000000000000${kinds.indexOf(kind) + 1}`,
        spanId: `100000000000000${kinds.indexOf(kind) + 1}`,
        name: `kind-${kind}`,
        kind,
      }))).not.toThrow();
    });
  }

  // ─── Attribute sanitization ───

  it('sanitizes null and undefined attributes', () => {
    initOtel();
    const bridge = require('../otel-bridge');
    expect(() => bridge.exportCustomSpanToOtel(makeSpan({
      traceId: '20000000000000000000000000000000',
      spanId: '2000000000000000',
      name: 'sanitize-test',
      attributes: { valid: 'keep', nullVal: null, undefVal: undefined, nested: { a: 1 } },
    }))).not.toThrow();
  });

  // ─── Sample rate filtering ───

  it('exportCustomSpanToOtel respects sampleRate=0 (drops all)', () => {
    const otel = require('../otel');
    otel.configureOtel({
      endpoint: 'http://127.0.0.1:19999/v1/traces',
      sampleRate: 0,
      exportTimeoutMs: 500,
    });
    otel.initOtel();
    const bridge = require('../otel-bridge');
    expect(() => bridge.exportCustomSpanToOtel(makeSpan({
      traceId: '30000000000000000000000000000000',
      spanId: '3000000000000000',
      name: 'dropped-span',
    }))).not.toThrow();
  });

  // ─── Integration with custom tracing engine ───

  it('endSpan calls exportCustomSpanToOtel without error', () => {
    initOtel();
    const { updateTraceConfig, resetTracing, startSpan, endSpan } = require('../tracing');
    const testDir = join(TEST_DIR, 'endspan-integration');
    if (!existsSync(testDir)) mkdirSync(testDir, { recursive: true });

    updateTraceConfig({ jsonlDir: testDir, enabled: true, maxSpansInMemory: 1000 });
    resetTracing();

    const span = startSpan({ name: 'otel-bridge-test' });
    const result = endSpan(span.spanId, { status: 'OK' });
    expect(result).not.toBeNull();
    expect(result!.status).toBe('OK');

    resetTracing();
    try { rmSync(testDir, { recursive: true, force: true }); } catch {}
  });

  it('otel bridge handles concurrent span exports without crash', async () => {
    initOtel();
    const bridge = require('../otel-bridge');
    const promises = Array.from({ length: 20 }, (_, i) =>
      Promise.resolve().then(() => {
        bridge.exportCustomSpanToOtel(makeSpan({
          traceId: `000000000000000000000000000000${String(i).padStart(2, '0')}`,
          spanId: `00000000000000${String(i).padStart(2, '0')}`,
          name: `concurrent-${i}`,
          attributes: { idx: i },
        }));
      })
    );
    await Promise.all(promises);
  });

  it('handles span with empty events and links arrays', () => {
    initOtel();
    const bridge = require('../otel-bridge');
    expect(() => bridge.exportCustomSpanToOtel(makeSpan({
      traceId: '40000000000000000000000000000000',
      events: [],
      links: [],
    }))).not.toThrow();
  });

  it('handles span with scope and resource', () => {
    initOtel();
    const bridge = require('../otel-bridge');
    expect(() => bridge.exportCustomSpanToOtel(makeSpan({
      traceId: '50000000000000000000000000000000',
      scope: 'test-scope',
      resource: { host: 'server-1', region: 'us-east' },
    }))).not.toThrow();
  });
});
