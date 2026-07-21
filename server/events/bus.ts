import { z } from 'zod';
import { createFileStore } from './store';
import type { FileStore } from './store';
import {
  BusEventSchema, BusEvent, EventPublishSchema,
  DlqEntry, Subscription,
  MAX_EVENTS, MAX_DLQ, MAX_RETRIES, RATE_LIMIT_PER_SECOND,
} from './types';

export const AgentEventKindSchema = z.enum([
  'agent_start',
  'agent_done',
  'tool_call',
  'tool_result',
  'checkpoint',
  'error',
]);

export type AgentEventKind = z.infer<typeof AgentEventKindSchema>;

export const AgentEventSchema = z.object({
  id: z.string().min(1),
  kind: AgentEventKindSchema,
  agentId: z.string().min(1),
  ts: z.number().int().nonnegative(),
  payload: z.record(z.string(), z.unknown()).default({}),
});

export type AgentEvent = z.infer<typeof AgentEventSchema>;

export type EventFilter = (e: AgentEvent) => boolean;

export class EventBus {
  private listeners = new Map<string, Set<(e: AgentEvent) => void>>();
  private byKind = new Map<AgentEventKind, Set<(e: AgentEvent) => void>>();
  private history: AgentEvent[] = [];

  subscribe(fn: (e: AgentEvent) => void): () => void {
    return this.on('*', fn);
  }

  on(target: AgentEventKind | '*', fn: (e: AgentEvent) => void): () => void {
    const map = target === '*' ? this.listeners : this.byKind;
    const key = target === '*' ? '*' : target;
    let set = map.get(key as string);
    if (!set) {
      set = new Set();
      map.set(key as string, set);
    }
    set.add(fn);
    return () => set!.delete(fn);
  }

  emit(raw: Omit<AgentEvent, 'id' | 'ts' | 'payload'> & Partial<Pick<AgentEvent, 'id' | 'ts' | 'payload'>>): AgentEvent {
    const event = AgentEventSchema.parse({
      id: raw.id ?? cryptoId(),
      ts: raw.ts ?? Date.now(),
      kind: raw.kind,
      agentId: raw.agentId,
      payload: raw.payload ?? {},
    });
    this.history.push(event);
    this.byKind.get(event.kind)?.forEach(fn => fn(event));
    this.listeners.get('*')?.forEach(fn => fn(event));
    return event;
  }

  historyOf(filter?: EventFilter): AgentEvent[] {
    return filter ? this.history.filter(filter) : [...this.history];
  }

  clear(): void {
    this.history = [];
    this.listeners.clear();
    this.byKind.clear();
  }
}

export const agentEventBus = new EventBus();

function cryptoId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

// --- Persistent stores ---

const eventStore: FileStore<BusEvent> = createFileStore<BusEvent>({
  fileName: 'events.json',
  maxRecords: MAX_EVENTS,
  tag: 'events',
});

const dlqStore: FileStore<DlqEntry> = createFileStore<DlqEntry>({
  fileName: 'dlq.json',
  maxRecords: MAX_DLQ,
  tag: 'dlq',
});

// --- In-memory state ---

let subscriptions: Subscription[] = [];
let seqCounter = 0;
const publishTimestamps: number[] = [];
const rateLimitWindow = 1_000;
let rateLimitTokens = RATE_LIMIT_PER_SECOND;
let rateLimitReset = Date.now() + rateLimitWindow;

function checkRateLimit(): boolean {
  const now = Date.now();
  if (now > rateLimitReset) {
    rateLimitTokens = RATE_LIMIT_PER_SECOND;
    rateLimitReset = now + rateLimitWindow;
  }
  if (rateLimitTokens <= 0) return false;
  rateLimitTokens--;
  return true;
}

export function matchPattern(pattern: string, eventType: string): boolean {
  if (pattern === '**') return true;
  if (pattern === '*') return true;
  const patternSegments = pattern.split('.');
  const typeSegments = eventType.split('.');
  let pi = 0;
  let ti = 0;
  while (pi < patternSegments.length && ti < typeSegments.length) {
    if (patternSegments[pi] === '**') {
      if (pi === patternSegments.length - 1) return true;
      const next = patternSegments[pi + 1];
      while (ti < typeSegments.length && typeSegments[ti] !== next) ti++;
      if (ti >= typeSegments.length) return false;
      pi++;
    } else if (patternSegments[pi] === '*') {
      pi++;
      ti++;
    } else if (patternSegments[pi] === typeSegments[ti]) {
      pi++;
      ti++;
    } else {
      return false;
    }
  }
  return pi === patternSegments.length && ti === typeSegments.length;
}
export const patternMatches = matchPattern;

function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

