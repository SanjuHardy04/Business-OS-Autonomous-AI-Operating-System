import type { BusEvent, Subscription, DeliveryRecord, DlqEntry } from './types';
import {
  BusEventSchema, DlvRecordSchema,
  MAX_DEPTH, MAX_EVENTS, MAX_DLQ, MAX_RETRIES, RATE_LIMIT_PER_SECOND, RETRY_DELAYS_MS,
} from './types';
import { createFileStore } from './store';
import type { FileStore } from './store';
import { logger } from '../observability/logger';
import { SECOND_MS } from '../constants';

const TAG = 'EVENTS';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error(TAG.toLowerCase(), `[${ts}] [${level}] ${msg}${extraStr}`);
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export function patternMatches(pattern: string, eventType: string): boolean {
  if (pattern === '**') return true;
  if (pattern === eventType) return true;

  const patternParts = pattern.split('.');
  const typeParts = eventType.split('.');

  for (let i = 0; i < patternParts.length; i++) {
    if (patternParts[i] === '**') return true;
    if (i >= typeParts.length) return false;
    if (patternParts[i] === '*') continue;
    if (patternParts[i] !== typeParts[i]) return false;
  }

  return patternParts.length === typeParts.length;
}

function generateId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

const eventStore: FileStore<BusEvent> = createFileStore<BusEvent>({
  fileName: 'events.json',
  maxRecords: MAX_EVENTS,
  tag: 'EVENTS',
});

const dlqStore: FileStore<DlqEntry> = createFileStore<DlqEntry>({
  fileName: 'events-dlq.json',
  maxRecords: MAX_DLQ,
  tag: 'DLQ',
});

interface SubscriptionMeta {
  id: string;
  pattern: string;
  label: string;
  lastDeliveredEventId: string | null;
  createdAt: string;
}

const subscriptionsMetaStore: FileStore<SubscriptionMeta> = createFileStore<SubscriptionMeta>({
  fileName: 'events-subs.json',
  maxRecords: 100,
  tag: 'SUBS',
});

const subscriptions = new Map<string, Subscription>();

let nextSeq = 0;
(function initSeq(): void {
  const existing = eventStore.read();
  if (existing.length > 0) {
    const maxSeq = Math.max(...existing.map(e => e.seq));
    nextSeq = maxSeq + 1;
  }
})();
function getNextSeq(): number {
  return nextSeq++;
}

function getCurrentSeq(): number {
  return nextSeq;
}

interface RateLimiter {
  tokens: number;
  lastRefill: number;
}

const rateLimiter: RateLimiter = {
  tokens: RATE_LIMIT_PER_SECOND,
  lastRefill: Date.now(),
};

function checkRateLimit(): boolean {
  const now = Date.now();
  if (now - rateLimiter.lastRefill > 1000) {
    rateLimiter.tokens = RATE_LIMIT_PER_SECOND;
    rateLimiter.lastRefill = now;
  }
  if (rateLimiter.tokens <= 0) return false;
  rateLimiter.tokens--;
  return true;
}

const processedIdempotencyKeys = new Map<string, number>();
const IDEMPOTENCY_MAX = 10_000;
const IDEMPOTENCY_EVICT = 2_500;

function checkIdempotency(key: string | undefined): boolean {
  if (!key) return true;
  if (processedIdempotencyKeys.has(key)) return false;
  if (processedIdempotencyKeys.size >= IDEMPOTENCY_MAX) {
    let evicted = 0;
    for (const [k] of processedIdempotencyKeys) {
      if (evicted >= IDEMPOTENCY_EVICT) break;
      processedIdempotencyKeys.delete(k);
      evicted++;
    }
  }
  processedIdempotencyKeys.set(key, Date.now());
  return true;
}

