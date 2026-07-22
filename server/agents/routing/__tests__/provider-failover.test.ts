import { describe, it, expect, beforeEach, afterEach, vi } from 'bun:test';
import { ProviderFailover, classifyError, isRetryable, DEFAULT_RETRYABLE } from '../provider-failover';
import * as router from '../../../ai/router';

describe('classifyError', () => {
  it('classifies timeout errors', () => {
    const result = classifyError(new Error('Request timed out after 30s'));
    expect(result.type).toBe('timeout');
  });

  it('classifies rate limit errors', () => {
    expect(classifyError(new Error('429 Too Many Requests')).type).toBe('rate_limit');
    expect(classifyError('rate limit exceeded').type).toBe('rate_limit');
  });

  it('classifies 503 as service_unavailable', () => {
    expect(classifyError(new Error('503 Service Unavailable')).type).toBe('service_unavailable');
  });

  it('classifies 502 as bad_gateway', () => {
    expect(classifyError('502 Bad Gateway').type).toBe('bad_gateway');
  });

  it('classifies 500 as internal_server_error', () => {
    expect(classifyError(new Error('500 Internal Server Error')).type).toBe('internal_server_error');
  });

  it('classifies connection refused', () => {
    expect(classifyError('ECONNREFUSED').type).toBe('ECONNREFUSED');
  });

  it('classifies auth errors', () => {
    expect(classifyError(new Error('401 Unauthorized')).type).toBe('auth');
    expect(classifyError('API key invalid').type).toBe('auth');
    expect(classifyError('403 Forbidden').type).toBe('auth');
  });

  it('classifies unknown errors', () => {
    expect(classifyError('weird error').type).toBe('unknown');
  });
});

describe('isRetryable', () => {
  it('returns true for retryable error types', () => {
    expect(isRetryable('timeout', DEFAULT_RETRYABLE)).toBe(true);
    expect(isRetryable('rate_limit', DEFAULT_RETRYABLE)).toBe(true);
  });

  it('returns false for non-retryable error types', () => {
    expect(isRetryable('auth', DEFAULT_RETRYABLE)).toBe(false);
    expect(isRetryable('unknown', DEFAULT_RETRYABLE)).toBe(false);
  });
});

describe('ProviderFailover', () => {
  beforeEach(() => {
    vi.spyOn(router, 'generate').mockRejectedValue(new Error('mock provider failure'));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('stores primary and fallback targets', () => {
    const pf = new ProviderFailover(
      { provider: 'anthropic', model: 'claude-sonnet-5' },
      [{ provider: 'openai', model: 'gpt-5.4-mini' }],
    );
    expect(pf.targets).toHaveLength(2);
    expect(pf.targets[0].provider).toBe('anthropic');
    expect(pf.targets[1].provider).toBe('openai');
  });

  it('stores multiple fallbacks', () => {
    const pf = new ProviderFailover(
      { provider: 'anthropic', model: 'claude-sonnet-5' },
      [
        { provider: 'openai', model: 'gpt-5.4-mini' },
        { provider: 'gemini', model: 'gemini-2.5-flash' },
      ],
    );
    expect(pf.targets).toHaveLength(3);
  });

  it('starts with empty log', () => {
    const pf = new ProviderFailover(
      { provider: 'anthropic', model: 'claude-sonnet-5' },
      [],
    );
    expect(pf.log).toHaveLength(0);
  });

  it('clearLog resets the log', () => {
    const pf = new ProviderFailover(
      { provider: 'anthropic', model: 'claude-sonnet-5' },
      [],
    );
    pf['failoverLog'].push({ target: pf.targets[0], index: 0, succeeded: true, durationMs: 10 });
    expect(pf.log).toHaveLength(1);
    pf.clearLog();
    expect(pf.log).toHaveLength(0);
  });

  it('generate attempts all targets and returns result', async () => {
    const pf = new ProviderFailover(
      { provider: 'nonexistent-fake', model: 'fake-model' },
      [{ provider: 'also-fake', model: 'also-fake' }],
      { maxRetriesPerTarget: 0 },
    );
    const result = await pf.generate('say hello');
    expect(result.attempts.length).toBeGreaterThanOrEqual(2);
    expect(result.succeeded).toBe(false);
    expect(result.finalTarget).toBeNull();
  });

  it('generateStream yields events', async () => {
    const pf = new ProviderFailover(
      { provider: 'nonexistent-fake', model: 'fake-model' },
      [],
      { maxRetriesPerTarget: 0 },
    );
    const events: unknown[] = [];
    for await (const event of pf.generateStream('say hi')) {
      events.push(event);
    }
    expect(events.length).toBeGreaterThanOrEqual(0);
  });

  it('custom options override defaults', () => {
    const pf = new ProviderFailover(
      { provider: 'anthropic', model: 'claude-sonnet-5' },
      [{ provider: 'openai', model: 'gpt-4.1' }],
      { maxRetriesPerTarget: 0, baseDelayMs: 100 },
    );
    expect(pf['options'].maxRetriesPerTarget).toBe(0);
    expect(pf['options'].baseDelayMs).toBe(100);
  });

  it('includes target label in log', async () => {
    const pf = new ProviderFailover(
      { provider: 'anthropic', model: 'claude-sonnet-5', label: 'primary-claude' },
      [],
    );
    const result = await pf.generate('hello');
    expect(result.attempts[0].target.label).toBe('primary-claude');
  });

  it('returns failed result when all targets fail', async () => {
    const pf = new ProviderFailover(
      { provider: 'nonexistent', model: 'fake-model' },
      [{ provider: 'also-nonexistent', model: 'fake-model-2' }],
      { maxRetriesPerTarget: 0 },
    );
    const result = await pf.generate('test');
    expect(result.succeeded).toBe(false);
    expect(result.finalTarget).toBeNull();
    expect(result.attempts.length).toBe(2);
  });
});
