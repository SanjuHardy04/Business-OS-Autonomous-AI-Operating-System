import { describe, test, expect } from 'bun:test';

import {
  classifyProviderError,
  executeProviderChain,
} from '../provider-fallback';

describe('classifyProviderError', () => {
  test('classifies timeout as transient', () => {
    expect(classifyProviderError(new Error('Request timed out'))).toBe('transient');
    expect(classifyProviderError(new Error('timeout of 120000ms exceeded'))).toBe('transient');
  });

  test('classifies AbortError as transient', () => {
    const err = new DOMException('The operation was aborted', 'AbortError');
    expect(classifyProviderError(err)).toBe('transient');
  });

  test('classifies 429 as transient', () => {
    const err = Object.assign(new Error('Too Many Requests'), { status: 429 });
    expect(classifyProviderError(err)).toBe('transient');
  });

  test('classifies 502/503/504 as transient', () => {
    expect(classifyProviderError(Object.assign(new Error('Bad Gateway'), { status: 502 }))).toBe('transient');
    expect(classifyProviderError(Object.assign(new Error('Service Unavailable'), { status: 503 }))).toBe('transient');
    expect(classifyProviderError(Object.assign(new Error('Gateway Timeout'), { status: 504 }))).toBe('transient');
  });

  test('classifies network errors as transient', () => {
    expect(classifyProviderError(new Error('read ECONNRESET'))).toBe('transient');
    expect(classifyProviderError(new Error('connect ETIMEDOUT'))).toBe('transient');
    expect(classifyProviderError(new Error('getaddrinfo ENOTFOUND'))).toBe('transient');
  });

  test('classifies 401/403 as auth', () => {
    expect(classifyProviderError(Object.assign(new Error('Unauthorized'), { status: 401 }))).toBe('auth');
    expect(classifyProviderError(Object.assign(new Error('Forbidden'), { status: 403 }))).toBe('auth');
    expect(classifyProviderError(new Error('Invalid API key'))).toBe('auth');
    expect(classifyProviderError(new Error('Permission denied'))).toBe('auth');
  });

  test('classifies 400/404/500 as fatal', () => {
    expect(classifyProviderError(Object.assign(new Error('Bad Request'), { status: 400 }))).toBe('fatal');
    expect(classifyProviderError(Object.assign(new Error('Not Found'), { status: 404 }))).toBe('fatal');
    expect(classifyProviderError(Object.assign(new Error('Internal Error'), { status: 500 }))).toBe('fatal');
  });

  test('classifies generic errors as fatal', () => {
    expect(classifyProviderError(new Error('Something went wrong'))).toBe('fatal');
  });

  test('classifies null/undefined as fatal', () => {
    expect(classifyProviderError(null)).toBe('fatal');
    expect(classifyProviderError(undefined)).toBe('fatal');
  });
});

describe('executeProviderChain', () => {
  test('returns first successful provider result', async () => {
    const result = await executeProviderChain([
      { name: 'provider-a', execute: async () => 'from-a' },
    ]);
    expect(result.succeeded).toBe(true);
    expect(result.result).toBe('from-a');
    expect(result.provider).toBe('provider-a');
    expect(result.attempts).toHaveLength(1);
    expect(result.totalTimeMs).toBeGreaterThanOrEqual(0);
  });

  test('falls through to next provider on transient error', async () => {
    let aCalls = 0;
    const result = await executeProviderChain([
      {
        name: 'provider-a',
        execute: async () => {
          aCalls++;
          throw Object.assign(new Error('Service Unavailable'), { status: 503 });
        },
      },
      { name: 'provider-b', execute: async () => 'from-b' },
    ], { maxRetriesPerProvider: 0, baseDelayMs: 10 });
    expect(result.succeeded).toBe(true);
    expect(result.result).toBe('from-b');
    expect(result.provider).toBe('provider-b');
    expect(aCalls).toBe(1);
  });

  test('retries same provider on transient before falling through', async () => {
    let aCalls = 0;
    const result = await executeProviderChain([
      {
        name: 'provider-a',
        execute: async () => {
          aCalls++;
          if (aCalls < 3) throw new Error('Request timed out');
          return 'from-a-after-retry';
        },
      },
      { name: 'provider-b', execute: async () => 'from-b' },
    ], { maxRetriesPerProvider: 2, baseDelayMs: 10 });
    expect(result.succeeded).toBe(true);
    expect(result.result).toBe('from-a-after-retry');
    expect(result.provider).toBe('provider-a');
    expect(aCalls).toBe(3);
  });

  test('skips to next provider immediately on auth error', async () => {
    const result = await executeProviderChain([
      { name: 'provider-a', execute: async () => { throw Object.assign(new Error('Unauthorized'), { status: 401 }); } },
      { name: 'provider-b', execute: async () => 'from-b' },
    ], { maxRetriesPerProvider: 3 });
    expect(result.succeeded).toBe(true);
    expect(result.result).toBe('from-b');
    expect(result.provider).toBe('provider-b');
  });

  test('stops chain on fatal error', async () => {
    const result = await executeProviderChain([
      { name: 'provider-a', execute: async () => { throw Object.assign(new Error('Bad Request'), { status: 400 }); } },
      { name: 'provider-b', execute: async () => 'from-b' },
    ]);
    expect(result.succeeded).toBe(false);
    expect(result.provider).toBe('provider-a');
  });

  test('returns failure when all providers exhausted', async () => {
    const result = await executeProviderChain([
      { name: 'provider-a', execute: async () => { throw new Error('timeout'); } },
      { name: 'provider-b', execute: async () => { throw new Error('timeout'); } },
    ], { maxRetriesPerProvider: 0, baseDelayMs: 10 });
    expect(result.succeeded).toBe(false);
    expect(result.attempts.length).toBe(2);
  });

  test('tracks error type in each attempt', async () => {
    const result = await executeProviderChain([
      { name: 'provider-a', execute: async () => { throw new Error('timeout'); } },
    ], { maxRetriesPerProvider: 0, baseDelayMs: 10 });
    expect(result.attempts[0].errorType).toBe('transient');
    expect(result.attempts[0].error).toContain('timeout');
  });

  test('retries transient error on last provider too', async () => {
    let calls = 0;
    const result = await executeProviderChain([
      {
        name: 'provider-a',
        execute: async () => {
          calls++;
          if (calls < 2) throw new Error('timeout');
          return 'ok';
        },
      },
    ], { maxRetriesPerProvider: 1, baseDelayMs: 10 });
    expect(result.succeeded).toBe(true);
    expect(result.result).toBe('ok');
    expect(calls).toBe(2);
  });

  test('uses default options when not provided', async () => {
    const result = await executeProviderChain([
      { name: 'a', execute: async () => 'defaults' },
    ]);
    expect(result.succeeded).toBe(true);
    expect(result.result).toBe('defaults');
  });

  test('falls through after exhausting retries on provider', async () => {
    const result = await executeProviderChain([
      { name: 'a', execute: async () => { throw new Error('timeout'); } },
      { name: 'b', execute: async () => 'fallback' },
    ], { maxRetriesPerProvider: 1, baseDelayMs: 10 });
    expect(result.succeeded).toBe(true);
    expect(result.result).toBe('fallback');
    expect(result.provider).toBe('b');
  });

  test('handles empty provider list', async () => {
    const result = await executeProviderChain([]);
    expect(result.succeeded).toBe(false);
    expect(result.attempts).toHaveLength(0);
  });
});
