import { z } from 'zod';

export const ABSENCE_LEVELS = ['active', 'vacation', 'extended'] as const;
export type AbsenceLevel = typeof ABSENCE_LEVELS[number];

export const TRIGGER_TYPES = ['manual', 'auto'] as const;
export type TriggerType = typeof TRIGGER_TYPES[number];

export const DECISION_RISK = ['safe', 'risky', 'critical'] as const;
export type DecisionRisk = typeof DECISION_RISK[number];

export const DECISION_ACTION = ['allowed', 'deferred', 'blocked'] as const;
export type DecisionAction = typeof DECISION_ACTION[number];

export const AbsenceRecordSchema = z.object({
  id: z.string().min(1),
  level: z.enum(ABSENCE_LEVELS),
  startedAt: z.string().datetime(),
  expectedEndAt: z.string().datetime().nullable().default(null),
  actualEndAt: z.string().datetime().nullable().default(null),
  notes: z.string().default(''),
  triggeredBy: z.enum(TRIGGER_TYPES).default('manual'),
  autoRespondMessage: z.string().default(''),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type AbsenceRecord = z.infer<typeof AbsenceRecordSchema>;

export const DecisionRecordSchema = z.object({
  id: z.string().min(1),
  absenceId: z.string().min(1),
  title: z.string().min(1),
  description: z.string().default(''),
  risk: z.enum(DECISION_RISK),
  action: z.enum(DECISION_ACTION),
  reason: z.string().default(''),
  category: z.string().default('general'),
  amount: z.number().optional(),
  createdAt: z.string().datetime(),
});
export type DecisionRecord = z.infer<typeof DecisionRecordSchema>;

export const SpendingRecordSchema = z.object({
  id: z.string().min(1),
  absenceId: z.string().min(1),
  amount: z.number().min(0),
  category: z.string().min(1),
  description: z.string().default(''),
  approved: z.boolean(),
  reason: z.string().default(''),
  createdAt: z.string().datetime(),
});
export type SpendingRecord = z.infer<typeof SpendingRecordSchema>;

export const WeeklyReportSchema = z.object({
  id: z.string().min(1),
  absenceId: z.string().min(1),
  periodStart: z.string().datetime(),
  periodEnd: z.string().datetime(),
  decisionsCount: z.number().int().min(0).default(0),
  spendingTotal: z.number().min(0).default(0),
  customersHealthy: z.boolean().default(true),
  summary: z.string().default(''),
  createdAt: z.string().datetime(),
});
export type WeeklyReportRecord = z.infer<typeof WeeklyReportSchema>;

export const FounderAbsenceConfigSchema = z.object({
  dataDir: z.string().optional(),
  maxRecords: z.number().int().min(10).max(100000).default(10000),
  flushIntervalMs: z.number().int().min(1000).max(60000).default(5000),
  emergencyContactName: z.string().default(''),
  emergencyContactEmail: z.string().default(''),
  emergencyContactPhone: z.string().default(''),
  vacationSpendingLimit: z.number().min(0).default(500),
  extendedSpendingLimit: z.number().min(0).default(100),
  vacationTransactionLimit: z.number().min(0).default(200),
  extendedTransactionLimit: z.number().min(0).default(50),
  defaultAutoRespondMessage: z.string().default('Thank you for your message. I am currently away and will respond as soon as possible.'),
});
export type FounderAbsenceConfig = z.infer<typeof FounderAbsenceConfigSchema>;

export const DEFAULT_CONFIG: FounderAbsenceConfig = {
  maxRecords: 10000,
  flushIntervalMs: 5000,
  emergencyContactName: '',
  emergencyContactEmail: '',
  emergencyContactPhone: '',
  vacationSpendingLimit: 500,
  extendedSpendingLimit: 100,
  vacationTransactionLimit: 200,
  extendedTransactionLimit: 50,
  defaultAutoRespondMessage: 'Thank you for your message. I am currently away and will respond as soon as possible.',
};

export interface ModeDefinition {
  level: AbsenceLevel;
  label: string;
  description: string;
  spendingLimit: number;
  transactionLimit: number;
  decisionMode: 'allow' | 'defer' | 'block';
  customerAcquisition: boolean;
  customerMaintenance: boolean;
  scalingAllowed: boolean;
  newInitiatives: boolean;
  autoRespondCustomers: boolean;
  autoRespondMessage: string;
  weeklyReport: boolean;
  emergencyContact: boolean;
  minDurationMs: number;
  maxDurationMs: number | null;
}

export const MODE_DEFINITIONS: Record<AbsenceLevel, ModeDefinition> = {
  active: {
    level: 'active',
    label: 'Active',
    description: 'Founder is present. Normal operations with full authority.',
    spendingLimit: Infinity,
    transactionLimit: Infinity,
    decisionMode: 'allow',
    customerAcquisition: true,
    customerMaintenance: true,
    scalingAllowed: true,
    newInitiatives: true,
    autoRespondCustomers: false,
    autoRespondMessage: '',
    weeklyReport: false,
    emergencyContact: false,
    minDurationMs: 0,
    maxDurationMs: null,
  },
  vacation: {
    level: 'vacation',
    label: 'Vacation',
    description: 'Short absence (3-14 days). Capped spending, defer risky decisions, maintain customers, pause scaling.',
    spendingLimit: 500,
    transactionLimit: 200,
    decisionMode: 'defer',
    customerAcquisition: false,
    customerMaintenance: true,
    scalingAllowed: false,
    newInitiatives: false,
    autoRespondCustomers: true,
    autoRespondMessage: 'I am currently away and will respond when I return.',
    weeklyReport: false,
    emergencyContact: false,
    minDurationMs: 3 * 24 * 60 * 60 * 1000,
    maxDurationMs: 14 * 24 * 60 * 60 * 1000,
  },
  extended: {
    level: 'extended',
    label: 'Extended Absence',
    description: 'Long absence (14-90 days). Minimal spending, block risky decisions, customer autopilot, freeze scaling.',
    spendingLimit: 100,
    transactionLimit: 50,
    decisionMode: 'block',
    customerAcquisition: false,
    customerMaintenance: true,
    scalingAllowed: false,
    newInitiatives: false,
    autoRespondCustomers: true,
    autoRespondMessage: 'Thank you for your message. I am currently unavailable due to an extended absence. Your inquiry has been logged and will be reviewed upon my return.',
    weeklyReport: true,
    emergencyContact: true,
    minDurationMs: 14 * 24 * 60 * 60 * 1000,
    maxDurationMs: 90 * 24 * 60 * 60 * 1000,
  },
};

export const MODE_TRANSITIONS: Record<AbsenceLevel, AbsenceLevel[]> = {
  active: ['vacation', 'extended'],
  vacation: ['active', 'extended'],
  extended: ['active'],
};

export const SetAbsenceSchema = z.object({
  level: z.enum(ABSENCE_LEVELS),
  notes: z.string().optional().default(''),
  triggeredBy: z.enum(TRIGGER_TYPES).optional().default('manual'),
  autoRespondMessage: z.string().optional(),
  expectedEndAt: z.string().datetime().optional(),
});
export type SetAbsenceRequest = z.infer<typeof SetAbsenceSchema>;

export const UpdateConfigSchema = z.object({
  emergencyContactName: z.string().optional(),
  emergencyContactEmail: z.string().optional(),
  emergencyContactPhone: z.string().optional(),
  vacationSpendingLimit: z.number().min(0).optional(),
  extendedSpendingLimit: z.number().min(0).optional(),
  vacationTransactionLimit: z.number().min(0).optional(),
  extendedTransactionLimit: z.number().min(0).optional(),
  defaultAutoRespondMessage: z.string().optional(),
  flushIntervalMs: z.number().int().min(1000).max(60000).optional(),
});
export type UpdateConfigRequest = z.infer<typeof UpdateConfigSchema>;

export const EvaluateDecisionSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional().default(''),
  risk: z.enum(DECISION_RISK),
  category: z.string().optional().default('general'),
  amount: z.number().min(0).optional(),
});
export type EvaluateDecisionRequest = z.infer<typeof EvaluateDecisionSchema>;