async function dispatchToSubscriptions(event: BusEvent): Promise<void> {
  for (const sub of subscriptions) {
    if (!matchPattern(sub.pattern, event.type)) continue;
    sub.handler(event).catch(err => {
      dlqStore.update(entries => {
        if (entries.length >= MAX_DLQ) return entries;
        return [...entries, {
          eventId: event.id,
          subscriptionId: sub.id,
          event,
          error: err instanceof Error ? err.message : 'Unknown error',
          timestamp: new Date().toISOString(),
          retryCount: MAX_RETRIES,
        }];
      });
    });
  }
}

export async function publish(input: z.infer<typeof EventPublishSchema>): Promise<BusEvent> {
  if (!checkRateLimit()) {
    const err = new Error('Rate limit exceeded');
    (err as any).statusCode = 429;
    throw err;
  }

  if (input.depth && input.depth > 3) {
    throw new Error('Max event depth exceeded');
  }

  if (input.idempotencyKey) {
    const existing = eventStore.read().find(e => e.idempotencyKey === input.idempotencyKey);
    if (existing) throw new Error('already processed');
  }

  const event = BusEventSchema.parse({
    id: generateId('evt'),
    seq: ++seqCounter,
    type: input.type,
    source: input.source,
    payload: input.payload ?? {},
    timestamp: new Date().toISOString(),
    idempotencyKey: input.idempotencyKey,
    depth: input.depth ?? 0,
  });

  eventStore.update(events => [event, ...events].slice(0, MAX_EVENTS));
  publishTimestamps.push(Date.now());

  agentEventBus.emit({
    kind: 'tool_result',
    agentId: input.source,
    payload: { busEvent: event } as unknown as Record<string, unknown>,
  });

  dispatchToSubscriptions(event).catch(() => {});

  return event;
}

export function getEvents(type?: string, source?: string, limit = 50): BusEvent[] {
  let events = eventStore.read();
  if (type) events = events.filter(e => e.type === type);
  if (source) events = events.filter(e => e.source === source);
  return events.slice(0, Math.min(limit, MAX_EVENTS));
}

export function getEvent(id: string): BusEvent | undefined {
  return eventStore.read().find(e => e.id === id);
}

export function subscribe(pattern: string, label: string, handler: (event: BusEvent) => Promise<void>): string {
  const id = generateId('sub');
  subscriptions.push({ id, pattern, label, handler, createdAt: Date.now() });
  return id;
}

export function getSubscriptions(): Subscription[] {
  return subscriptions.map(({ id, pattern, label, createdAt, lastCursor }) => ({
    id, pattern, label, createdAt: createdAt!, lastCursor,
  })) as Subscription[];
}

export function unsubscribe(id: string): boolean {
  const len = subscriptions.length;
  subscriptions = subscriptions.filter(s => s.id !== id);
  return subscriptions.length < len;
}

export function getDlq(limit = 50): DlqEntry[] {
  return dlqStore.read().slice(0, Math.min(limit, MAX_DLQ));
}

export async function retryDlq(id: string): Promise<boolean> {
  let found = false;
  dlqStore.update(entries => {
    const idx = entries.findIndex(e => e.eventId === id);
    if (idx === -1) return entries;
    found = true;
    const [entry] = entries.splice(idx, 1);
    publish({
      type: entry.event.type,
      source: entry.event.source,
      payload: entry.event.payload,
      idempotencyKey: entry.event.idempotencyKey,
      depth: entry.event.depth,
    }).catch(() => {});
    return entries;
  });
  return found;
}

export async function clearDlq(): Promise<void> {
  await dlqStore.write([]);
}

export async function replay(): Promise<{ replayed: number }> {
  const events = eventStore.read();
  for (const event of events) {
    agentEventBus.emit({
      kind: 'tool_result',
      agentId: event.source,
      payload: { busEvent: event } as unknown as Record<string, unknown>,
    });
  }
  return { replayed: events.length };
}

export function getHealth(): { status: string; events: unknown; dlq: unknown; subs: unknown; rateLimiter: unknown; nextSeq: number } {
  return {
    status: 'healthy',
    events: eventStore.read(),
    dlq: dlqStore.read(),
    subs: subscriptions.map(({ pattern, label, id }) => ({ pattern, label, id })),
    rateLimiter: {},
    nextSeq: seqCounter + 1,
  };
}

export function resetStores(): void {
  eventStore.reset();
  dlqStore.reset();
  subscriptions = [];
  seqCounter = 0;
  publishTimestamps.length = 0;
  rateLimitTokens = RATE_LIMIT_PER_SECOND;
  rateLimitReset = Date.now() + rateLimitWindow;
}

export function getStats(): { totalEvents: number; totalSubs: number; dlqCount: number } {
  return {
    totalEvents: eventStore.read().length,
    totalSubs: subscriptions.length,
    dlqCount: dlqStore.read().length,
  };
}
