import { describe, it, expect } from 'bun:test';

describe('Error Classifier', () => {
  it('classifies a system error correctly', () => {
    const { classifyError } = require('../error-classifier');
    const result = classifyError(new Error('ENOENT: no such file or directory'), 'fs');
    expect(result.type).toBe('system_error');
    expect(result.severity).toBe('critical');
  });

  it('classifies a security event', () => {
    const { classifyError } = require('../error-classifier');
    const result = classifyError(new Error('Failed login attempt detected'), 'auth');
    expect(result.type).toBe('security_event');
    expect(result.severity).toBe('critical');
  });

  it('classifies a hallucination', () => {
    const { classifyError } = require('../error-classifier');
    const result = classifyError(new Error('Hallucination detected: confidence below 0.3'), 'hallucination');
    expect(result.type).toBe('hallucination');
    expect(result.severity).toBe('warning');
  });

  it('classifies a policy block', () => {
    const { classifyError } = require('../error-classifier');
    const result = classifyError(new Error('Policy blocked: pol-seed-054 denied output'), 'policy');
    expect(result.type).toBe('policy_block');
    expect(result.severity).toBe('warning');
  });

  it('classifies a timeout', () => {
    const { classifyError } = require('../error-classifier');
    const result = classifyError(new Error('Memory read timed out after 10s'), 'memory');
    expect(result.type).toBe('timeout');
    expect(result.severity).toBe('warning');
  });

  it('classifies rate limited', () => {
    const { classifyError } = require('../error-classifier');
    const result = classifyError(new Error('Rate limit exceeded: 429 Too Many Requests'), 'api');
    expect(result.type).toBe('rate_limited');
    expect(result.severity).toBe('info');
  });

  it('classifies validation error', () => {
    const { classifyError } = require('../error-classifier');
    const result = classifyError(new Error('Validation failed: invalid input format'), 'api');
    expect(result.type).toBe('validation_error');
    expect(result.severity).toBe('info');
  });

  it('classifies model error', () => {
    const { classifyError } = require('../error-classifier');
    const result = classifyError(new Error('Model error: 5xx from provider'), 'router');
    expect(result.type).toBe('model_error');
    expect(result.severity).toBe('warning');
  });

  it('classifies unknown errors as unknown type', () => {
    const { classifyError } = require('../error-classifier');
    const result = classifyError(new Error('Some random unexpected error'), 'generic');
    expect(result.type).toBe('unknown');
    expect(result.severity).toBe('info');
  });

  it('classifies string errors', () => {
    const { classifyError } = require('../error-classifier');
    const result = classifyError('timeout reading from memory store', 'memory');
    expect(result.type).toBe('timeout');
  });

  it('classifies object errors with type field', () => {
    const { classifyError } = require('../error-classifier');
    const result = classifyError({ type: 'system_error', message: 'disk full' }, 'fs');
    expect(result.type).toBe('system_error');
  });

  it('preserves raw type for unknown errors', () => {
    const { classifyError } = require('../error-classifier');
    const result = classifyError(new TypeError('weird error'), 'generic');
    expect(result.data.rawType).toBeDefined();
  });

  it('publishes security_event to event bus', () => {
    const { shouldPublishToEventBus } = require('../error-classifier');
    expect(shouldPublishToEventBus('security_event')).toBe(true);
    expect(shouldPublishToEventBus('policy_block')).toBe(true);
    expect(shouldPublishToEventBus('hallucination')).toBe(true);
    expect(shouldPublishToEventBus('system_error')).toBe(true);
    expect(shouldPublishToEventBus('timeout')).toBe(false);
    expect(shouldPublishToEventBus('validation_error')).toBe(false);
  });

  it('handles null/undefined errors without crash', () => {
    const { classifyError } = require('../error-classifier');
    const resultNull = classifyError(null, 'test');
    expect(resultNull).toBeDefined();
    expect(resultNull.type).toBe('unknown');

    const resultUndef = classifyError(undefined, 'test');
    expect(resultUndef).toBeDefined();
  });
});
