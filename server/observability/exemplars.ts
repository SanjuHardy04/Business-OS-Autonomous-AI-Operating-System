import { trace, context } from '@opentelemetry/api';
import { logger } from './logger';

export interface ExemplarData {
  traceId: string;
  spanId: string;
  value: number;
  timestamp: number;
  labels: Record<string, string>;
}

let exemplarStore: ExemplarData[] = [];
const MAX_EXEMPLARS = 1000;
const EXEMPLAR_TTL_MS = 5 * 60 * 1000;

export function resetExemplars(): void {
  exemplarStore = [];
}

export function getActiveTraceId(): string | null {
  const span = trace.getSpan(context.active());
  if (!span) return null;
  const spanContext = span.spanContext();
  return spanContext.traceId;
}

export function getActiveSpanId(): string | null {
  const span = trace.getSpan(context.active());
  if (!span) return null;
  return span.spanContext().spanId;
}

export function recordExemplar(
  metricName: string,
  value: number,
  extraLabels?: Record<string, string>,
): ExemplarData {
  const traceId = getActiveTraceId();

  const data: ExemplarData = {
    traceId: traceId || 'no-trace',
    spanId: traceId ? (getActiveSpanId() || '') : '',
    value,
    timestamp: Date.now(),
    labels: { metric_name: metricName, ...extraLabels },
  };

  exemplarStore.push(data);

  if (exemplarStore.length > MAX_EXEMPLARS) {
    const removed = exemplarStore.splice(0, exemplarStore.length - MAX_EXEMPLARS);
    const oldLabels = removed.map(e => e.labels.metric_name);
    logger.warn('exemplars', `Exemplar store pruned`, { removedCount: removed.length, metrics: [...new Set(oldLabels)].slice(0, 5) });
  }

  return data;
}

export function getExemplars(options?: {
  metricName?: string;
  since?: number;
  limit?: number;
}): ExemplarData[] {
  let filtered = exemplarStore;

  if (options?.metricName) {
    filtered = filtered.filter(e => e.labels.metric_name === options.metricName);
  }

  if (options?.since) {
    filtered = filtered.filter(e => e.timestamp >= options.since!);
  }

  const cutoff = Date.now() - EXEMPLAR_TTL_MS;
  filtered = filtered.filter(e => e.timestamp >= cutoff);

  filtered.sort((a, b) => b.timestamp - a.timestamp);

  return filtered.slice(0, options?.limit || 20);
}

export function getExemplarStats(): {
  total: number;
  uniqueMetrics: number;
  oldest: number;
  newest: number;
} {
  const cutoff = Date.now() - EXEMPLAR_TTL_MS;
  const active = exemplarStore.filter(e => e.timestamp >= cutoff);
  const uniqueMetrics = new Set(active.map(e => e.labels.metric_name));
  const timestamps = active.map(e => e.timestamp);

  return {
    total: active.length,
    uniqueMetrics: uniqueMetrics.size,
    oldest: timestamps.length > 0 ? Math.min(...timestamps) : 0,
    newest: timestamps.length > 0 ? Math.max(...timestamps) : 0,
  };
}

export function formatExemplarForPrometheus(metricName: string, value: number, labels?: Record<string, string>): string {
  const traceId = getActiveTraceId();
  if (!traceId) return '';

  const labelStr = labels
    ? Object.entries(labels).map(([k, v]) => `${k}="${v}"`).join(',')
    : '';

  const exemplarLabels = [`trace_id="${traceId}"`, labelStr].filter(Boolean).join(',');

  return `${metricName}${labelStr ? '{' + labelStr + '}' : ''} ${value} # {${exemplarLabels}} ${Date.now()}`;
}
