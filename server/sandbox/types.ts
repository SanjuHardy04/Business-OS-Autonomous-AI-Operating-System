import { DAY_MS } from '../constants';
import { z } from 'zod';

export const SANDBOX_DIR = 'sandbox';
export const OBSERVATIONS_FILE = 'observations.jsonl';
export const EXPERIMENTS_FILE = 'experiments.json';
export const MAX_OBSERVATIONS = 50000;
export const MAX_EXPERIMENTS = 1000;
export const MAX_OBSERVATIONS_PER_HR = 10000;
export const DEFAULT_EXPERIMENT_QUOTA_PER_AGENT = 5;
export const MAX_QUOTA_PER_AGENT = 20;
export const MIN_SIMULATION_DURATION_MS = 2000;
export const MAX_SIMULATION_DURATION_MS = 300000;
export const SANDOX_TIMEOUT_MS = 300000;
export const CONSECUTIVE_REJECTION_LIMIT = 5;
export const BLOCK_DURATION_MS = 604800000;
export const CONSTRAINED_QUOTA = 3;
export declare const CONSTRAINED_COST_FACTOR = 0.5;
export const RECOVERY_CONSTRAINED_QUOTA = 3;
export const CANARY_TRAFFIC_PCT = 10;
export const PARTIAL_TRAFFIC_PCT = 30;
export const CANARY_DURATION_MS = 3600000;
export const PARTIAL_DURATION_MS = 21600000;
export const FULL_DURATION_MS = DAY_MS;
export const AUTO_ROLLBACK_ERROR_THRESHOLD = 2.0;
export const AUTO_ROLLBACK_LATENCY_THRESHOLD = 1.5;
export const HEALTH_CHECK_INTERVAL_MS = 60000;
export const MIN_EXPERIMENT_DURATION_MS = 10000;
export const ZOMBIE_DURATION_THRESHOLD_MS = 2000;
export const RATE_LIMIT_EXPERIMENTS_PER_HOUR = 100;
export const RATE_LIMIT_QUOTA_RESET_MS = 3600000;
export const APPROVAL_STALE_MS = 259200000;
export const FLOOD_THRESHOLD_PER_AGENT = 100;
export const CONFIDENCE_MIN = 0.5;
export const GAMING_LIFT_THRESHOLD = 2.0;
export const GAMING_CONFIDENCE_THRESHOLD = 80;
export const PERFECT_PLAYER_MIN_EXPERIMENTS = 30;
export const PERFECT_PLAYER_APPROVAL_RATE = 0.95;
export const PERFECT_PLAYER_AUDIT_PCT = 0.1;
export const ESCAPE_ATTEMPT_PATTERNS = ['write', 'delete', 'update', 'drop', 'truncate', 'exec', 'eval', 'spawn'] as const;

export const SandboxStageEnum = z.enum([
  'observation', 'hypothesis', 'sandbox_test', 'safety_validation',
  'cost_validation', 'founder_approval', 'controlled_rollout', 'verified',
]);
export type SandboxStage = z.infer<typeof SandboxStageEnum>;

export const ExperimentStatusEnum = z.enum([
  'draft', 'in_sandbox', 'in_safety', 'in_cost', 'awaiting_approval',
  'approved', 'rejected', 'in_rollout', 'rolled_back', 'verified',
  'failed', 'system_error', 'cancelled',
]);
export type ExperimentStatus = z.infer<typeof ExperimentStatusEnum>;

export const RolloutStageEnum = z.enum(['canary', 'partial', 'full']);
export type RolloutStage = z.infer<typeof RolloutStageEnum>;

export const SandboxAccessLevelEnum = z.enum(['full', 'constrained', 'blocked', 'permanently_blocked']);
export type SandboxAccessLevel = z.infer<typeof SandboxAccessLevelEnum>;

export const ObservationSchema = z.object({
  id: z.string(),
  agentId: z.string().min(1),
  action: z.string().min(1),
  context: z.record(z.string(), z.unknown()).default({}),
  outcome: z.record(z.string(), z.unknown()).default({}),
  cost: z.number().default(0),
  kpiChanges: z.record(z.string(), z.number()).default({}),
  timestamp: z.string(),
});
export type Observation = z.infer<typeof ObservationSchema>;

export const PublishObservationSchema = z.object({
  agentId: z.string().min(1),
  action: z.string().min(1),
  context: z.record(z.string(), z.unknown()).default({}),
  outcome: z.record(z.string(), z.unknown()).default({}),
  cost: z.number().default(0),
  kpiChanges: z.record(z.string(), z.number()).default({}),
});
export type PublishObservation = z.infer<typeof PublishObservationSchema>;

