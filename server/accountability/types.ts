import { z } from 'zod';

export const ACCOUNTABILITY_FILE = 'accountability-state.json';
export const ACCOUNTABILITY_EVENTS_FILE = 'accountability-events.json';
export const MAX_ACCOUNTABILITY_EVENTS = 50000;
export const DEFAULT_CALC_INTERVAL_MS = 300000;
export const SCORE_WINDOW_DAYS = 30;
export const MIN_CONFIDENCE_ACTIONS = 50;
export const BASELINE_SCORE = 6;
export const STALE_DAYS_THRESHOLD = 7;
export const STALE_DECAY_PER_DAY = 0.1;
export const OSCILLATION_THRESHOLD = 2.5;
export const OSCILLATION_PENALTY = 0.5;

export const MetricEventSchema = z.object({
  id: z.string(),
  agentId: z.string().min(1),
  metricType: z.enum([
    'approval', 'correction', 'escalation_false', 'escalation_missed',
    'cost_efficiency', 'founder_rating', 'incident_critical',
    'incident_major', 'incident_minor', 'model_usage', 'collision',
  ]),
  value: z.number(),
  timestamp: z.string(),
  details: z.string().default(''),
});

export type MetricEvent = z.infer<typeof MetricEventSchema>;

export const MetricScoresSchema = z.object({
  approvalRate: z.number().min(0).max(10),
  correctionRate: z.number().min(0).max(10),
  escalationQuality: z.number().min(0).max(10),
  costEfficiency: z.number().min(0).max(10),
  founderSatisfaction: z.number().min(0).max(10),
  incidentInvolvement: z.number().min(0).max(10),
});

export type MetricScores = z.infer<typeof MetricScoresSchema>;

export const MetricMetadataSchema = z.object({
  approvalRate: z.object({ samples: z.number(), weight: z.number() }),
  correctionRate: z.object({ samples: z.number(), weight: z.number() }),
  escalationQuality: z.object({ samples: z.number(), weight: z.number() }),
  costEfficiency: z.object({ samples: z.number(), weight: z.number() }),
  founderSatisfaction: z.object({ samples: z.number(), weight: z.number() }),
  incidentInvolvement: z.object({ samples: z.number(), weight: z.number() }),
});

export type MetricMetadata = z.infer<typeof MetricMetadataSchema>;

export const WarningSeverityEnum = z.enum(['info', 'warning', 'critical']);
export type WarningSeverity = z.infer<typeof WarningSeverityEnum>;

export const AutoActionEnum = z.enum([
  'none', 'confidence_penalty', 'oscillation_penalty', 'freeze',
  'pause_calculation', 'flag_review', 'decay_score',
]);
export type AutoAction = z.infer<typeof AutoActionEnum>;

export const ScenarioWarningSchema = z.object({
  type: z.string(),
  severity: WarningSeverityEnum,
  message: z.string(),
  autoAction: AutoActionEnum.default('none'),
  detectedAt: z.string(),
  details: z.record(z.string(), z.unknown()).default({}),
});

export type ScenarioWarning = z.infer<typeof ScenarioWarningSchema>;

export const ScoreSnapshotSchema = z.object({
  timestamp: z.string(),
  finalScore: z.number().min(0).max(10),
  rawScore: z.number().min(0).max(10),
  metrics: MetricScoresSchema,
  metadata: MetricMetadataSchema,
  confidenceModifier: z.number().min(0).max(1),
  thresholdStatus: z.enum(['elite', 'normal', 'warning', 'reduced', 'locked']),
  oscillationDetected: z.boolean().default(false),
  anomalyDetected: z.boolean().default(false),
  scoreWarnings: z.array(ScenarioWarningSchema).default([]),
});

export type ScoreSnapshot = z.infer<typeof ScoreSnapshotSchema>;