export async function publish(raw: Omit<BusEvent, 'id' | 'timestamp' | 'seq'> & { idempotencyKey?: string; depth?: number }): Promise<BusEvent> {
  if (!checkRateLimit()) {
    log('WARN', 'Rate limit exceeded, rejecting event', { type: raw.type, source: raw.source });
    throw new Error(`Rate limit exceeded (${RATE_LIMIT_PER_SECOND}/sec)`);
  }

  if (raw.depth && raw.depth > MAX_DEPTH) {
    log('WARN', 'Max depth exceeded', { depth: raw.depth, type: raw.type });
    throw new Error(`Max event depth exceeded (${MAX_DEPTH} max)`);
  }

  if (!checkIdempotency(raw.idempotencyKey)) {
    log('INFO', 'Duplicate event skipped (idempotency key)', { key: raw.idempotencyKey });
    throw new Error(`Duplicate event: idempotency key "${raw.idempotencyKey}" already processed`);
  }

  const event: BusEvent = BusEventSchema.parse({
    ...raw,
    id: generateId('evt'),
    seq: getNextSeq(),
    timestamp: new Date().toISOString(),
  });

  const succeeded = await eventStore.update(current => [event, ...current]);
  if (!succeeded) {
    log('ERROR', 'Event persisted but store write returned false', { id: event.id });
  }

  log('INFO', `Event published`, {
    id: event.id,
    type: event.type,
    source: event.source,
    depth: event.depth,
    seq: event.seq,
  });

  const deliveryPromises: Promise<void>[] = [];
  for (const [, sub] of subscriptions) {
    if (patternMatches(sub.pattern, event.type)) {
      deliveryPromises.push(deliverWithRetry(sub, event));
    }
  }

  if (deliveryPromises.length > 0) {
    const results = await Promise.allSettled(deliveryPromises);
    const failures = results.filter(r => r.status === 'rejected');
    if (failures.length > 0) {
      log('WARN', `Delivery failures`, { eventId: event.id, failed: failures.length, total: deliveryPromises.length });
    }
  }

  return event;
}

async function deliverWithRetry(sub: Subscription, event: BusEvent): Promise<void> {
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      const timeoutPromise = new Promise<void>((_, reject) => {
        setTimeout(() => reject(new Error('Delivery timeout (5s)')), 5 * SECOND_MS);
      });

      await Promise.race([sub.handler(event), timeoutPromise]);

      sub.lastCursor = event.seq;
      persistSubMeta(sub.id);
      return;
    } catch (err) {
      const isLast = attempt === MAX_RETRIES - 1;
      log(isLast ? 'ERROR' : 'WARN', `Delivery ${isLast ? 'failed (max retries)' : `retry ${attempt + 1}`}`, {
        subId: sub.id,
        pattern: sub.pattern,
        eventId: event.id,
        error: String(err),
      });

      if (!isLast) {
        await sleep(RETRY_DELAYS_MS[attempt] || 16_000);
      }
    }
  }

  const dlqEntry: DlqEntry = {
    eventId: event.id,
    subscriptionId: sub.id,
    event,
    error: `Failed after ${MAX_RETRIES} attempts`,
    timestamp: new Date().toISOString(),
    retryCount: MAX_RETRIES,
  };

  await dlqStore.write([dlqEntry, ...dlqStore.read()]);
  log('ERROR', `Event moved to DLQ`, { eventId: event.id, subId: sub.id, pattern: sub.pattern });
  throw new Error(`Event ${event.id} moved to DLQ for subscription ${sub.id}`);
}

function persistSubMeta(subId: string): void {
  const sub = subscriptions.get(subId);
  if (!sub) return;
  const metas = subscriptionsMetaStore.read();
  const meta: SubscriptionMeta = {
    id: sub.id,
    pattern: sub.pattern,
    label: sub.label,
    lastDeliveredEventId: sub.lastCursor !== undefined ? String(sub.lastCursor) : null,
    createdAt: new Date(sub.createdAt).toISOString(),
  };
  const idx = metas.findIndex(m => m.id === subId);
  if (idx >= 0) {
    metas[idx] = meta;
  } else {
    metas.unshift(meta);
  }
  subscriptionsMetaStore.write(metas);
}

export function subscribe(
  pattern: string,
  label: string,
  handler: (event: BusEvent) => Promise<void>,
): string {
  if (!pattern || !label || !handler) {
    throw new Error('pattern, label, and handler are required');
  }

  const id = generateId('sub');
  const sub: Subscription = {
    id,
    pattern,
    label,
    handler,
    createdAt: Date.now(),
  };

  const metas = subscriptionsMetaStore.read();
  const existingMeta = metas.find(m => m.pattern === pattern && m.label === label);
  if (existingMeta) {
    const parsed = parseInt(existingMeta.lastDeliveredEventId || '', 10);
    if (!isNaN(parsed)) {
      sub.lastCursor = parsed;
    }
  }

  subscriptions.set(id, sub);
  persistSubMeta(id);
  log('INFO', `Subscription registered`, { id, pattern, label });

  return id;
}

