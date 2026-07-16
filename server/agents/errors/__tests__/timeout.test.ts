import { describe, test, expect, jest } from 'bun:test';

import {
  isTimeoutError,
  isRetryableError,
  calculateBackoff,
  executeWithTimeout,
  recoverTimeout,
} from '../timeout';

describe('isTimeoutError', () => {
  test('identifies DOMException AbortError', () => {
    const err = new DOMException('The operation was aborted', 'AbortError');
    expect(isTimeoutError(err)).toBe(true);
  });

  test('identifies Error with timeout message', () => {
    expect(isTimeoutError(new Error('Request timed out'))).toBe(true);
    expect(isTimeoutError(new Error('timeout of 120000ms exceeded'))).toBe(true);
    expect(isTimeoutError(new Error('Connection timed out'))).toBe(true);
    expect(isTimeoutError(new Error('TimeoutError'))).toBe(true);
  });

  test('identifies Error with timeout in message lowercased', () => {
    expect(isTimeoutError(new Error('timeout error'))).toBe(true);
  });

  test('returns false for non-timeout errors', () => {
    expect(isTimeoutError(new Error('invalid request'))).toBe(false);
    expect(isTimeoutError(new Error('rate limit exceeded'))).toBe(false);
  });

  test('returns false for null/undefined', () => {
    expect(isTimeoutError(null)).toBe(false);
    expect(isTimeoutError(undefined)).toBe(false);
  });

  test('returns false for non-Error types', () => {
    expect(isTimeoutError('timeout')).toBe(false);
    expect(isTimeoutError(42)).toBe(false);
    expect(isTimeoutError({ message: 'timeout' })).toBe(false);
  });
});

describe('isRetryableError', () => {
  test('429 rate limit is retryable', () => {
    const err = Object.assign(new Error('Too Many Requests'), { status: 429 });
    expect(isRetryableError(err)).toBe(true);
  });

  test('503 service unavailable is retryable', () => {
    const err = Object.assign(new Error('Service Unavailable'), { status: 503 });
    expect(isRetryableError(err)).toBe(true);
  });

  test('502 bad gateway is retryable', () => {
    const err = Object.assign(new Error('Bad Gateway'), { status: 502 });
    expect(isRetryableError(err)).toBe(true);
  });

  test('ECONNRESET is retryable', () => {
    const err = new Error('read ECONNRESET');
    expect(isRetryableError(err)).toBe(true);
  });

  test('ETIMEDOUT is retryable', () => {
    const err = new Error('connect ETIMEDOUT');
    expect(isRetryableError(err)).toBe(true);
  });

  test('DNS resolution failures are retryable', () => {
    const err = new Error('getaddrinfo ENOTFOUND');
    expect(isRetryableError(err)).toBe(true);
    const err2 = new Error('getaddrinfo EAI_AGAIN');
    expect(isRetryableError(err2)).toBe(true);
  });

  test('400 bad request is not retryable', () => {
    const err = Object.assign(new Error('Bad Request'), { status: 400 });
    expect(isRetryableError(err)).toBe(false);
  });

  test('401 unauthorized is not retryable', () => {
    const err = Object.assign(new Error('Unauthorized'), { status: 401 });
    expect(isRetryableError(err)).toBe(false);
  });

  test('403 forbidden is not retryable', () => {
    const err = Object.assign(new Error('Forbidden'), { status: 403 });
    expect(isRetryableError(err)).toBe(false);
  });

  test('404 not found is not retryable', () => {
    const err = Object.assign(new Error('Not Found'), { status: 404 });
    expect(isRetryableError(err)).toBe(false);
  });

  test('timeout errors are retryable', () => {
    expect(isRetryableError(new Error('Request timed out'))).toBe(true);
  });

  test('generic error is not retryable', () => {
    expect(isRetryableError(new Error('something weird happened'))).toBe(false);
  });

  test('null/undefined is not retryable', () => {
    expect(isRetryableError(null)).toBe(false);
    expect(isRetryableError(undefined)).toBe(false);
  });
});

describe('calculateBackoff', () => {
  test('attempt 0 returns approximately baseMs', () => {
    const result = calculateBackoff(0, 1000);
    expect(result).toBeGreaterThanOrEqual(900);
    expect(result).toBeLessThanOrEqual(1250);
  });

  test('attempt 1 returns approximately 2x', () => {
    const result = calculateBackoff(1, 1000);
    expect(result).toBeGreaterThanOrEqual(1900);
    expect(result).toBeLessThanOrEqual(2250);
  });

  test('attempt 3 returns approximately 8x', () => {
    const result = calculateBackoff(3, 1000);
    expect(result).toBeGreaterThanOrEqual(7500);
    expect(result).toBeLessThanOrEqual(8250);
  });

  test('respects maxMs cap', () => {
    const result = calculateBackoff(10, 1000, 5000);
    expect(result).toBeLessThanOrEqual(5250);
  });

  test('includes jitter (non-deterministic)', () => {
    const results = new Set<number>();
    for (let i = 0; i < 20; i++) {
      results.add(calculateBackoff(1, 1000));
    }
    expect(results.size).toBeGreaterThan(1);
  });
});

