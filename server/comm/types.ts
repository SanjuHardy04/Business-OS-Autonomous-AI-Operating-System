import { z } from 'zod';

export const DEPARTMENTS = [
  'ceo', 'marketing', 'sales', 'support', 'engineering', 'security',
  'operations', 'hr', 'finance', 'strategy', 'product', 'legal',
  'content', 'analytics', 'growth', 'acquisition', 'retention',
  'communications', 'reputation', 'qa', 'devops', 'data', 'research',
  'design', 'compliance', 'procurement', 'partnerships',
  'investor-relations', 'training', 'knowledge', 'trust-safety',
  'incident-response', 'experimentation', 'psychology', 'influencer',
  'orchestrator', 'auditor', 'guest',
] as const;

export type Department = typeof DEPARTMENTS[number];

export const DELIVERY_TIERS = ['AT_MOST_ONCE', 'AT_LEAST_ONCE', 'EXACTLY_ONCE'] as const;
export type DeliveryTier = typeof DELIVERY_TIERS[number];

export const MESSAGE_PRIORITIES = ['low', 'normal', 'high', 'critical'] as const;
export type MessagePriority = typeof MESSAGE_PRIORITIES[number];

export const MESSAGE_STATUSES = [
  'pending', 'delivered', 'read', 'failed', 'expired',
] as const;
export type MessageStatus = typeof MESSAGE_STATUSES[number];

export const ALERT_LEVELS = ['info', 'warning', 'critical'] as const;
export type AlertLevel = typeof ALERT_LEVELS[number];

export const BugMessageSchema = z.object({
  type: z.literal('bug'),
  device: z.string().min(1).max(200),
  error: z.string().min(1).max(2000),
  severity: z.enum(['low', 'medium', 'high', 'critical']),
  contextId: z.string().uuid().optional(),
});

export const TaskRequestSchema = z.object({
  type: z.literal('task_request'),
  taskName: z.string().min(1).max(200),
  assignTo: z.string().min(1).max(100),
  deadline: z.string().datetime().optional(),
  payload: z.record(z.string(), z.unknown()).default({}),
  contextId: z.string().uuid().optional(),
});

export const DataQuerySchema = z.object({
  type: z.literal('data_query'),
  query: z.string().min(1).max(2000),
  targetSystem: z.string().min(1).max(100),
  returnFormat: z.enum(['json', 'csv', 'text']).default('json'),
  contextId: z.string().uuid().optional(),
});

export const AlertMessageSchema = z.object({
  type: z.literal('alert'),
  alertLevel: z.enum(ALERT_LEVELS),
  message: z.string().min(1).max(2000),
  source: z.string().min(1).max(100),
  metric: z.string().max(100).optional(),
  value: z.number().optional(),
  threshold: z.number().optional(),
  contextId: z.string().uuid().optional(),
});

export const HandoffMessageSchema = z.object({
  type: z.literal('handoff'),
  fromAgent: z.string().min(1).max(100),
  toAgent: z.string().min(1).max(100),
  contextId: z.string().uuid(),
  summary: z.string().min(1).max(2000),
  priority: z.enum(MESSAGE_PRIORITIES).default('normal'),
});

export const EventMessageSchema = z.object({
  type: z.literal('event'),
  event: z.string().min(1).max(200),
  payload: z.record(z.string(), z.unknown()).default({}),
  timestamp: z.string().datetime(),
  contextId: z.string().uuid().optional(),
});

export const ReplyMessageSchema = z.object({
  type: z.literal('reply'),
  toMessageId: z.string().uuid(),
  content: z.unknown(),
  contextId: z.string().uuid().optional(),
});

export const MessagePayloadSchema = z.discriminatedUnion('type', [
  BugMessageSchema,
  TaskRequestSchema,
  DataQuerySchema,
  AlertMessageSchema,
  HandoffMessageSchema,
  EventMessageSchema,
  ReplyMessageSchema,
]);

export type MessagePayload = z.infer<typeof MessagePayloadSchema>;

export const MessageSchema = z.object({
  messageId: z.string().uuid(),
  sender: z.string().min(1).max(100),
  recipient: z.string().min(1).max(100),
  payload: MessagePayloadSchema,
  priority: z.enum(MESSAGE_PRIORITIES).default('normal'),
  deliveryTier: z.enum(DELIVERY_TIERS).default('AT_LEAST_ONCE'),
  status: z.enum(MESSAGE_STATUSES).default('pending'),
  sentAt: z.string().datetime(),
  deliveredAt: z.string().datetime().nullable().default(null),
  readAt: z.string().datetime().nullable().default(null),
  ttlSeconds: z.number().int().min(60).max(31536000).default(259200),
  retryCount: z.number().int().min(0).max(10).default(0),
  error: z.string().max(2000).nullable().default(null),
});

export type Message = z.infer<typeof MessageSchema>;

export const SendMessageSchema = z.object({
  recipient: z.string().min(1).max(100),
  payload: MessagePayloadSchema,
  priority: z.enum(MESSAGE_PRIORITIES).default('normal'),
  deliveryTier: z.enum(DELIVERY_TIERS).default('AT_LEAST_ONCE'),
  ttlSeconds: z.number().int().min(60).max(31536000).default(259200),
});

export type SendMessage = z.infer<typeof SendMessageSchema>;

