import { logger } from '../observability/logger';
import {
  InboundEvent, InboundEventSchema, UniversalEvent,
  IDEMPOTENCY_WINDOW_MS, MAX_PAYLOAD_KB,
} from './types';
import { translateEvent, isEventTypeSubscribed } from './translator';
import { getAppByApiKey, recordEvent, getEvents, updateApp } from './store';

export interface ReceiveResult {
  ok: boolean;
  event?: UniversalEvent;
  error?: string;
  code?: string;
}

const idempotencySet = new Map<string, number>();
const RATE_LIMIT_WINDOW_MS = 1000;
const rateLimitCounts = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(apiKey: string): boolean {
  const now = Date.now();
  const entry = rateLimitCounts.get(apiKey);
  if (!entry || now > entry.resetAt) {
    rateLimitCounts.set(apiKey, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= 100) return false;
  entry.count++;
  return true;
}

function checkIdempotency(key: string): boolean {
  const now = Date.now();
  const existing = idempotencySet.get(key);
  if (existing && now - existing < IDEMPOTENCY_WINDOW_MS) {
    return false;
  }
  idempotencySet.set(key, now);
  if (idempotencySet.size > 10000) {
    const cutoff = now - IDEMPOTENCY_WINDOW_MS;
    for (const [k, ts] of idempotencySet) {
      if (now - ts > IDEMPOTENCY_WINDOW_MS) idempotencySet.delete(k);
    }
  }
  return true;
}

function checkPayloadSize(payload: Record<string, unknown>): boolean {
  const estimatedKb = Math.ceil(JSON.stringify(payload).length / 1024);
  return estimatedKb <= MAX_PAYLOAD_KB;
}

export async function receiveEvent(raw: Record<string, unknown>): Promise<ReceiveResult> {
  const parsed = InboundEventSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: `Invalid event format: ${parsed.error.issues.map(i => i.message).join('; ')}`,
      code: 'INVALID_FORMAT',
    };
  }

  const { apiKey, event, payload = {}, idempotencyKey } = parsed.data;

  if (!checkRateLimit(apiKey)) {
    return {
      ok: false,
      error: 'Rate limit exceeded. Max 100 events/second per app.',
      code: 'RATE_LIMITED',
    };
  }

  if (idempotencyKey && !checkIdempotency(idempotencyKey)) {
    return {
      ok: false,
      error: 'Duplicate event. Idempotency key already processed.',
      code: 'DUPLICATE',
    };
  }

  if (!checkPayloadSize(payload)) {
    return {
      ok: false,
      error: `Payload exceeds max size of ${MAX_PAYLOAD_KB}KB.`,
      code: 'PAYLOAD_TOO_LARGE',
    };
  }

  const app = getAppByApiKey(apiKey);
  if (!app) {
    return {
      ok: false,
      error: 'App not found. Invalid API key.',
      code: 'AUTH_FAILED',
    };
  }

  if (!isEventTypeSubscribed(app, event)) {
    return {
      ok: false,
      error: `Event type '${event}' not in app manifest.`,
      code: 'UNSUPPORTED_EVENT',
    };
  }

  const inbound: InboundEvent = { apiKey, event, payload, idempotencyKey };
  const { event: universalEvent } = translateEvent(inbound, app);

  const stored = await recordEvent(universalEvent);
  if (!stored) {
    return {
      ok: false,
      error: 'Failed to persist event.',
      code: 'STORE_ERROR',
    };
  }

  await updateApp(app.id, {
    lastEventAt: universalEvent.timestamp,
    eventCount: (app.eventCount ?? 0) + 1,
  } as any);

  logger.info('CONTRACT', `Event received: ${universalEvent.type} from ${app.name} (${app.id})`);

  return { ok: true, event: universalEvent };
}
