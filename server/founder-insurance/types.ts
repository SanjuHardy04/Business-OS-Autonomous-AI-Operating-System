import { z } from 'zod';

export const STATUS_MODES = [
  'available',
  'sleeping',
  'sick',
  'hospitalized',
  'permanent',
] as const;
export type StatusMode = typeof STATUS_MODES[number];

export const TRIGGER_TYPES = ['manual', 'auto'] as const;
export type TriggerType = typeof TRIGGER_TYPES[number];

export const FounderStatusRecordSchema = z.object({
  id: z.string().min(1),
  mode: z.enum(STATUS_MODES),
  startedAt: z.string().datetime(),
  expectedEndAt: z.string().datetime().nullable().default(null),
  actualEndAt: z.string().datetime().nullable().default(null),
  notes: z.string().default(''),
  triggeredBy: z.enum(TRIGGER_TYPES).default('manual'),
  autoRespondMessage: z.string().default(''),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type FounderStatusRecord = z.infer<typeof FounderStatusRecordSchema>;

export const HandoverRecordSchema = z.object({
  id: z.string().min(1),
  statusId: z.string().min(1),
  emergencyContactName: z.string().default(''),
  emergencyContactEmail: z.string().default(''),
  emergencyContactPhone: z.string().default(''),
  notifiedAt: z.string().datetime().nullable().default(null),
  dataExportRequested: z.boolean().default(false),
  dataExportCompletedAt: z.string().datetime().nullable().default(null),
  notes: z.string().default(''),
  createdAt: z.string().datetime(),
});
export type HandoverRecord = z.infer<typeof HandoverRecordSchema>;

export const DigestRecordSchema = z.object({
  id: z.string().min(1),
  statusId: z.string().min(1),
  periodStart: z.string().datetime(),
  periodEnd: z.string().datetime(),
  summary: z.string().default(''),
  events: z.array(z.string()).default([]),
  createdAt: z.string().datetime(),
});
export type DigestRecord = z.infer<typeof DigestRecordSchema>;

export const FounderInsuranceConfigSchema = z.object({
  dataDir: z.string().optional(),
  maxRecords: z.number().int().min(10).max(100000).default(10000),
  flushIntervalMs: z.number().int().min(1000).max(60000).default(5000),
  emergencyContactName: z.string().default(''),
  emergencyContactEmail: z.string().default(''),
  emergencyContactPhone: z.string().default(''),
  defaultSleepHours: z.number().min(1).max(72).default(8),
  defaultSickDays: z.number().min(1).max(30).default(7),
  defaultHospitalizedDays: z.number().min(1).max(180).default(30),
  conservativeSpendingLimit: z.number().min(0).default(100),
  defaultAutoRespondMessage: z.string().default('Thank you for your message. I am currently unavailable and will respond as soon as possible.'),
});
export type FounderInsuranceConfig = z.infer<typeof FounderInsuranceConfigSchema>;

export const DEFAULT_CONFIG: FounderInsuranceConfig = {
  maxRecords: 10000,
  flushIntervalMs: 5000,
  emergencyContactName: '',
  emergencyContactEmail: '',
  emergencyContactPhone: '',
  defaultSleepHours: 8,
  defaultSickDays: 7,
  defaultHospitalizedDays: 30,
  conservativeSpendingLimit: 100,
  defaultAutoRespondMessage: 'Thank you for your message. I am currently unavailable and will respond as soon as possible.',
};

export interface ModeDefinition {
  mode: StatusMode;
  label: string;
  description: string;
  autoMode: boolean;
  newInitiatives: boolean;
  conservativeSpending: boolean;
  freezeSpending: boolean;
  autoRespond: boolean;
  autoRespondMessage: string;
  emergencyOnly: boolean;
  weeklyDigest: boolean;
  notifyEmergencyContact: boolean;
  prepareDataExport: boolean;
  handoverTriggered: boolean;
  minDurationMs: number;
  maxDurationMs: number | null;
}

export const MODE_DEFINITIONS: Record<StatusMode, ModeDefinition> = {
  available: {
    mode: 'available',
    label: 'Available',
    description: 'Founder is fully available. Normal operations.',
    autoMode: true,
    newInitiatives: true,
    conservativeSpending: false,
    freezeSpending: false,
    autoRespond: false,
    autoRespondMessage: '',
    emergencyOnly: false,
    weeklyDigest: false,
    notifyEmergencyContact: false,
    prepareDataExport: false,
    handoverTriggered: false,
    minDurationMs: 0,
    maxDurationMs: null,
  },
  sleeping: {
    mode: 'sleeping',
    label: 'Sleeping / Weekend',
    description: 'Short-term unavailability (8-48 hours). Auto-mode with emergency-only interruptions.',
    autoMode: true,
    newInitiatives: false,
    conservativeSpending: false,
    freezeSpending: false,
    autoRespond: true,
    autoRespondMessage: 'I am currently away and will respond when I return.',
    emergencyOnly: true,
    weeklyDigest: false,
    notifyEmergencyContact: false,
    prepareDataExport: false,
    handoverTriggered: false,
    minDurationMs: 8 * 60 * 60 * 1000,
    maxDurationMs: 48 * 60 * 60 * 1000,
  },
  sick: {
    mode: 'sick',
    label: 'Sick Leave',
    description: 'Medium-term unavailability (3-14 days). Conservative mode with weekly digest.',
    autoMode: true,
    newInitiatives: false,
    conservativeSpending: true,
    freezeSpending: false,
    autoRespond: true,
    autoRespondMessage: 'I am currently on leave and will respond when I return.',
    emergencyOnly: false,
    weeklyDigest: true,
    notifyEmergencyContact: false,
    prepareDataExport: false,
    handoverTriggered: false,
    minDurationMs: 3 * 24 * 60 * 60 * 1000,
    maxDurationMs: 14 * 24 * 60 * 60 * 1000,
  },
  hospitalized: {
    mode: 'hospitalized',
    label: 'Hospitalized',
    description: 'Long-term unavailability (14-90 days). Survival mode: freeze spending, auto-respond, no commitments.',
    autoMode: true,
    newInitiatives: false,
    conservativeSpending: false,
    freezeSpending: true,
    autoRespond: true,
    autoRespondMessage: 'I am currently unavailable due to a medical situation. I will respond when I am able.',
    emergencyOnly: false,
    weeklyDigest: false,
    notifyEmergencyContact: true,
    prepareDataExport: false,
    handoverTriggered: false,
    minDurationMs: 14 * 24 * 60 * 60 * 1000,
    maxDurationMs: 90 * 24 * 60 * 60 * 1000,
  },
  permanent: {
    mode: 'permanent',
    label: 'Permanent Incapacity',
    description: 'Permanent unavailability (>90 days). Trigger handover, notify emergency contact, export data.',
    autoMode: true,
    newInitiatives: false,
    conservativeSpending: false,
    freezeSpending: true,
    autoRespond: true,
    autoRespondMessage: 'I am permanently unavailable. Please contact my emergency contact for urgent matters.',
    emergencyOnly: false,
    weeklyDigest: false,
    notifyEmergencyContact: true,
    prepareDataExport: true,
    handoverTriggered: false,
    minDurationMs: 90 * 24 * 60 * 60 * 1000,
    maxDurationMs: null,
  },
};

export const MODE_TRANSITIONS: Record<StatusMode, StatusMode[]> = {
  available: ['sleeping', 'sick', 'hospitalized', 'permanent'],
  sleeping: ['available', 'sick', 'hospitalized', 'permanent'],
  sick: ['available', 'sleeping', 'hospitalized', 'permanent'],
  hospitalized: ['available', 'sleeping', 'sick', 'permanent'],
  permanent: [],
};

export const SetStatusSchema = z.object({
  mode: z.enum(STATUS_MODES),
  notes: z.string().optional().default(''),
  triggeredBy: z.enum(TRIGGER_TYPES).optional().default('manual'),
  autoRespondMessage: z.string().optional(),
});
export type SetStatusRequest = z.infer<typeof SetStatusSchema>;

export const UpdateConfigSchema = z.object({
  emergencyContactName: z.string().optional(),
  emergencyContactEmail: z.string().optional(),
  emergencyContactPhone: z.string().optional(),
  defaultSleepHours: z.number().min(1).max(72).optional(),
  defaultSickDays: z.number().min(1).max(30).optional(),
  defaultHospitalizedDays: z.number().min(1).max(180).optional(),
  conservativeSpendingLimit: z.number().min(0).optional(),
  defaultAutoRespondMessage: z.string().optional(),
});
export type UpdateConfigRequest = z.infer<typeof UpdateConfigSchema>;

export const DigestSummarySchema = z.object({
  summary: z.string().min(1),
  events: z.array(z.string()).optional().default([]),
});
export type DigestSummaryRequest = z.infer<typeof DigestSummarySchema>;

export const StatusFilterSchema = z.object({
  limit: z.number().int().min(1).max(1000).default(50),
  offset: z.number().int().min(0).default(0),
  mode: z.enum(STATUS_MODES).optional(),
});
export type StatusFilter = z.infer<typeof StatusFilterSchema>;

export function generateFounderId(): string {
  return crypto.randomUUID();
}

export function canTransition(from: StatusMode, to: StatusMode): boolean {
  if (from === to) return true;
  return MODE_TRANSITIONS[from].includes(to);
}

export function getExpectedModeDurationMs(mode: StatusMode, config: FounderInsuranceConfig): number {
  switch (mode) {
    case 'sleeping': return config.defaultSleepHours * 60 * 60 * 1000;
    case 'sick': return config.defaultSickDays * 24 * 60 * 60 * 1000;
    case 'hospitalized': return config.defaultHospitalizedDays * 24 * 60 * 60 * 1000;
    default: return 0;
  }
}

export function formatModeDuration(ms: number): string {
  if (ms <= 0) return 'indefinite';
  const totalMinutes = Math.floor(ms / 60000);
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const hours = Math.floor(totalMinutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return `${days}d`;
}