export const AgentRegistrationSchema = z.object({
  agentId: z.string().min(1).max(100),
  department: z.enum(DEPARTMENTS),
  displayName: z.string().min(1).max(200),
  description: z.string().max(1000).default(''),
  roles: z.array(z.string()).default(['worker']),
  maxInboxSize: z.number().int().min(100).max(100000).default(10000),
  allowedRecipients: z.array(z.string()).default([]),
  heartbeatIntervalMs: z.number().int().min(10000).max(3600000).default(60000),
});

export type AgentRegistration = z.infer<typeof AgentRegistrationSchema>;

export const AgentInfoSchema = z.object({
  agentId: z.string(),
  department: z.enum(DEPARTMENTS),
  displayName: z.string(),
  description: z.string(),
  roles: z.array(z.string()),
  maxInboxSize: z.number(),
  allowedRecipients: z.array(z.string()),
  heartbeatIntervalMs: z.number(),
  registeredAt: z.string().datetime(),
  lastHeartbeat: z.string().datetime().nullable().default(null),
  status: z.enum(['active', 'idle', 'zombie', 'paused']).default('active'),
});

export type AgentInfo = z.infer<typeof AgentInfoSchema>;

export const ContextSchema = z.object({
  contextId: z.string().uuid(),
  type: z.enum(['incident', 'task', 'campaign', 'project', 'discussion']),
  title: z.string().min(1).max(500),
  createdBy: z.string().min(1).max(100),
  participantIds: z.array(z.string()).default([]),
  thread: z.array(z.string().uuid()).default([]),
  created: z.string().datetime(),
  resolvedAt: z.string().datetime().nullable().default(null),
  status: z.enum(['active', 'resolved', 'archived']).default('active'),
  metadata: z.record(z.string(), z.unknown()).default({}),
});

export type Context = z.infer<typeof ContextSchema>;

export const CreateContextSchema = z.object({
  type: z.enum(['incident', 'task', 'campaign', 'project', 'discussion']),
  title: z.string().min(1).max(500),
  participantIds: z.array(z.string()).default([]),
  metadata: z.record(z.string(), z.unknown()).default({}),
});

export type CreateContext = z.infer<typeof CreateContextSchema>;

export const DLQEntrySchema = z.object({
  entryId: z.string().uuid(),
  message: MessageSchema,
  reason: z.enum([
    'unknown_recipient',
    'validation_failure',
    'rate_limited',
    'inbox_full',
    'ttl_expired',
    'max_retries_exceeded',
    'recipient_paused',
    'recipient_deleted',
  ]),
  detail: z.string().max(2000).default(''),
  failedAt: z.string().datetime(),
  retryCount: z.number().int().min(0).max(5).default(0),
});

export type DLQEntry = z.infer<typeof DLQEntrySchema>;

export const CommConfigSchema = z.object({
  maxMessagesPerMinutePerAgent: z.number().int().min(1).max(10000).default(100),
  maxUnreadAgeHours: z.number().int().min(1).max(720).default(72),
  maxRetries: z.number().int().min(0).max(10).default(3),
  retryBaseDelayMs: z.number().int().min(100).max(60000).default(1000),
  archiveAfterDays: z.number().int().min(1).max(365).default(90),
  dlqWarningThreshold: z.number().int().min(10).max(100000).default(100),
  dlqCriticalThreshold: z.number().int().min(100).max(500000).default(1000),
  backpressureThreshold: z.number().int().min(100).max(100000).default(1000),
  maxBatchFanOut: z.number().int().min(5).max(500).default(50),
  walFlushIntervalMs: z.number().int().min(50).max(10000).default(200),
  healthCheckIntervalMs: z.number().int().min(1000).max(60000).default(30000),
  zombieAfterHours: z.number().int().min(1).max(720).default(24),
});

export type CommConfig = z.infer<typeof CommConfigSchema>;

export const DEFAULT_COMM_CONFIG: CommConfig = {
  maxMessagesPerMinutePerAgent: 100,
  maxUnreadAgeHours: 72,
  maxRetries: 3,
  retryBaseDelayMs: 1000,
  archiveAfterDays: 90,
  dlqWarningThreshold: 100,
  dlqCriticalThreshold: 1000,
  backpressureThreshold: 1000,
  maxBatchFanOut: 50,
  walFlushIntervalMs: 200,
  healthCheckIntervalMs: 30000,
  zombieAfterHours: 24,
};

export const COMM_DIR = 'comm';
export const COMM_DATA_DIR = 'comm/v1';
export const COMM_REGISTRY_FILE = 'registry.json';
export const COMM_WAL_DIR = 'wal';
export const COMM_DLQ_DIR = 'dlq';
export const COMM_ARCHIVE_DIR = 'archive';
export const COMM_CONTEXTS_DIR = 'contexts';

export function generateMessageId(): string {
  return crypto.randomUUID();
}

export function generateContextId(): string {
  return crypto.randomUUID();
}

export function generateEntryId(): string {
  return crypto.randomUUID();
}

export function getPriorityWeight(priority: MessagePriority): number {
  const weights: Record<MessagePriority, number> = {
    low: 1, normal: 2, high: 3, critical: 4,
  };
  return weights[priority] ?? 2;
}

export function getSeverityWeight(severity: string): number {
  const weights: Record<string, number> = {
    low: 1, medium: 2, high: 3, critical: 4,
    info: 1, warning: 2,
  };
  return weights[severity] ?? 1;
}
