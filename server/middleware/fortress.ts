import type { Context, Next } from 'hono';
import { createHmac, timingSafeEqual } from 'crypto';
import { env } from '../env';

interface RateLimitEntry {
  count: number;
  resetAt: number;
  bannedUntil?: number;
}

const rateLimitStore = new Map<string, RateLimitEntry>();
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;
const BAN_DURATION_MS = 3_600_000;

function getClientIp(c: Context): string {
  return (
    c.req.header('CF-Connecting-IP') ||
    c.req.header('X-Forwarded-For')?.split(',')[0]?.trim() ||
    c.req.header('X-Real-IP') ||
    'unknown'
  );
}

function checkRateLimit(ip: string): { allowed: boolean; retryAfter?: number } {
  const now = Date.now();
  const entry = rateLimitStore.get(ip);

  if (entry?.bannedUntil && entry.bannedUntil > now) {
    return { allowed: false, retryAfter: Math.ceil((entry.bannedUntil - now) / 1000) };
  }

  if (!entry || entry.resetAt <= now) {
    rateLimitStore.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { allowed: true };
  }

  if (entry.count >= RATE_LIMIT_MAX_REQUESTS) {
    entry.bannedUntil = now + BAN_DURATION_MS;
    return { allowed: false, retryAfter: Math.ceil(BAN_DURATION_MS / 1000) };
  }

  entry.count++;
  return { allowed: true };
}

function verifyMasterKey(key: string | undefined): boolean {
  if (!env.FOUNDER_MASTER_KEY) return false;
  if (!key) return false;
  if (key.length !== env.FOUNDER_MASTER_KEY.length) return false;
  return timingSafeEqual(Buffer.from(key), Buffer.from(env.FOUNDER_MASTER_KEY));
}

export async function verifyRequestSignature(c: Context): Promise<boolean> {
  if (env.REQUIRE_REQUEST_SIGNING !== 'true') return true;

  const timestamp = c.req.header('X-Request-Timestamp');
  const signature = c.req.header('X-Request-Signature');

  if (!timestamp || !signature) return false;

  const now = Math.floor(Date.now() / 1000);
  const reqTime = parseInt(timestamp, 10);
  if (Math.abs(now - reqTime) > 300) return false;

  // Read the RAW body once. Hono caches the parsed body, so downstream routes can still
  // call c.req.json()/c.req.text() and get the same data. Signing a literal 'TODO' made the
  // HMAC useless — the signature must cover the actual bytes the server will process.
  const bodyText = await c.req.text().catch(() => '');

  const expectedSig = createHmac('sha256', env.FOUNDER_MASTER_KEY!)
    .update(`${timestamp}.${bodyText}`)
    .digest('hex');

  const sigBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(sigBuf, expectedBuf);
}

function checkAllowedIps(ip: string): boolean {
  if (!env.ALLOWED_IPS) return true;
  const allowed = env.ALLOWED_IPS.split(',').map(s => s.trim());
  return allowed.includes(ip);
}

export async function founderOnly(c: Context, next: Next) {
  if (!env.FOUNDER_MASTER_KEY) {
    // Fortress mode disabled — allow all requests (dev mode)
    await next();
    return;
  }

  const masterKey = c.req.header('X-Founder-Key');
  if (!verifyMasterKey(masterKey)) {
    return c.json({ error: 'Invalid founder key — check FOUNDER_MASTER_KEY and VITE_FOUNDER_KEY match' }, 401);
  }

  const ip = getClientIp(c);

  if (!checkAllowedIps(ip)) {
    return c.json({ error: 'Access denied from this IP — check ALLOWED_IPS in .env' }, 403);
  }

  const rateLimit = checkRateLimit(ip);
  if (!rateLimit.allowed) {
    return c.json({ error: 'Too many requests — please wait before retrying' }, 429);
  }

  if (!(await verifyRequestSignature(c))) {
    return c.json({ error: 'Invalid request signature — check REQUIRE_REQUEST_SIGNING setting' }, 401);
  }

  c.set('isFounder', true);
  c.set('founderIp', ip);
  await next();
}

export function generateRequestSignature(timestamp: string, body: string, masterKey: string): string {
  return createHmac('sha256', masterKey).update(`${timestamp}.${body}`).digest('hex');
}