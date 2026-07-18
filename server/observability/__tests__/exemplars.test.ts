import { describe, it, expect, beforeEach } from 'bun:test';
import {
  resetExemplars, recordExemplar, getExemplars, getExemplarStats,
  getActiveTraceId, getActiveSpanId, formatExemplarForPrometheus,
} from '../exemplars';

beforeEach(() => {
  resetExemplars();
});

describe('getActiveTraceId / getActiveSpanId', () => {
  it('returns null when no active span', () => {
    expect(getActiveTraceId()).toBeNull();
    expect(getActiveSpanId()).toBeNull();
  });
});

describe('recordExemplar', () => {
  it('records exemplar with no-trace placeholder when no active span', () => {
    const result = recordExemplar('test_metric', 42);
    expect(result.traceId).toBe('no-trace');
    expect(result.value).toBe(42);
    expect(result.timestamp).toBeGreaterThan(0);
  });

  it('returns exemplar data with labels', () => {
    const result = recordExemplar('test_metric', 42, { extra: 'label' });
    expect(result.traceId).toBeDefined();
    expect(result.value).toBe(42);
    expect(result.labels.metric_name).toBe('test_metric');
    expect(result.labels.extra).toBe('label');
    expect(result.timestamp).toBeGreaterThan(0);
  });
});

describe('getExemplars', () => {
  it('returns empty array when no exemplars recorded', () => {
    const exemplars = getExemplars();
    expect(exemplars).toEqual([]);
  });

  it('returns exemplars filtered by metric name', () => {
    recordExemplar('cpu_usage', 50);
    recordExemplar('memory_usage', 1024, { unit: 'MB' });
    recordExemplar('cpu_usage', 75);

    const cpuExemplars = getExemplars({ metricName: 'cpu_usage' });
    expect(cpuExemplars.length).toBeGreaterThanOrEqual(2);
    cpuExemplars.forEach(e => {
      expect(e.labels.metric_name).toBe('cpu_usage');
    });
  });

  it('returns exemplars sorted newest first', () => {
    recordExemplar('metric_a', 1);
    recordExemplar('metric_b', 2);
    recordExemplar('metric_c', 3);

    const all = getExemplars();
    expect(all.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < all.length; i++) {
      expect(all[i - 1].timestamp).toBeGreaterThanOrEqual(all[i].timestamp);
    }
  });

  it('respects limit option', () => {
    recordExemplar('m1', 1);
    recordExemplar('m2', 2);
    recordExemplar('m3', 3);

    const limited = getExemplars({ limit: 2 });
    expect(limited.length).toBeLessThanOrEqual(2);
  });

  it('respects since option', () => {
    recordExemplar('old_metric', 999);

    const recent = getExemplars({ since: Date.now() + 10000 });
    expect(recent.length).toBe(0);
  });
});

describe('getExemplarStats', () => {
  it('returns all zeros when no exemplars', () => {
    const stats = getExemplarStats();
    expect(stats.total).toBe(0);
    expect(stats.uniqueMetrics).toBe(0);
    expect(stats.oldest).toBe(0);
    expect(stats.newest).toBe(0);
  });

  it('counts unique metrics', () => {
    recordExemplar('cpu', 10);
    recordExemplar('cpu', 20);
    recordExemplar('mem', 30);

    const stats = getExemplarStats();
    expect(stats.uniqueMetrics).toBe(2);
  });
});

describe('formatExemplarForPrometheus', () => {
  it('returns empty string when no active trace', () => {
    const result = formatExemplarForPrometheus('http_requests_total', 1, { status: '200' });
    expect(result).toBe('');
  });
});
