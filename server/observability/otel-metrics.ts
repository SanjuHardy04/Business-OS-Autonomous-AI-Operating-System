import { metrics, Meter } from '@opentelemetry/api';
import { MeterProvider, PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { ATTR_SERVICE_NAME } from '@opentelemetry/semantic-conventions';
import { observabilityConfig } from './config';
import { logger } from './logger';
import { getAgentMetricsRegistry } from './agent-metrics';
import { getPrometheusMetrics } from './metrics';

let meterProvider: MeterProvider | null = null;
let metricReader: PeriodicExportingMetricReader | null = null;
let meter: Meter | null = null;
let exportInterval: ReturnType<typeof setInterval> | null = null;
let initialized = false;

export interface OtelMetricsStatus {
  initialized: boolean;
  running: boolean;
  error?: string;
}

export function getOtelMetricsStatus(): OtelMetricsStatus {
  if (!initialized) return { initialized: false, running: false, error: 'not initialized' };
  return { initialized: true, running: exportInterval !== null };
}

export function resetOtelMetrics(): void {
  if (initialized) {
    stopOtelMetrics();
  }
  meterProvider = null;
  metricReader = null;
  meter = null;
  initialized = false;
}

export function initOtelMetrics(): boolean {
  if (initialized) return true;
  if (!observabilityConfig.OTEL_ENABLED) return false;

  try {
    const resource = resourceFromAttributes({
      [ATTR_SERVICE_NAME]: observabilityConfig.OTEL_SERVICE_NAME,
    });

    const baseUrl = observabilityConfig.OTEL_EXPORTER_OTLP_ENDPOINT || 'http://localhost:4318/v1/traces';
    const metricsUrl = `${baseUrl.replace(/\/v1\/traces$/, '')}/v1/metrics`;
    const exporter = new OTLPMetricExporter({
      url: metricsUrl,
      timeoutMillis: 30_000,
    });

    metricReader = new PeriodicExportingMetricReader({
      exporter,
      exportIntervalMillis: 30_000,
      exportTimeoutMillis: 10_000,
    });

    meterProvider = new MeterProvider({
      resource,
      readers: [metricReader],
    });

    metrics.setGlobalMeterProvider(meterProvider);
    meter = meterProvider.getMeter(observabilityConfig.OTEL_SERVICE_NAME);

    initialized = true;
    logger.info('otel-metrics', 'OTel Metrics initialized', {
      service: observabilityConfig.OTEL_SERVICE_NAME,
      endpoint: observabilityConfig.OTEL_EXPORTER_OTLP_ENDPOINT,
    });
    return true;
  } catch (e: any) {
    logger.error('otel-metrics', 'Failed to initialize OTel Metrics', { error: e.message });
    return false;
  }
}

export function startOtelMetricsExport(intervalMs = 30_000): void {
  if (exportInterval) return;
  if (!initialized) return;

  exportInterval = setInterval(() => {
    exportMetricBatch().catch((e: any) => {
      logger.warn('otel-metrics', 'Periodic metric export failed', { error: e.message });
    });
  }, intervalMs);

  logger.info('otel-metrics', 'OTel Metrics periodic export started', {
    intervalMs,
    endpoint: observabilityConfig.OTEL_EXPORTER_OTLP_ENDPOINT,
  });
}

export function stopOtelMetrics(): void {
  if (exportInterval) {
    clearInterval(exportInterval);
    exportInterval = null;
  }
  if (metricReader) {
    metricReader.shutdown().catch(() => {});
  }
  if (meterProvider) {
    meterProvider.shutdown().catch(() => {});
  }
  initialized = false;
  logger.info('otel-metrics', 'OTel Metrics stopped');
}

async function exportMetricBatch(): Promise<void> {
  if (!meterProvider || !meter) return;
  if (!initialized) return;

  try {
    const counter = meter.createCounter('metric_export_total', {
      description: 'Total number of metric export batches',
    });
    counter.add(1);

    const registry = getAgentMetricsRegistry();
    const agentMetrics = await registry.metrics();
    if (agentMetrics) {
      const lineCount = agentMetrics.split('\n').filter(l => l && !l.startsWith('#')).length;
      const metricCount = meter.createCounter('metric_points_total', {
        description: 'Total number of metric points collected',
      });
      metricCount.add(lineCount);
    }

    const promMetrics = getPrometheusMetrics();
    const promLineCount = promMetrics.split('\n').filter(l => l && !l.startsWith('#')).length;
    if (promLineCount > 0) {
      const subsystemGauge = meter.createGauge('subsystem_metric_count', {
        description: 'Number of subsystem metric points',
      });
      subsystemGauge.record(promLineCount);
    }

    const successGauge = meter.createGauge('metric_export_success', {
      description: 'Metric export success indicator (1=success, 0=failure)',
    });
    successGauge.record(1);
  } catch (e: any) {
    logger.warn('otel-metrics', 'Metric export batch error', { error: e.message });
  }
}

export async function forceExport(): Promise<void> {
  if (!meterProvider || !initialized) return;
  await exportMetricBatch();
}
