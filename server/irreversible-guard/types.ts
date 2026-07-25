import { z } from 'zod';

export const ACTION_TYPES = [
  'massEmail', 'deployProduction', 'spendOver1K',
  'legalAgreement', 'deleteCustomerData', 'fireAgent',
] as const;
export type ActionType = typeof ACTION_TYPES[number];

export const GUARD_STATUSES = [
  'submitted', 'cooling', 'awaitingConfirmations',
  'approved', 'rejected', 'expired',
] as const;
export type GuardStatus = typeof GUARD_STATUSES[number];

export const CONFIRMATION_TYPES = [
  'typeConfirm', 'desktopConfirm', 'mobileApprove',
  'lawyerReview', 'backupVerify', 'reasonRecord', 'cooldownWait',
] as const;
export type ConfirmationType = typeof CONFIRMATION_TYPES[number];

export const GuardStepSchema = z.object({
  type: z.enum(CONFIRMATION_TYPES),
  label: z.string().min(1),
  required: z.boolean(),
  completedAt: z.string().datetime().nullable().default(null),
  completedBy: z.string().nullable().default(null),
  value: z.string().nullable().default(null),
});
export type GuardStep = z.infer<typeof GuardStepSchema>;

export const GuardActionSchema = z.object({
  id: z.string().min(1),
  actionType: z.enum(ACTION_TYPES),
  status: z.enum(GUARD_STATUSES),
  params: z.record(z.string(), z.unknown()).default({}),
  steps: z.array(GuardStepSchema),
  coolingPeriodEnd: z.string().datetime().nullable().default(null),
  aiAnalysis: z.string().nullable().default(null),
  error: z.string().nullable().default(null),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  metadata: z.record(z.string(), z.unknown()).default({}),
});
export type GuardAction = z.infer<typeof GuardActionSchema>;

export const SubmitActionRequestSchema = z.object({
  actionType: z.enum(ACTION_TYPES),
  params: z.record(z.string(), z.unknown()).optional().default({}),
});
export type SubmitActionRequest = z.infer<typeof SubmitActionRequestSchema>;

export const ConfirmActionRequestSchema = z.object({
  confirmationType: z.enum(CONFIRMATION_TYPES),
  value: z.string().optional(),
  completedBy: z.string().optional(),
});
export type ConfirmActionRequest = z.infer<typeof ConfirmActionRequestSchema>;

export const IrreversibleGuardConfigSchema = z.object({
  dataDir: z.string().optional(),
  maxActions: z.number().int().min(10).max(100000).default(10000),
  flushIntervalMs: z.number().int().min(1000).max(60000).default(5000),
  model: z.string().default('claude-sonnet-5'),
  taskType: z.string().default('normal'),
});
export type IrreversibleGuardConfig = z.infer<typeof IrreversibleGuardConfigSchema>;

export const DEFAULT_CONFIG: IrreversibleGuardConfig = {
  maxActions: 10000,
  flushIntervalMs: 5000,
  model: 'claude-sonnet-5',
  taskType: 'normal',
};

export const ActionFilterSchema = z.object({
  limit: z.number().int().min(1).max(1000).default(50),
  offset: z.number().int().min(0).default(0),
  status: z.enum(GUARD_STATUSES).optional(),
  actionType: z.enum(ACTION_TYPES).optional(),
});
export type ActionFilter = z.infer<typeof ActionFilterSchema>;

export interface ActionTypeDefinition {
  actionType: ActionType;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  steps: ConfirmationType[];
  coolingPeriodMs: number;
  requiresAiReview: boolean;
  description: string;
}

export const ACTION_TYPE_DEFINITIONS: Record<ActionType, ActionTypeDefinition> = {
  massEmail: {
    actionType: 'massEmail',
    riskLevel: 'high',
    steps: ['typeConfirm'],
    coolingPeriodMs: 0,
    requiresAiReview: false,
    description: 'Send email to 10K+ customers',
  },
  deployProduction: {
    actionType: 'deployProduction',
    riskLevel: 'critical',
    steps: ['desktopConfirm', 'mobileApprove'],
    coolingPeriodMs: 0,
    requiresAiReview: false,
    description: 'Deploy to production environment',
  },
  spendOver1K: {
    actionType: 'spendOver1K',
    riskLevel: 'medium',
    steps: ['cooldownWait'],
    coolingPeriodMs: 86400000,
    requiresAiReview: false,
    description: 'Spend more than $1,000',
  },
  legalAgreement: {
    actionType: 'legalAgreement',
    riskLevel: 'critical',
    steps: ['lawyerReview'],
    coolingPeriodMs: 0,
    requiresAiReview: true,
    description: 'Sign a legal agreement',
  },
  deleteCustomerData: {
    actionType: 'deleteCustomerData',
    riskLevel: 'critical',
    steps: ['typeConfirm', 'typeConfirm', 'typeConfirm', 'backupVerify'],
    coolingPeriodMs: 0,
    requiresAiReview: false,
    description: 'Delete customer data',
  },
  fireAgent: {
    actionType: 'fireAgent',
    riskLevel: 'high',
    steps: ['reasonRecord', 'typeConfirm'],
    coolingPeriodMs: 0,
    requiresAiReview: false,
    description: 'Fire or suspend an AI agent',
  },
};

export const GUARD_STATUS_TRANSITIONS: Record<GuardStatus, GuardStatus[]> = {
  submitted: ['cooling', 'awaitingConfirmations', 'rejected'],
  cooling: ['awaitingConfirmations', 'expired', 'rejected'],
  awaitingConfirmations: ['approved', 'rejected'],
  approved: [],
  rejected: [],
  expired: [],
};

export function generateGuardId(): string {
  return crypto.randomUUID();
}

export function isCoolingExpired(coolingPeriodEnd: string | null): boolean {
  if (!coolingPeriodEnd) return true;
  return new Date(coolingPeriodEnd).getTime() <= Date.now();
}

export function canTransition(from: GuardStatus, to: GuardStatus): boolean {
  return GUARD_STATUS_TRANSITIONS[from].includes(to);
}
