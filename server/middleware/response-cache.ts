import type { Context, Next } from 'hono';

interface CacheEntry {
  body: string;
  status: number;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();

const DEFAULT_TTL_MS = 5_000;

let defaultTtl = DEFAULT_TTL_MS;

export function configureResponseCache(opts: { ttlMs?: number }) {
  if (opts.ttlMs !== undefined) defaultTtl = opts.ttlMs;
}

export function getResponseCacheConfig() {
  return { ttlMs: defaultTtl, entries: cache.size };
}

export function resetResponseCache() {
  cache.clear();
  defaultTtl = DEFAULT_TTL_MS;
}

export function invalidateResponseCache(pattern?: string) {
  if (!pattern) {
    cache.clear();
    return;
  }
  for (const key of cache.keys()) {
    if (key.includes(pattern)) cache.delete(key);
  }
}

export async function responseCacheMiddleware(c: Context, next: Next) {
  if (c.req.method !== 'GET') {
    await next();
    return;
  }

  const key = c.req.url;
  const now = Date.now();

  const existing = cache.get(key);
  if (existing && now < existing.expiresAt) {
    return c.newResponse(existing.body, { status: 200, headers: {
      'Content-Type': 'application/json',
      'X-Cache': 'HIT',
    } });
  }

  if (existing) cache.delete(key);

  c.header('X-Cache', 'MISS');

  await next();

  const res = c.res;
  if (res && res.status >= 200 && res.status < 300) {
    try {
      const body = await res.clone().text();
      cache.set(key, { body, status: res.status, expiresAt: now + defaultTtl });
    } catch {
      // skip caching if body can't be read
    }
  }
}