export const AccountabilityProfileSchema = z.object({
  agentId: z.string().min(1),
  agentName: z.string(),
  currentScore: z.number().min(0).max(10).default(BASELINE_SCORE),
  previousScore: z.number().min(0).max(10).default(BASELINE_SCORE),
  currentThreshold: z.enum(['elite', 'normal', 'warning', 'reduced', 'locked']).default('normal'),
  lastCalculationTime: z.string(),
  scoreHistory: z.array(ScoreSnapshotSchema).default([]),
  metricBuckets: z.object({
    approvalEvents: z.array(MetricEventSchema).default([]),
    correctionEvents: z.array(MetricEventSchema).default([]),
    escalationEvents: z.array(MetricEventSchema).default([]),
    costEvents: z.array(MetricEventSchema).default([]),
    ratingEvents: z.array(MetricEventSchema).default([]),
    incidentEvents: z.array(MetricEventSchema).default([]),
  }).default({
    approvalEvents: [],
    correctionEvents: [],
    escalationEvents: [],
    costEvents: [],
    ratingEvents: [],
    incidentEvents: [],
  }),
  zombieDetected: z.boolean().default(false),
  frozen: z.boolean().default(false),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type AccountabilityProfile = z.infer<typeof AccountabilityProfileSchema>;

export const AccountabilityConfigSchema = z.object({
  calculationIntervalMs: z.number().default(DEFAULT_CALC_INTERVAL_MS),
  scoreBaseline: z.number().min(1).max(10).default(BASELINE_SCORE),
  confidenceThreshold: z.number().min(10).max(500).default(MIN_CONFIDENCE_ACTIONS),
  eliteThreshold: z.number().min(1).max(10).default(9.0),
  normalThreshold: z.number().min(1).max(10).default(7.0),
  warningThreshold: z.number().min(1).max(10).default(6.0),
  lockThreshold: z.number().min(1).max(10).default(4.0),
  weights: z.object({
    approvalRate: z.number().min(0).max(1).default(0.25),
    correctionRate: z.number().min(0).max(1).default(0.15),
    escalationQuality: z.number().min(0).max(1).default(0.15),
    costEfficiency: z.number().min(0).max(1).default(0.20),
    founderSatisfaction: z.number().min(0).max(1).default(0.15),
    incidentInvolvement: z.number().min(0).max(1).default(0.10),
  }),
  staleDaysThreshold: z.number().default(STALE_DAYS_THRESHOLD),
  staleDecayPerDay: z.number().default(STALE_DECAY_PER_DAY),
  oscillationThreshold: z.number().default(OSCILLATION_THRESHOLD),
  oscillationPenalty: z.number().default(OSCILLATION_PENALTY),
  lowCountPenalty: z.boolean().default(true),
});

export type AccountabilityConfig = z.infer<typeof AccountabilityConfigSchema>;

export const DEFAULT_WEIGHTS = {
  approvalRate: 0.25,
  correctionRate: 0.15,
  escalationQuality: 0.15,
  costEfficiency: 0.20,
  founderSatisfaction: 0.15,
  incidentInvolvement: 0.10,
};

export const THRESHOLD_LABELS: Record<string, string> = {
  elite: 'Elite',
  normal: 'Normal',
  warning: 'Warning',
  reduced: 'Reduced',
  locked: 'Locked',
};

export const THRESHOLD_COLORS: Record<string, string> = {
  elite: 'bg-emerald-100 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
  normal: 'bg-blue-100 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30',
  warning: 'bg-amber-100 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
  reduced: 'bg-orange-100 dark:bg-orange-950/30 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-500/30',
  locked: 'bg-red-100 dark:bg-red-950/30 text-red-700 dark:text-red-300 border-red-200 dark:border-red-500/30',
};

export const THRESHOLD_BADGES: Record<string, string> = {
  elite: '🟢',
  normal: '🔵',
  warning: '🟡',
  reduced: '🟠',
  locked: '🔴',
};

export function generateMetricId(): string {
  return `me-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}
