import { z } from 'zod';

export const APP_EVENT_TYPES = [
  'payment.succeeded', 'payment.failed', 'payment.refunded',
  'user.signed_up', 'user.cancelled', 'user.upgraded', 'user.downgraded',
  'subscription.created', 'subscription.cancelled', 'subscription.updated',
  'thread.created', 'thread.deleted',
  'app.health_check', 'app.error',
] as const;
export type AppEventType = typeof APP_EVENT_TYPES[number];

export const APP_COMMAND_TYPES = [
  'update_price', 'update_feature', 'send_broadcast',
  'run_ab_test', 'modify_plan', 'toggle_feature',
] as const;
export type AppCommandType = typeof APP_COMMAND_TYPES[number];

export const APP_STATUSES = ['active', 'inactive', 'paused'] as const;
export type AppStatus = typeof APP_STATUSES[number];

export const CONTRACT_DIR = 'contract';
export const REGISTRY_FILE = 'registry.json';
export const EVENTS_FILE = 'events.jsonl';
export const DLQ_FILE = 'dlq.json';

export const MAX_EVENTS = 10000;
export const MAX_DLQ = 10000;
export const RATE_LIMIT_PER_SECOND = 100;
export const MAX_RETRIES = 3;
export const RETRY_BACKOFF_MS = 2000;
export const MAX_PAYLOAD_KB = 100;
export const IDEMPOTENCY_WINDOW_MS = 5 * 60 * 1000;
export const ZOMBIE_DAYS = 14;

export const AppManifestSchema = z.object({
  events: z.array(z.enum(APP_EVENT_TYPES)).min(1, 'At least one event type required'),
  commands: z.array(z.enum(APP_COMMAND_TYPES)).default([]),
});
export type AppManifest = z.infer<typeof AppManifestSchema>;

export const AppRegistrationSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(100),
  appUrl: z.string().url(),
  apiKey: z.string().min(16),
  manifest: AppManifestSchema,
  status: z.enum(APP_STATUSES).default('active'),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  lastEventAt: z.string().datetime().nullable().default(null),
  eventCount: z.number().int().nonnegative().default(0),
});
export type AppRegistration = z.infer<typeof AppRegistrationSchema>;

export const RegisterAppRequestSchema = z.object({
  name: z.string().min(1).max(100),
  appUrl: z.string().url(),
  manifest: AppManifestSchema,
});
export type RegisterAppRequest = z.infer<typeof RegisterAppRequestSchema>;

export const InboundEventSchema = z.object({
  apiKey: z.string().min(1),
  event: z.string().min(1),
  payload: z.record(z.string(), z.unknown()).default({}),
  idempotencyKey: z.string().optional(),
});
export type InboundEvent = z.infer<typeof InboundEventSchema>;

export const UniversalEventSchema = z.object({
  id: z.string(),
  appId: z.string(),
  appName: z.string(),
  type: z.string(),
  timestamp: z.string().datetime(),
  payload: z.record(z.string(), z.unknown()),
  originalType: z.string(),
  size: z.number().int().nonnegative(),
  translated: z.boolean(),
});
export type UniversalEvent = z.infer<typeof UniversalEventSchema>;

export const CommandSchema = z.object({
  id: z.string(),
  appId: z.string(),
  command: z.enum(APP_COMMAND_TYPES),
  params: z.record(z.string(), z.unknown()).default({}),
  issuedBy: z.string(),
  issuedAt: z.string().datetime(),
  status: z.enum(['pending', 'dispatched', 'acknowledged', 'failed', 'cancelled']).default('pending'),
  retryCount: z.number().int().nonnegative().default(0),
  lastError: z.string().nullable().default(null),
  governancePassed: z.boolean().default(true),
  policyPassed: z.boolean().default(true),
});
export type Command = z.infer<typeof CommandSchema>;

export const DlqEntrySchema = z.object({
  id: z.string(),
  command: CommandSchema,
  failedAt: z.string().datetime(),
  failedAfterRetries: z.number().int().positive(),
  lastError: z.string(),
  resolved: z.boolean().default(false),
  resolvedAt: z.string().datetime().nullable().default(null),
});
export type DlqEntry = z.infer<typeof DlqEntrySchema>;

export const AppContractConfigSchema = z.object({
  rateLimitMaxPerSecond: z.number().int().min(10).max(1000).default(100),
  retryMaxAttempts: z.number().int().min(1).max(10).default(3),
  retryBackoffMs: z.number().int().min(500).max(60000).default(2000),
  dlqMaxSize: z.number().int().min(100).max(100000).default(10000),
  eventMaxPayloadKb: z.number().int().min(10).max(1024).default(100),
  zombieInactiveDays: z.number().int().min(7).max(90).default(14),
  anomalyThresholdEvents: z.number().int().min(10).max(10000).default(100),
});
export type AppContractConfig = z.infer<typeof AppContractConfigSchema>;

export const HealthStatusSchema = z.object({
  status: z.enum(['ok', 'degraded', 'down']),
  uptime: z.string(),
  appsRegistered: z.number().int().nonnegative(),
  eventsReceived: z.number().int().nonnegative(),
  commandsSent: z.number().int().nonnegative(),
  dlqCount: z.number().int().nonnegative(),
  zombieApps: z.number().int().nonnegative().default(0),
});
export type HealthStatus = z.infer<typeof HealthStatusSchema>;

export function generateAppId(): string {
  return `app-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function generateApiKey(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let key = 'ack_';
  for (let i = 0; i < 32; i++) {
    key += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return key;
}

export function generateEventId(prefix = 'evt'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function generateCommandId(): string {
  return `cmd-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function generateDlqId(): string {
  return `dlq-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}
