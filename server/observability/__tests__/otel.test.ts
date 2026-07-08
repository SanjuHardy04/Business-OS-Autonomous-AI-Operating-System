import { describe, it, expect, beforeEach, afterEach } from 'bun:test';

describe('OTel SDK — OpenTelemetry Integration', () => {

  beforeEach(() => {
    const otel = require('../otel');
    otel.resetOtel();
  });

  afterEach(() => {
    const otel = require('../otel');
    otel.resetOtel();
    delete require.cache['../otel'];
    delete require.cache['../otel-bridge'];
  });

  // ─── Init / Config ───

  it('initOtel returns true when enabled with default config', () => {
    const otel = require('../otel');
    const ok = otel.initOtel();
    expect(ok).toBe(true);
    expect(otel.isOtelInitialized()).toBe(true);
  });

  it('configureOtel sets custom endpoint and service name', () => {
    const otel = require('../otel');
    const cfg = otel.configureOtel({
      endpoint: 'http://jaeger:4318/v1/traces',
      serviceName: 'aethos-worker',
      sampleRate: 0.5,
    });
    expect(cfg.endpoint).toBe('http://jaeger:4318/v1/traces');
    expect(cfg.serviceName).toBe('aethos-worker');
    expect(cfg.sampleRate).toBe(0.5);
  });

  it('getOtelConfig returns current config', () => {
    const otel = require('../otel');
    otel.configureOtel({ endpoint: 'http://custom:4318/v1/traces' });
    const cfg = otel.getOtelConfig();
    expect(cfg.endpoint).toBe('http://custom:4318/v1/traces');
  });

  it('initOtel returns false when disabled', () => {
    const otel = require('../otel');
    otel.configureOtel({ enabled: false });
    const ok = otel.initOtel();
    expect(ok).toBe(false);
    expect(otel.isOtelInitialized()).toBe(false);
  });

  it('initOtel does not crash with unreachable endpoint', () => {
    const otel = require('../otel');
    otel.configureOtel({
      endpoint: 'http://127.0.0.1:19999/v1/traces',
      exportTimeoutMs: 500,
    });
    // Should not throw even though endpoint is unreachable
    const ok = otel.initOtel();
    expect(ok).toBe(true);
    expect(otel.isOtelInitialized()).toBe(true);
  });

  it('double init returns true without error', () => {
    const otel = require('../otel');
    expect(otel.initOtel()).toBe(true);
    expect(otel.initOtel()).toBe(true);
  });

  it('shutdownOtel stops the provider', async () => {
    const otel = require('../otel');
    otel.initOtel();
    expect(otel.isOtelInitialized()).toBe(true);
    await otel.shutdownOtel();
    expect(otel.isOtelInitialized()).toBe(false);
  });

  it('double shutdown does not throw', async () => {
    const otel = require('../otel');
    otel.initOtel();
    await otel.shutdownOtel();
    await otel.shutdownOtel();
  });

  it('getOtelTracer returns null before init', () => {
    const otel = require('../otel');
    expect(otel.getOtelTracer()).toBeNull();
  });

  it('getOtelTracer returns null after shutdown', async () => {
    const otel = require('../otel');
    otel.initOtel();
    expect(otel.getOtelTracer()).not.toBeNull();
    await otel.shutdownOtel();
    expect(otel.getOtelTracer()).toBeNull();
  });

  // ─── Sample rate config ───

  it('configureOtel preserves defaults for partial overrides', () => {
    const otel = require('../otel');
    otel.configureOtel({ endpoint: 'http://partial:4318' });
    const cfg = otel.getOtelConfig();
    expect(cfg.endpoint).toBe('http://partial:4318');
    expect(cfg.serviceName).toBe('aethos-api');
    expect(cfg.sampleRate).toBe(1);
  });

  it('configureOtel handles zero sample rate', () => {
    const otel = require('../otel');
    const cfg = otel.configureOtel({ sampleRate: 0 });
    expect(cfg.sampleRate).toBe(0);
  });

  // ─── Span creation through OTel API ───

  it('creates and ends a span without error', () => {
    const otel = require('../otel');
    otel.initOtel();
    const tracer = otel.getOtelTracer()!;
    const span = tracer.startSpan('manual-test', {
      attributes: { test: 'value', count: 42 },
    });
    span.setAttribute('after_start', true);
    span.addEvent('test-event', { detail: 'something' });
    span.end();
  });

  it('propagation.extract creates context from traceparent', () => {
    const { propagation, context } = require('../otel');
    const ctx = propagation.extract(context.active(), {
      traceparent: '00-0af7651916cd43dd8448eb211c80319c-b9c7c989f97918e1-01',
    });
    expect(ctx).not.toBeNull();
  });

  it('resetOtel restores defaults', () => {
    const otel = require('../otel');
    otel.configureOtel({ serviceName: 'custom-name', sampleRate: 0.3 });
    otel.resetOtel();
    const cfg = otel.getOtelConfig();
    expect(cfg.serviceName).toBe('aethos-api');
    expect(cfg.sampleRate).toBe(1);
  });

  it('resetOtel shuts down if initialized', async () => {
    const otel = require('../otel');
    otel.initOtel();
    expect(otel.isOtelInitialized()).toBe(true);
    otel.resetOtel();
    expect(otel.isOtelInitialized()).toBe(false);
  });
});