export function unsubscribe(id: string): boolean {
  const existed = subscriptions.delete(id);
  if (existed) {
    const metas = subscriptionsMetaStore.read();
    subscriptionsMetaStore.write(metas.filter(m => m.id !== id));
    log('INFO', `Subscription removed`, { id });
  }
  return existed;
}

export function getSubscriptions(): Array<{ id: string; pattern: string; label: string; lastCursor?: string }> {
  return Array.from(subscriptions.values()).map(s => ({
    id: s.id,
    pattern: s.pattern,
    label: s.label,
    lastCursor: s.lastCursor !== undefined ? String(s.lastCursor) : undefined,
  }));
}

export function getEvents(type?: string, source?: string, limit = 50): BusEvent[] {
  let events = eventStore.read();
  if (type) events = events.filter(e => e.type === type);
  if (source) events = events.filter(e => e.source === source);
  return events.slice(0, Math.min(limit, 200));
}

export function getEvent(id: string): BusEvent | undefined {
  return eventStore.read().find(e => e.id === id);
}

export function getDlq(limit = 50): DlqEntry[] {
  return dlqStore.read().slice(0, Math.min(limit, 200));
}

export async function retryDlq(entryId: string): Promise<boolean> {
  const entries = dlqStore.read();
  const idx = entries.findIndex(e => e.eventId === entryId);
  if (idx === -1) return false;

  const entry = entries[idx];

  const sub = Array.from(subscriptions.values()).find(s => s.id === entry.subscriptionId);
  if (!sub) {
    log('WARN', `DLQ retry: subscription ${entry.subscriptionId} not found`);
    return false;
  }

  entries.splice(idx, 1);
  await dlqStore.write(entries);

  log('INFO', `DLQ retry`, { eventId: entry.eventId, subId: entry.subscriptionId });
  try {
    await deliverWithRetry(sub, entry.event);
    return true;
  } catch {
    return false;
  }
}

export async function replay(): Promise<{ replayed: number; failed: number }> {
  const events = eventStore.read();
  let replayed = 0;
  let failed = 0;

  for (const [, sub] of subscriptions) {
    const subMeta = subscriptionsMetaStore.read().find(m => m.id === sub.id);
    const lastId = subMeta?.lastDeliveredEventId;
    const startIdx = lastId ? events.findIndex(e => String(e.seq) === lastId) : -1;

    if (startIdx < 0) {
      for (let i = events.length - 1; i >= 0; i--) {
        if (!patternMatches(sub.pattern, events[i].type)) continue;
        try {
          await sub.handler(events[i]);
          replayed++;
        } catch {
          failed++;
        }
      }
    } else {
      for (let i = startIdx - 1; i >= 0; i--) {
        if (!patternMatches(sub.pattern, events[i].type)) continue;
        try {
          await sub.handler(events[i]);
          replayed++;
        } catch {
          failed++;
        }
      }
    }
  }

  log('INFO', `Replay complete`, { replayed, failed });
  return { replayed, failed };
}

export async function clearDlq(): Promise<boolean> {
  dlqStore.reset();
  return true;
}

export function getHealth() {
  const eventHealth = eventStore.health();
  const dlqHealth = dlqStore.health();
  const subHealth = subscriptionsMetaStore.health();
  const subCount = subscriptions.size;
  const dlqCount = dlqStore.read().length;

  return {
    status: eventHealth.ok ? 'healthy' : 'degraded',
    events: {
      ...eventHealth,
      subs: subCount,
    },
    dlq: {
      ...dlqHealth,
      count: dlqCount,
    },
    subs: subHealth,
    rateLimiter: {
      available: rateLimiter.tokens,
      maxPerSecond: RATE_LIMIT_PER_SECOND,
    },
    nextSeq: getCurrentSeq(),
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  };
}

export function getStats(): {
  totalEvents: number;
  totalSubs: number;
  dlqCount: number;
  oldestEvent: string | null;
  newestEvent: string | null;
} {
  const events = eventStore.read();
  return {
    totalEvents: events.length,
    totalSubs: subscriptions.size,
    dlqCount: dlqStore.read().length,
    oldestEvent: events.length > 0 ? events[events.length - 1]?.timestamp || null : null,
    newestEvent: events.length > 0 ? events[0]?.timestamp || null : null,
  };
}