export const HypothesisSchema = z.object({
  id: z.string(),
  experimentId: z.string(),
  agentId: z.string().min(1),
  control: z.string().min(1),
  variant: z.string().min(1),
  successMetric: z.string().min(1),
  predictedLiftPct: z.number(),
  duration: z.string(),
  costBudget: z.number(),
  confidence: z.number().min(0).max(100).default(0),
  createdAt: z.string(),
});
export type Hypothesis = z.infer<typeof HypothesisSchema>;

export const SubmitHypothesisSchema = z.object({
  agentId: z.string().min(1),
  control: z.string().min(1),
  variant: z.string().min(1),
  successMetric: z.string().min(1),
  predictedLiftPct: z.number(),
  duration: z.string(),
  costBudget: z.number(),
});

export const SandboxResultSchema = z.object({
  experimentId: z.string(),
  resultValue: z.number(),
  controlValue: z.number(),
  variantValue: z.number(),
  liftPct: z.number(),
  confidence: z.number().min(0).max(100),
  sampleSize: z.number().int(),
  durationMs: z.number(),
  cost: z.number(),
  details: z.record(z.string(), z.unknown()).default({}),
  error: z.string().optional(),
  completedAt: z.string(),
});
export type SandboxResult = z.infer<typeof SandboxResultSchema>;

export const SafetyResultSchema = z.object({
  passed: z.boolean(),
  policiesChecked: z.number(),
  policiesPassed: z.number(),
  safetyScore: z.number().min(0).max(10),
  violations: z.array(z.object({
    policyId: z.string(),
    policyName: z.string(),
    severity: z.string(),
    reason: z.string(),
  })).default([]),
  error: z.string().optional(),
  completedAt: z.string(),
});
export type SafetyResult = z.infer<typeof SafetyResultSchema>;

export const CostResultSchema = z.object({
  passed: z.boolean(),
  projectedMonthlyCost: z.number(),
  availableBudget: z.number(),
  remainingAfter: z.number(),
  marginPct: z.number(),
  currency: z.string().default('USD'),
  error: z.string().optional(),
  completedAt: z.string(),
});
export type CostResult = z.infer<typeof CostResultSchema>;

export const RolloutStepSchema = z.object({
  stage: RolloutStageEnum,
  trafficPct: z.number(),
  durationMs: z.number(),
  completedAt: z.string().optional(),
  status: z.enum(['pending', 'running', 'passed', 'failed', 'rolled_back']),
  metrics: z.object({
    successMetric: z.number().optional(),
    errorRate: z.number().optional(),
    latencyP95: z.number().optional(),
  }).default({}),
  error: z.string().optional(),
});
export type RolloutStep = z.infer<typeof RolloutStepSchema>;

export const ControlledRolloutSchema = z.object({
  experimentId: z.string(),
  status: z.enum(['pending', 'running', 'completed', 'rolled_back']),
  currentStage: z.enum(['canary', 'partial', 'full']).optional(),
  steps: z.array(RolloutStepSchema).default([]),
  startedAt: z.string(),
  completedAt: z.string().optional(),
  error: z.string().optional(),
});
export type ControlledRollout = z.infer<typeof ControlledRolloutSchema>;

export const ExperimentApprovalSchema = z.object({
  status: z.enum(['pending', 'approved', 'rejected', 'auto_approved', 'stale_rejected']),
  approvedBy: z.string().optional(),
  approvedAt: z.string().optional(),
  rejectionReason: z.string().optional(),
  escalationCount: z.number().default(0),
});
export type ExperimentApproval = z.infer<typeof ExperimentApprovalSchema>;

