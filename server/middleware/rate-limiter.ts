import type { Context, Next } from 'hono';

interface WindowEntry {
  timestamps: number[];
}

const windows = new Map<string, WindowEntry>();

const DEFAULT_MAX_REQUESTS = 100;
const DEFAULT_WINDOW_MS = 60_000;

let maxRequests = DEFAULT_MAX_REQUESTS;
let windowMs = DEFAULT_WINDOW_MS;

export function configureRateLimiter(opts: { maxRequests?: number; windowMs?: number }) {
  if (opts.maxRequests !== undefined) maxRequests = opts.maxRequests;
  if (opts.windowMs !== undefined) windowMs = opts.windowMs;
}

export function getRateLimiterConfig() {
  return { maxRequests, windowMs, activeKeys: windows.size };
}

export function resetRateLimiter() {
  windows.clear();
  maxRequests = DEFAULT_MAX_REQUESTS;
  windowMs = DEFAULT_WINDOW_MS;
}

function getKey(c: Context): string {
  const agentId = c.get('agentId') as string | undefined;
  const id = agentId ?? c.req.header('x-forwarded-for')?.split(',')[0].trim()
    ?? c.req.header('x-real-ip') ?? 'unknown';
  const path = new URL(c.req.url).pathname;
  const prefix = path.startsWith('/api/') ? path.split('/').slice(0, 3).join('/') : 'other';
  return `${prefix}:${id}`;
}

export async function rateLimitMiddleware(c: Context, next: Next) {
  const key = getKey(c);

  const now = Date.now();
  let entry = windows.get(key);
  if (!entry) {
    entry = { timestamps: [] };
    windows.set(key, entry);
  }

  entry.timestamps = entry.timestamps.filter(t => now - t < windowMs);

  if (entry.timestamps.length >= maxRequests) {
    const oldest = entry.timestamps[0];
    const retryAfter = Math.ceil((oldest + windowMs - now) / 1000);
    c.header('Retry-After', String(retryAfter));
    c.header('X-RateLimit-Limit', String(maxRequests));
    c.header('X-RateLimit-Remaining', '0');
    c.header('X-RateLimit-Reset', String(Math.ceil((oldest + windowMs) / 1000)));
    return c.json({ error: 'Rate limit exceeded. Try again shortly.' }, 429);
  }

  entry.timestamps.push(now);

  c.header('X-RateLimit-Limit', String(maxRequests));
  c.header('X-RateLimit-Remaining', String(maxRequests - entry.timestamps.length));

  await next();
}
