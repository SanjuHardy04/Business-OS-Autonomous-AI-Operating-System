import { z } from 'zod';

export const TRIAGE_CATEGORIES = ['critical', 'important', 'normal', 'low'] as const;
export type TriageCategory = typeof TRIAGE_CATEGORIES[number];

export const MESSAGE_CHANNELS = ['email', 'webhook', 'telegram', 'discord', 'slack', 'custom'] as const;
export type MessageChannel = typeof MESSAGE_CHANNELS[number];

export const InboxMessageSchema = z.object({
  id: z.string().min(1),
  channel: z.enum(MESSAGE_CHANNELS),
  from: z.string().min(1).max(500),
  subject: z.string().max(500).default(''),
  content: z.string().min(1),
  contentType: z.enum(['text', 'markdown', 'html']).default('text'),
  metadata: z.record(z.string(), z.unknown()).nullable().default(null),
  receivedAt: z.string().datetime(),
  triage: z.object({
    category: z.enum(TRIAGE_CATEGORIES),
    confidence: z.number().min(0).max(1),
    reasoning: z.string().default(''),
    triagedAt: z.string().datetime().nullable().default(null),
    draftReply: z.string().nullable().default(null),
  }).nullable().default(null),
  readAt: z.string().datetime().nullable().default(null),
});
export type InboxMessage = z.infer<typeof InboxMessageSchema>;

export const WebhookPayloadSchema = z.object({
  channel: z.enum(MESSAGE_CHANNELS).default('custom'),
  from: z.string().min(1).max(500),
  subject: z.string().max(500).default(''),
  content: z.string().min(1),
  contentType: z.enum(['text', 'markdown', 'html']).default('text'),
  metadata: z.record(z.string(), z.unknown()).nullable().default(null),
});
export type WebhookPayload = z.infer<typeof WebhookPayloadSchema>;

export const TriageRequestSchema = z.object({
  messageIds: z.array(z.string().min(1)).min(1),
  autoDraft: z.boolean().default(true),
});
export type TriageRequest = z.infer<typeof TriageRequestSchema>;

export const DraftRequestSchema = z.object({
  messageId: z.string().min(1),
  tone: z.enum(['professional', 'friendly', 'formal', 'concise']).default('professional'),
  instructions: z.string().max(2000).default(''),
});
export type DraftRequest = z.infer<typeof DraftRequestSchema>;

export const HubConfigSchema = z.object({
  pollingIntervalMs: z.number().int().min(10000).max(3600000).default(300000),
  emailPollingEnabled: z.boolean().default(false),
  aiModel: z.string().default('claude-sonnet-5'),
  triagePrompt: z.string().max(5000).default(''),
  draftPrompt: z.string().max(5000).default(''),
  maxInboxSize: z.number().int().min(100).max(100000).default(10000),
  retentionDays: z.number().int().min(1).max(365).default(90),
});
export type HubConfig = z.infer<typeof HubConfigSchema>;

export const DEFAULT_HUB_CONFIG: HubConfig = {
  pollingIntervalMs: 300000,
  emailPollingEnabled: false,
  aiModel: 'claude-sonnet-5',
  triagePrompt: '',
  draftPrompt: '',
  maxInboxSize: 10000,
  retentionDays: 90,
};

export const InboxFilterSchema = z.object({
  channel: z.enum(MESSAGE_CHANNELS).optional(),
  triage: z.enum(TRIAGE_CATEGORIES).optional(),
  limit: z.number().int().min(1).max(200).default(50),
  since: z.string().datetime().optional(),
});
export type InboxFilter = z.input<typeof InboxFilterSchema>;

export function generateInboxMessageId(): string {
  return crypto.randomUUID();
}
