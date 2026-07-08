import { trace, context, propagation, SpanKind, SpanStatusCode, TraceFlags } from '@opentelemetry/api';
import { BasicTracerProvider, BatchSpanProcessor } from '@opentelemetry/sdk-trace-base';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { ATTR_SERVICE_NAME } from '@opentelemetry/semantic-conventions';

let provider: BasicTracerProvider | null = null;
let processor: BatchSpanProcessor | null = null;
let initialized = false;

const TAG = 'OTEL';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  console.error(`[${ts}] [${TAG}] [${level}] ${msg}${extraStr}`);
}

export interface OtelConfig {
  enabled: boolean;
  endpoint: string;
  serviceName: string;
  sampleRate: number;
  exportTimeoutMs: number;
  scheduledDelayMs: number;
  maxExportBatchSize: number;
  maxQueueSize: number;
}

const DEFAULT_CONFIG: OtelConfig = {
  enabled: true,
  endpoint: 'http://localhost:4318/v1/traces',
  serviceName: 'aethos-api',
  sampleRate: 1,
  exportTimeoutMs: 30_000,
  scheduledDelayMs: 5_000,
  maxExportBatchSize: 512,
  maxQueueSize: 2048,
};

let config: OtelConfig = { ...DEFAULT_CONFIG };

export function configureOtel(overrides: Partial<OtelConfig>): OtelConfig {
  config = { ...config, ...overrides };
  return { ...config };
}

export function getOtelConfig(): OtelConfig {
  return { ...config };
}

export function resetOtel(): void {
  if (initialized) {
    shutdownOtel();
  }
  config = { ...DEFAULT_CONFIG };
  initialized = false;
}

export function initOtel(): boolean {
  if (initialized) return true;
  if (!config.enabled) {
    log('INFO', 'OTel disabled via config');
    return false;
  }

  try {
    const exporter = new OTLPTraceExporter({
      url: config.endpoint,
      timeoutMillis: Math.max(config.exportTimeoutMs, 500),
    });

    processor = new BatchSpanProcessor(exporter, {
      maxExportBatchSize: config.maxExportBatchSize,
      scheduledDelayMillis: config.scheduledDelayMs,
      exportTimeoutMillis: config.exportTimeoutMs,
      maxQueueSize: config.maxQueueSize,
    });

    const resource = resourceFromAttributes({
      [ATTR_SERVICE_NAME]: config.serviceName,
    });

    provider = new BasicTracerProvider({
      resource,
      spanProcessors: [processor],
    });

    trace.setGlobalTracerProvider(provider);
    initialized = true;

    log('INFO', 'OTel SDK initialized', {
      endpoint: config.endpoint,
      serviceName: config.serviceName,
      sampleRate: config.sampleRate,
    });

    return true;
  } catch (e: any) {
    log('ERROR', 'OTel SDK init failed', { error: e?.message });
    return false;
  }
}

export async function shutdownOtel(): Promise<void> {
  if (!initialized || !provider) return;
  try {
    await provider.shutdown();
    log('INFO', 'OTel SDK shut down');
  } catch (e: any) {
    log('WARN', 'OTel shutdown completed with exporter warning', { error: e?.message });
  }
  initialized = false;
}

export function getOtelTracer() {
  if (!initialized) return null;
  return trace.getTracer(config.serviceName);
}

export function isOtelInitialized(): boolean {
  return initialized;
}

export { propagation, context, SpanKind, SpanStatusCode, TraceFlags };
