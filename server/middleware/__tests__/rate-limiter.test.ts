import { describe, test, expect, beforeEach } from 'bun:test';
import { Hono } from 'hono';
import { rateLimitMiddleware, configureRateLimiter, resetRateLimiter, getRateLimiterConfig } from '../rate-limiter';

describe('rateLimitMiddleware', () => {
  let app: Hono;

  beforeEach(() => {
    resetRateLimiter();
    app = new Hono();
    app.use('/*', rateLimitMiddleware);
    app.get('/test', (c) => c.json({ ok: true }));
  });

  test('allows requests under the limit', async () => {
    const res = await app.request('/test');
    expect(res.status).toBe(200);
    expect(res.headers.get('X-RateLimit-Limit')).toBe('100');
  });

  test('adds rate limit headers', async () => {
    const res = await app.request('/test');
    expect(res.headers.get('X-RateLimit-Limit')).toBe('100');
    expect(res.headers.get('X-RateLimit-Remaining')).toBe('99');
  });

  test('blocks requests over the limit', async () => {
    configureRateLimiter({ maxRequests: 2, windowMs: 60_000 });

    const res1 = await app.request('/test');
    expect(res1.status).toBe(200);

    const res2 = await app.request('/test');
    expect(res2.status).toBe(200);

    const res3 = await app.request('/test');
    expect(res3.status).toBe(429);

    const body = await res3.json();
    expect(body.error).toBe('Rate limit exceeded. Try again shortly.');
    expect(res3.headers.get('Retry-After')).toBeTruthy();
    expect(res3.headers.get('X-RateLimit-Remaining')).toBe('0');
  });

  test('returns 429 with Retry-After header', async () => {
    configureRateLimiter({ maxRequests: 1, windowMs: 60_000 });

    await app.request('/test');
    const res = await app.request('/test');

    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).toBeTruthy();
    const retryAfter = parseInt(res.headers.get('Retry-After') || '0');
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(60);
  });

  test('respects configured max requests', async () => {
    configureRateLimiter({ maxRequests: 5, windowMs: 60_000 });

    for (let i = 0; i < 5; i++) {
      const res = await app.request('/test');
      expect(res.status).toBe(200);
    }

    const res = await app.request('/test');
    expect(res.status).toBe(429);
  });

  test('getRateLimiterConfig returns current config', () => {
    configureRateLimiter({ maxRequests: 50 });
    const config = getRateLimiterConfig();
    expect(config.maxRequests).toBe(50);
    expect(config.windowMs).toBe(60_000);
  });

  test('resetRateLimiter clears state', async () => {
    configureRateLimiter({ maxRequests: 1, windowMs: 60_000 });
    await app.request('/test');

    resetRateLimiter();

    const res = await app.request('/test');
    expect(res.status).toBe(200);
  });

  test('does not affect non-GET methods', async () => {
    const app2 = new Hono();
    app2.use('/*', rateLimitMiddleware);
    app2.post('/post', (c) => c.json({ ok: true }));

    configureRateLimiter({ maxRequests: 1, windowMs: 60_000 });

    await app2.request('/post', { method: 'POST' });
    const res = await app2.request('/post', { method: 'POST' });
    expect(res.status).toBe(429);
  });
});