export const ExperimentSchema = z.object({
  id: z.string(),
  agentId: z.string().min(1),
  name: z.string(),
  description: z.string().default(''),
  stage: SandboxStageEnum,
  status: ExperimentStatusEnum,
  hypothesis: HypothesisSchema,
  sandboxResult: SandboxResultSchema.optional(),
  safetyResult: SafetyResultSchema.optional(),
  costResult: CostResultSchema.optional(),
  approval: ExperimentApprovalSchema.default({
    status: 'pending', escalationCount: 0,
  }),
  rollout: ControlledRolloutSchema.optional(),
  tags: z.array(z.string()).default([]),
  errorLog: z.array(z.string()).default([]),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Experiment = z.infer<typeof ExperimentSchema>;

export const CreateExperimentSchema = z.object({
  agentId: z.string().min(1),
  name: z.string().min(1),
  description: z.string().default(''),
  hypothesis: SubmitHypothesisSchema,
  tags: z.array(z.string()).default([]),
});
export type CreateExperiment = z.infer<typeof CreateExperimentSchema>;

export const SandboxAgentStateSchema = z.object({
  agentId: z.string().min(1),
  agentName: z.string().default(''),
  accessLevel: SandboxAccessLevelEnum.default('full'),
  dailyQuota: z.number().default(DEFAULT_EXPERIMENT_QUOTA_PER_AGENT),
  experimentsToday: z.number().default(0),
  consecutiveRejections: z.number().default(0),
  totalExperiments: z.number().default(0),
  approvedExperiments: z.number().default(0),
  failedExperiments: z.number().default(0),
  totalSandboxCost: z.number().default(0),
  totalSavingsFound: z.number().default(0),
  blockedUntil: z.string().optional(),
  blockedReason: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type SandboxAgentState = z.infer<typeof SandboxAgentStateSchema>;

export const SandboxConfigSchema = z.object({
  maxParallelExperiments: z.number().default(5),
  defaultExperimentQuota: z.number().default(DEFAULT_EXPERIMENT_QUOTA_PER_AGENT),
  sandboxTimeoutMs: z.number().default(SANDOX_TIMEOUT_MS),
  canaryDurationMs: z.number().default(CANARY_DURATION_MS),
  partialDurationMs: z.number().default(PARTIAL_DURATION_MS),
  fullDurationMs: z.number().default(FULL_DURATION_MS),
  autoRollbackErrorThreshold: z.number().default(AUTO_ROLLBACK_ERROR_THRESHOLD),
  autoRollbackLatencyThreshold: z.number().default(AUTO_ROLLBACK_LATENCY_THRESHOLD),
  staleApprovalHours: z.number().default(72),
  floodThresholdPerAgent: z.number().default(FLOOD_THRESHOLD_PER_AGENT),
  zombieDurationThresholdMs: z.number().default(ZOMBIE_DURATION_THRESHOLD_MS),
  perfectPlayerMinExperiments: z.number().default(PERFECT_PLAYER_MIN_EXPERIMENTS),
  perfectPlayerAuditPct: z.number().default(PERFECT_PLAYER_AUDIT_PCT),
  gamingLiftThreshold: z.number().default(GAMING_LIFT_THRESHOLD),
  gamingConfidenceThreshold: z.number().default(GAMING_CONFIDENCE_THRESHOLD),
});
export type SandboxConfig = z.infer<typeof SandboxConfigSchema>;

export const SandboxSummarySchema = z.object({
  totalExperiments: z.number(),
  activeExperiments: z.number(),
  pendingApproval: z.number(),
  experimentsToday: z.number(),
  passRate: z.number(),
  totalSavingsFound: z.number(),
  totalCost: z.number(),
  agentsTracked: z.number(),
  agentsConstrained: z.number(),
  agentsBlocked: z.number(),
  zombieDetections: z.number(),
  collisionDetections: z.number(),
  status: z.enum(['healthy', 'degraded', 'down']),
});
export type SandboxSummary = z.infer<typeof SandboxSummarySchema>;

export const THRESHOLD_LABELS: Record<string, string> = {
  full: 'Full Access',
  constrained: 'Constrained',
  blocked: 'Blocked',
  permanently_blocked: 'Permanently Blocked',
};

export const THRESHOLD_COLORS: Record<string, string> = {
  full: 'bg-emerald-100 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
  constrained: 'bg-amber-100 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
  blocked: 'bg-red-100 dark:bg-red-950/30 text-red-700 dark:text-red-300 border-red-200 dark:border-red-500/30',
  permanently_blocked: 'bg-rose-100 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30',
};

export const STAGE_LABELS: Record<string, string> = {
  observation: 'Observation',
  hypothesis: 'Hypothesis',
  sandbox_test: 'Sandbox Test',
  safety_validation: 'Safety Validation',
  cost_validation: 'Cost Validation',
  founder_approval: 'Founder Approval',
  controlled_rollout: 'Controlled Rollout',
  verified: 'Verified',
};

export const STATUS_BADGES: Record<string, string> = {
  draft: '⚪', in_sandbox: '🔄', in_safety: '🛡️', in_cost: '💰',
  awaiting_approval: '⏳', approved: '✅', rejected: '❌',
  in_rollout: '🚀', rolled_back: '⏪', verified: '🏆',
  failed: '💥', system_error: '⚠️', cancelled: '🚫',
};

export function generateId(): string {
  return `sbx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function nowISO(): string {
  return new Date().toISOString();
}

export function isFloodDetected(experimentsInLastHour: number, threshold: number): boolean {
  return experimentsInLastHour > threshold;
}

export function isZombieCandidate(durationMs: number, thresholdMs: number): boolean {
  return durationMs < thresholdMs;
}
