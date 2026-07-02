import { z } from 'zod';

export const MAX_DEPTH = 3;
export const MAX_EVENTS = 10_000;
export const MAX_DLQ = 500;
export const MAX_RETRIES = 5;
export const RATE_LIMIT_PER_SECOND = 200;

export const RETRY_DELAYS_MS = [1_000, 2_000, 4_000, 8_000, 16_000];

export const BusEventSchema = z.object({
  id: z.string(),
  seq: z.number().int().min(0),
  type: z.string().min(1, 'Event type is required'),
  source: z.string().min(1, 'Source is required'),
  payload: z.record(z.string(), z.unknown()).default({}),
  timestamp: z.string(),
  idempotencyKey: z.string().optional(),
  depth: z.number().int().min(0).max(MAX_DEPTH).default(0),
});

export type BusEvent = z.infer<typeof BusEventSchema>;

export const EventPublishSchema = z.object({
  type: z.string().min(1),
  source: z.string().min(1),
  payload: z.record(z.string(), z.unknown()).default({}),
  idempotencyKey: z.string().optional(),
  depth: z.number().int().min(0).max(MAX_DEPTH).default(0),
});

export const DlvRecordSchema = z.object({
  eventId: z.string(),
  subscriptionId: z.string(),
  status: z.enum(['delivered', 'failed', 'dead']),
  attempts: z.number().int().min(1),
  lastAttempt: z.string(),
  error: z.string().default(''),
});

export type DeliveryRecord = z.infer<typeof DlvRecordSchema>;

export const DlqEntrySchema = z.object({
  eventId: z.string(),
  subscriptionId: z.string(),
  event: BusEventSchema,
  error: z.string(),
  timestamp: z.string(),
  retryCount: z.number().int().default(MAX_RETRIES),
});

export type DlqEntry = z.infer<typeof DlqEntrySchema>;

export interface Subscription {
  id: string;
  pattern: string;
  label: string;
  handler: (event: BusEvent) => Promise<void>;
  createdAt: number;
  lastCursor?: number;
}
