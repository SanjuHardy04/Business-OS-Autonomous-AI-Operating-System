import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import {
  initOtelMetrics, resetOtelMetrics, getOtelMetricsStatus,
  startOtelMetricsExport, stopOtelMetrics, forceExport,
} from '../otel-metrics';
import { observabilityConfig } from '../config';

beforeEach(() => {
  resetOtelMetrics();
});

afterEach(() => {
  stopOtelMetrics();
  resetOtelMetrics();
});

describe('initOtelMetrics', () => {
  it('returns false when OTEL_ENABLED is false', () => {
    const orig = observabilityConfig.OTEL_ENABLED;
    (observabilityConfig as any).OTEL_ENABLED = false;
    try {
      const result = initOtelMetrics();
      expect(result).toBe(false);
    } finally {
      (observabilityConfig as any).OTEL_ENABLED = orig;
    }
  });

  it('initializes successfully when OTel is enabled', () => {
    const orig = observabilityConfig.OTEL_ENABLED;
    (observabilityConfig as any).OTEL_ENABLED = true;
    try {
      const result = initOtelMetrics();
      expect(result).toBe(true);
    } finally {
      (observabilityConfig as any).OTEL_ENABLED = orig;
    }
  });

  it('is idempotent — calling init twice returns true', () => {
    const orig = observabilityConfig.OTEL_ENABLED;
    (observabilityConfig as any).OTEL_ENABLED = true;
    try {
      initOtelMetrics();
      const result = initOtelMetrics();
      expect(result).toBe(true);
    } finally {
      (observabilityConfig as any).OTEL_ENABLED = orig;
    }
  });

  it('handles empty exporter URL by using default', () => {
    const orig = observabilityConfig.OTEL_ENABLED;
    const origUrl = observabilityConfig.OTEL_EXPORTER_OTLP_ENDPOINT;
    (observabilityConfig as any).OTEL_ENABLED = true;
    (observabilityConfig as any).OTEL_EXPORTER_OTLP_ENDPOINT = '';
    try {
      const result = initOtelMetrics();
      expect(result).toBe(true);
    } finally {
      (observabilityConfig as any).OTEL_ENABLED = orig;
      (observabilityConfig as any).OTEL_EXPORTER_OTLP_ENDPOINT = origUrl;
    }
  });
});

describe('getOtelMetricsStatus', () => {
  it('returns not-initialized when not initialized', () => {
    const status = getOtelMetricsStatus();
    expect(status.initialized).toBe(false);
    expect(status.error).toBe('not initialized');
  });

  it('returns running false after init without start', () => {
    const orig = observabilityConfig.OTEL_ENABLED;
    (observabilityConfig as any).OTEL_ENABLED = true;
    try {
      initOtelMetrics();
      const status = getOtelMetricsStatus();
      expect(status.initialized).toBe(true);
      expect(status.running).toBe(false);
    } finally {
      (observabilityConfig as any).OTEL_ENABLED = orig;
    }
  });

  it('returns running true after start', () => {
    const orig = observabilityConfig.OTEL_ENABLED;
    (observabilityConfig as any).OTEL_ENABLED = true;
    try {
      initOtelMetrics();
      startOtelMetricsExport(60000);
      const status = getOtelMetricsStatus();
      expect(status.initialized).toBe(true);
      expect(status.running).toBe(true);
    } finally {
      (observabilityConfig as any).OTEL_ENABLED = orig;
    }
  });
});

describe('startOtelMetricsExport / stopOtelMetrics', () => {
  it('starts and stops export interval', () => {
    const orig = observabilityConfig.OTEL_ENABLED;
    (observabilityConfig as any).OTEL_ENABLED = true;
    try {
      initOtelMetrics();
      startOtelMetricsExport(60000);
      expect(getOtelMetricsStatus().running).toBe(true);
      stopOtelMetrics();
      expect(getOtelMetricsStatus().initialized).toBe(false);
    } finally {
      (observabilityConfig as any).OTEL_ENABLED = orig;
    }
  });

  it('starting twice is idempotent', () => {
    const orig = observabilityConfig.OTEL_ENABLED;
    (observabilityConfig as any).OTEL_ENABLED = true;
    try {
      initOtelMetrics();
      startOtelMetricsExport(60000);
      startOtelMetricsExport(60000);
      expect(getOtelMetricsStatus().running).toBe(true);
    } finally {
      (observabilityConfig as any).OTEL_ENABLED = orig;
    }
  });

  it('stop is idempotent', () => {
    stopOtelMetrics();
    stopOtelMetrics();
    expect(getOtelMetricsStatus().initialized).toBe(false);
  });

  it('start does nothing when not initialized', () => {
    resetOtelMetrics();
    startOtelMetricsExport(60000);
    expect(getOtelMetricsStatus().initialized).toBe(false);
  });
});

describe('forceExport', () => {
  it('does not throw when not initialized', async () => {
    await forceExport();
    expect(true).toBe(true);
  });

  it('completes successfully when initialized', async () => {
    const orig = observabilityConfig.OTEL_ENABLED;
    (observabilityConfig as any).OTEL_ENABLED = true;
    try {
      initOtelMetrics();
      await forceExport();
      expect(true).toBe(true);
    } finally {
      (observabilityConfig as any).OTEL_ENABLED = orig;
    }
  });
});
