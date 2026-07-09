import { describe, test, expect, beforeEach } from 'bun:test';
import { Hono } from 'hono';
import { responseCacheMiddleware, configureResponseCache, resetResponseCache, getResponseCacheConfig, invalidateResponseCache } from '../response-cache';

describe('responseCacheMiddleware', () => {
  let app: Hono;
  let callCount: number;

  beforeEach(() => {
    resetResponseCache();
    callCount = 0;
    app = new Hono();
    app.use('/*', responseCacheMiddleware);
    app.get('/test', (c) => {
      callCount++;
      return c.json({ value: callCount, query: c.req.query('q') });
    });
    app.post('/post', (c) => {
      callCount++;
      return c.json({ value: callCount });
    });
  });

  test('caches GET responses', async () => {
    configureResponseCache({ ttlMs: 60_000 });

    const res1 = await app.request('/test');
    expect(res1.status).toBe(200);
    expect(res1.headers.get('X-Cache')).toBe('MISS');

    const res2 = await app.request('/test');
    expect(res2.status).toBe(200);
    expect(res2.headers.get('X-Cache')).toBe('HIT');

    const body1 = await res1.json();
    const body2 = await res2.json();
    expect(body1.value).toBe(1);
    expect(body2.value).toBe(1);
    expect(callCount).toBe(1);
  });

  test('cache key includes query string', async () => {
    configureResponseCache({ ttlMs: 60_000 });

    const res1 = await app.request('/test?q=foo');
    const body1 = await res1.json();
    expect(body1.query).toBe('foo');

    const res2 = await app.request('/test?q=bar');
    const body2 = await res2.json();
    expect(body2.query).toBe('bar');

    expect(callCount).toBe(2);
  });

  test('does not cache POST requests', async () => {
    configureResponseCache({ ttlMs: 60_000 });

    await app.request('/post', { method: 'POST' });
    await app.request('/post', { method: 'POST' });

    expect(callCount).toBe(2);
  });

  test('expires cache after TTL', async () => {
    configureResponseCache({ ttlMs: 10 });

    const res1 = await app.request('/test');
    expect(res1.headers.get('X-Cache')).toBe('MISS');

    await new Promise(r => setTimeout(r, 20));

    const res2 = await app.request('/test');
    expect(res2.headers.get('X-Cache')).toBe('MISS');
    expect(callCount).toBe(2);
  });

  test('does not cache error responses', async () => {
    configureResponseCache({ ttlMs: 60_000 });

    const app2 = new Hono();
    app2.use('/*', responseCacheMiddleware);
    app2.get('/error', (c) => {
      callCount++;
      return c.json({ error: 'bad' }, 400);
    });

    await app2.request('/error');
    const res2 = await app2.request('/error');
    expect(res2.headers.get('X-Cache')).toBe('MISS');
    expect(callCount).toBe(2);
  });

  test('invalidateResponseCache clears all entries', async () => {
    configureResponseCache({ ttlMs: 60_000 });

    await app.request('/test');
    invalidateResponseCache();

    await app.request('/test');
    expect(callCount).toBe(2);
  });

  test('invalidateResponseCache clears by pattern', async () => {
    configureResponseCache({ ttlMs: 60_000 });

    await app.request('/test');
    invalidateResponseCache('/test');

    await app.request('/test');
    expect(callCount).toBe(2);
  });

  test('getResponseCacheConfig returns config', () => {
    configureResponseCache({ ttlMs: 10_000 });
    const config = getResponseCacheConfig();
    expect(config.ttlMs).toBe(10_000);
    expect(typeof config.entries).toBe('number');
  });
});
