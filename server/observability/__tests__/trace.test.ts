import { describe, it, expect } from 'bun:test';

describe('Trace Middleware', () => {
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
