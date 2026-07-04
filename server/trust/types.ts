import { z } from 'zod';

export const TRUST_LEVELS = ['L1', 'L2', 'L3', 'L4', 'L5'] as const;
export type TrustLevel = typeof TRUST_LEVELS[number];

export const TRUST_LEVEL_ORDER: Record<TrustLevel, number> = { L1: 1, L2: 2, L3: 3, L4: 4, L5: 5 };
export const TRUST_LEVEL_FROM_ORDER: Record<number, TrustLevel> = { 1: 'L1', 2: 'L2', 3: 'L3', 4: 'L4', 5: 'L5' };

export const TRUST_FILE = 'trust.json';
export const TRUST_EVENTS_FILE = 'trust-events.json';
export const MAX_TRUST_EVENTS = 10000;

export const PROMOTION_REQUIREMENTS = {
  'L1': {
    label: 'Read Only',
    nextLevel: 'L2' as TrustLevel,
    minObservationCycles: 10,
    description: 'Complete observation cycles and understand role',
  },
  'L2': {
    label: 'Draft & Suggest',
    nextLevel: 'L3' as TrustLevel,
    minDrafts: 100,
    minApprovalRate: 0.95,
    description: '100+ drafts with ≥95% approval rate, zero violations',
  },
  'L3': {
    label: 'Auto Low-Risk',
    nextLevel: 'L4' as TrustLevel,
    minActions: 500,
    minApprovalRate: 0.97,
    description: '500+ actions with ≥97% approval rate, zero incidents',
  },
  'L4': {
    label: 'Auto Medium-Risk',
    nextLevel: 'L5' as TrustLevel,
    minActions: 1000,
    minApprovalRate: 0.99,
    description: '1000+ actions with ≥99% approval rate, zero incidents, founder approval',
  },
  'L5': {
    label: 'Full Autonomous',
    nextLevel: null,
    minActions: 0,
    minApprovalRate: 0,
    description: 'Maximum trust level',
  },
} as const;

export const DEMOTION_THRESHOLDS = {
  approvalRateDrop1: 0.85,
  approvalRateDrop2: 0.70,
  maxPolicyViolationsWarn: 1,
  maxPolicyViolationsBlock: 1,
  maxSecurityIncidents: 0,
  maxCustomerComplaints: 1,
  maxFinancialLosses: 0,
  maxDemotionsInWindow: 3,
  demotionWindowHours: 168,
  lockHoursAfterYoYo: 24,
} as const;

export const LevelChangeEventSchema = z.object({
  agentId: z.string(),
  agentName: z.string(),
  from: z.enum(TRUST_LEVELS),
  to: z.enum(TRUST_LEVELS),
  reason: z.string(),
  trigger: z.enum(['auto_promote', 'auto_demote', 'manual_promote', 'manual_demote', 'founder_approve', 'founder_reject', 'yoyo_lock', 'system_fallback']),
  auto: z.boolean(),
  details: z.string().default(''),
  timestamp: z.string(),
});

export type LevelChangeEvent = z.infer<typeof LevelChangeEventSchema>;

export const TrustStatsSchema = z.object({
  totalDrafts: z.number().default(0),
  approvedDrafts: z.number().default(0),
  rejectedDrafts: z.number().default(0),
  approvalRate: z.number().default(0),
  autoActions: z.number().default(0),
  autoSuccesses: z.number().default(0),
  autoFailures: z.number().default(0),
  policyViolations: z.number().default(0),
  securityIncidents: z.number().default(0),
  customerComplaints: z.number().default(0),
  financialLosses: z.number().default(0),
  lastActionTime: z.string().nullable().default(null),
  lastPromotionCheck: z.string().nullable().default(null),
});

export type TrustStats = z.infer<typeof TrustStatsSchema>;

export const TrustProfileSchema = z.object({
  agentId: z.string(),
  agentName: z.string(),
  currentLevel: z.enum(TRUST_LEVELS).default('L1'),
  currentLevelSince: z.string(),
  highestLevel: z.enum(TRUST_LEVELS).default('L1'),
  lowestLevel: z.enum(TRUST_LEVELS).default('L1'),
  promotionCount: z.number().default(0),
  demotionCount: z.number().default(0),
  frozen: z.boolean().default(false),
  frozenUntil: z.string().nullable().default(null),
  maxLevel: z.enum(TRUST_LEVELS).nullable().default(null),
  minLevel: z.enum(TRUST_LEVELS).nullable().default(null),
  stats: TrustStatsSchema,
  history: z.array(LevelChangeEventSchema).default([]),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type TrustProfile = z.infer<typeof TrustProfileSchema>;

export const CreateTrustProfileSchema = z.object({
  agentId: z.string().min(1),
  agentName: z.string().min(1),
  currentLevel: z.enum(TRUST_LEVELS).default('L1'),
  maxLevel: z.enum(TRUST_LEVELS).nullable().default(null),
  minLevel: z.enum(TRUST_LEVELS).nullable().default(null),
});

export const TrustConfigUpdateSchema = z.object({
  maxLevel: z.enum(TRUST_LEVELS).nullable().optional(),
  minLevel: z.enum(TRUST_LEVELS).nullable().optional(),
  frozen: z.boolean().optional(),
  frozenUntil: z.string().nullable().optional(),
});

export const RecordActionSchema = z.object({
  agentId: z.string().min(1),
  actionType: z.enum(['draft', 'auto_action', 'policy_violation', 'security_incident', 'customer_complaint', 'financial_loss']),
  approved: z.boolean().optional(),
  details: z.string().default(''),
});

export function generateTrustId(): string {
  return `trust-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export const TRUST_LEVEL_LABELS: Record<TrustLevel, string> = {
  L1: 'Read Only',
  L2: 'Draft & Suggest',
  L3: 'Auto Low-Risk',
  L4: 'Auto Medium-Risk',
  L5: 'Full Autonomous',
};

export const TRUST_LEVEL_COLORS: Record<TrustLevel, string> = {
  L1: 'bg-red-100 dark:bg-red-950/30 text-red-700 dark:text-red-300 border-red-200 dark:border-red-500/30',
  L2: 'bg-amber-100 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
  L3: 'bg-emerald-100 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
  L4: 'bg-blue-100 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30',
  L5: 'bg-purple-100 dark:bg-purple-950/30 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-500/30',
};

export const TRUST_LEVEL_BADGES: Record<TrustLevel, string> = {
  L1: '🔴',
  L2: '🟡',
  L3: '🟢',
  L4: '🔵',
  L5: '💎',
};