describe('executeWithTimeout', () => {
  test('resolves with fn result on success', async () => {
    const result = await executeWithTimeout(
      async () => 'hello',
      { timeoutMs: 1000, maxRetries: 1 },
    );
    expect(result).toBe('hello');
  });

  test('retries on timeout error and succeeds', async () => {
    let callCount = 0;
    const result = await executeWithTimeout(
      async () => {
        callCount++;
        if (callCount === 1) throw new Error('Request timed out');
        return 'ok';
      },
      { timeoutMs: 5000, maxRetries: 2, baseDelayMs: 10 },
    );
    expect(result).toBe('ok');
    expect(callCount).toBe(2);
  });

  test('retries on retryable error and succeeds', async () => {
    let callCount = 0;
    const result = await executeWithTimeout(
      async () => {
        callCount++;
        if (callCount <= 2) {
          throw Object.assign(new Error('Too Many Requests'), { status: 429 });
        }
        return 'ok';
      },
      { timeoutMs: 5000, maxRetries: 3, baseDelayMs: 10 },
    );
    expect(result).toBe('ok');
    expect(callCount).toBe(3);
  });

  test('throws after exhausting retries', async () => {
    const fn = async () => { throw new Error('Request timed out'); };
    expect(
      executeWithTimeout(fn, { timeoutMs: 1000, maxRetries: 2, baseDelayMs: 10 }),
    ).rejects.toThrow();
  });

  test('does not retry non-retryable errors', async () => {
    let callCount = 0;
    const fn = async () => {
      callCount++;
      throw Object.assign(new Error('Bad Request'), { status: 400 });
    };
    expect(
      executeWithTimeout(fn, { timeoutMs: 5000, maxRetries: 3, baseDelayMs: 10 }),
    ).rejects.toThrow('Bad Request');
    expect(callCount).toBe(1);
  });

  test('uses default options when not provided', async () => {
    const result = await executeWithTimeout(async () => 42);
    expect(result).toBe(42);
  });

  test('single retry option works', async () => {
    let callCount = 0;
    const fn = async () => {
      callCount++;
      if (callCount === 1) throw new Error('timeout');
      return 'ok';
    };
    const result = await executeWithTimeout(fn, { maxRetries: 1, baseDelayMs: 10 });
    expect(result).toBe('ok');
    expect(callCount).toBe(2);
  });
});

describe('recoverTimeout', () => {
  test('returns success with result on first attempt', async () => {
    const result = await recoverTimeout(async () => 'data');
    expect(result.fixed).toBe(true);
    expect(result.result).toBe('data');
    expect(result.attemptCount).toBe(0);
    expect(result.totalTimeMs).toBeGreaterThanOrEqual(0);
  });

  test('recovers after transient failures', async () => {
    let callCount = 0;
    const result = await recoverTimeout(async () => {
      callCount++;
      if (callCount <= 2) throw Object.assign(new Error('Service Unavailable'), { status: 503 });
      return 'recovered';
    }, { maxRetries: 3, baseDelayMs: 10 });
    expect(result.fixed).toBe(true);
    expect(result.result).toBe('recovered');
    expect(result.attemptCount).toBe(2);
  });

  test('returns corrective prompt after exhausting retries', async () => {
    const result = await recoverTimeout(async () => {
      throw new Error('Request timed out');
    }, { maxRetries: 2, baseDelayMs: 10 });
    expect(result.fixed).toBe(false);
    expect(result.correctivePrompt).toBeTruthy();
    expect(result.attemptCount).toBe(3);
    expect(result.lastError).toBeTruthy();
  });

  test('does not retry non-retryable error', async () => {
    const result = await recoverTimeout(async () => {
      throw Object.assign(new Error('Forbidden'), { status: 403 });
    }, { maxRetries: 3, baseDelayMs: 10 });
    expect(result.fixed).toBe(false);
    expect(result.attemptCount).toBe(0);
    expect(result.correctivePrompt).toContain('non-retryable');
  });

  test('non-retryable error includes status in prompt', async () => {
    const result = await recoverTimeout(async () => {
      throw Object.assign(new Error('Not Found'), { status: 404 });
    }, { maxRetries: 2, baseDelayMs: 10 });
    expect(result.correctivePrompt).toContain('404');
  });
});
