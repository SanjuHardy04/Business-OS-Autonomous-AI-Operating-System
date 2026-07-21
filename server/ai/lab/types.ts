import { z } from 'zod';

export const TaskTypeEnum = z.enum(['micro', 'tiny', 'brief', 'normal', 'long', 'complex', 'reasoning']);
export type TaskType = z.infer<typeof TaskTypeEnum>;

export const TIERS: TaskType[] = ['micro', 'tiny', 'brief', 'normal', 'long', 'complex', 'reasoning'];

export const MetricNameEnum = z.enum([
  'accuracy', 'speed', 'costEfficiency', 'reliability', 'reasoning', 'hallucinationRate', 'drift',
]);
export type MetricName = z.infer<typeof MetricNameEnum>;

export const MetricSchema = z.object({
  name: MetricNameEnum,
  value: z.number().min(0).max(100),
  weight: z.number().min(0).max(1),
  samples: z.number().min(0),
});
export type Metric = z.infer<typeof MetricSchema>;

export const ModelScoreSchema = z.object({
  model: z.string(),
  provider: z.string(),
  taskType: TaskTypeEnum,
  metrics: z.array(MetricSchema),
  totalScore: z.number().min(0).max(100),
  rank: z.number().min(0),
  timestamp: z.string(),
  benchmarkId: z.string(),
});
export type ModelScore = z.infer<typeof ModelScoreSchema>;

export const LabConfigSchema = z.object({
  enabled: z.boolean().default(true),
  evalIntervalMs: z.number().default(21_600_000),
  promptsPerTask: z.number().min(10).max(500).default(200),
  driftThreshold: z.number().min(0).max(100).default(10),
  cooldownMs: z.number().default(172_800_000),
  maxConcurrentEvals: z.number().default(10),
  autoDemoteEnabled: z.boolean().default(true),
  autoRestoreEnabled: z.boolean().default(true),
  autoRestoreStableHours: z.number().default(24),
  perfectPlayerThreshold: z.number().min(95).max(100).default(98),
  emergencyFreezeEnabled: z.boolean().default(true),
  maxQueuedModels: z.number().default(10),
  costPriorityEval: z.boolean().default(true),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type LabConfig = z.infer<typeof LabConfigSchema>;

export const BenchmarkPromptSchema = z.object({
  id: z.string(),
  text: z.string(),
  taskType: TaskTypeEnum,
  difficulty: z.enum(['easy', 'medium', 'hard', 'adversarial']).default('medium'),
  expectedBehavior: z.string().optional(),
  trapPrompt: z.boolean().default(false),
  created: z.string(),
  active: z.boolean().default(true),
});
export type BenchmarkPrompt = z.infer<typeof BenchmarkPromptSchema>;

export const DriftReportSchema = z.object({
  model: z.string(),
  metric: MetricNameEnum,
  oldValue: z.number(),
  newValue: z.number(),
  deltaPct: z.number(),
  severity: z.enum(['info', 'warning', 'critical']),
  timestamp: z.string(),
});
export type DriftReport = z.infer<typeof DriftReportSchema>;

export const RecommendationSchema = z.object({
  id: z.string(),
  type: z.enum(['promote', 'demote', 'swap', 'deprecate', 'investigate']),
  model: z.string(),
  taskType: TaskTypeEnum.optional(),
  fromTier: z.number().optional(),
  toTier: z.number().optional(),
  replacementModel: z.string().optional(),
  rationale: z.string(),
  scoreBefore: z.number().optional(),
  scoreAfter: z.number().optional(),
  status: z.enum(['pending', 'approved', 'rejected', 'auto-applied', 'auto-rejected']).default('pending'),
  timestamp: z.string(),
  decidedAt: z.string().optional(),
});
export type Recommendation = z.infer<typeof RecommendationSchema>;

export const BenchmarkRunSchema = z.object({
  id: z.string(),
  startedAt: z.string(),
  completedAt: z.string().optional(),
  durationMs: z.number().optional(),
  modelsTested: z.number(),
  promptsUsed: z.number(),
  status: z.enum(['running', 'completed', 'failed', 'partial']).default('running'),
  error: z.string().optional(),
});
export type BenchmarkRun = z.infer<typeof BenchmarkRunSchema>;

export const LabStateSchema = z.object({
  config: LabConfigSchema,
  prompts: z.array(BenchmarkPromptSchema),
  scores: z.array(ModelScoreSchema),
  driftReports: z.array(DriftReportSchema),
  recommendations: z.array(RecommendationSchema),
  lastRun: BenchmarkRunSchema.nullable().default(null),
  runHistory: z.array(BenchmarkRunSchema).default([]),
});
export type LabState = z.infer<typeof LabStateSchema>;

export const SCORE_STORE_FILE = 'lab-results.json';
export const PROMPT_STORE_FILE = 'lab-prompts.json';
export const DRIFT_STORE_FILE = 'lab-drift.jsonl';
export const RECOMMENDATION_STORE_FILE = 'lab-recommendations.json';
export const CONFIG_FILE = 'lab-config.json';
export const RUN_HISTORY_FILE = 'lab-runs.jsonl';
export const MAX_RESULTS = 10000;
export const MAX_DRIFT_EVENTS = 5000;
export const MAX_RECOMMENDATIONS = 200;
export const MAX_RUN_HISTORY = 500;

export const DEFAULT_CONFIG: LabConfig = {
  enabled: true,
  evalIntervalMs: 21_600_000,
  promptsPerTask: 200,
  driftThreshold: 10,
  cooldownMs: 172_800_000,
  maxConcurrentEvals: 10,
  autoDemoteEnabled: true,
  autoRestoreEnabled: true,
  autoRestoreStableHours: 24,
  perfectPlayerThreshold: 98,
  emergencyFreezeEnabled: true,
  maxQueuedModels: 10,
  costPriorityEval: true,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizeScore(value: number, min: number, max: number): number {
  if (max === min) return 50;
  return Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
}