export const SpendingRequestSchema = z.object({
  amount: z.number().min(0),
  category: z.string().min(1),
  description: z.string().optional().default(''),
});
export type SpendingRequest = z.infer<typeof SpendingRequestSchema>;

export const WeeklyReportSummarySchema = z.object({
  summary: z.string().min(1),
  decisionsCount: z.number().int().min(0).optional().default(0),
  spendingTotal: z.number().min(0).optional().default(0),
  customersHealthy: z.boolean().optional().default(true),
});
export type WeeklyReportSummaryRequest = z.infer<typeof WeeklyReportSummarySchema>;

export const AbsenceFilterSchema = z.object({
  limit: z.number().int().min(1).max(1000).default(50),
  offset: z.number().int().min(0).default(0),
  level: z.enum(ABSENCE_LEVELS).optional(),
});
export type AbsenceFilter = z.infer<typeof AbsenceFilterSchema>;

export function generateAbsenceId(): string {
  return crypto.randomUUID();
}

export function canTransition(from: AbsenceLevel, to: AbsenceLevel): boolean {
  if (from === to) return true;
  return MODE_TRANSITIONS[from].includes(to);
}

export function getModeDefinition(level: AbsenceLevel): ModeDefinition {
  return MODE_DEFINITIONS[level];
}
