import { z } from 'zod';

export const HALLUCINATION_CONFIG_FILE = 'hallucination-config.json';
export const HALLUCINATION_EVENTS_FILE = 'hallucination-events.jsonl';
export const HALLUCINATION_FEEDBACK_FILE = 'hallucination-feedback.json';
export const MAX_EVENTS = 50000;
export const MAX_FEEDBACK_ENTRIES = 10000;

export const IntentEnum = z.enum([
  'factual', 'creative', 'code', 'analysis', 'support', 'strategy', 'unknown',
]);
export type Intent = z.infer<typeof IntentEnum>;

export const RiskLevelEnum = z.enum(['low', 'medium', 'high', 'critical']);
export type RiskLevel = z.infer<typeof RiskLevelEnum>;

export const ConfidenceActionEnum = z.enum(['pass', 'pass_with_warning', 'flag', 'block']);
export type ConfidenceAction = z.infer<typeof ConfidenceActionEnum>;

export const VerdictEnum = z.enum(['supported', 'unsupported', 'unverifiable', 'partial']);
export type Verdict = z.infer<typeof VerdictEnum>;

export const ClaimSchema = z.object({
  text: z.string(),
  type: z.enum(['factual', 'opinion', 'external']),
  verdict: VerdictEnum,
  confidence: z.number().min(0).max(1),
  sourceId: z.string().optional(),
  sourceExcerpt: z.string().optional(),
  similarityScore: z.number().min(0).max(1).optional(),
  reason: z.string().default(''),
});
export type Claim = z.infer<typeof ClaimSchema>;

export const VerifierResultSchema = z.object({
  verifierModel: z.string(),
  supported: z.boolean(),
  score: z.number().min(0).max(10),
  issues: z.array(z.string()).default([]),
});
export type VerifierResult = z.infer<typeof VerifierResultSchema>;

export const HallucinationResultSchema = z.object({
  id: z.string(),
  agentId: z.string(),
  prompt: z.string(),
  output: z.string(),
  intent: IntentEnum,
  riskLevel: RiskLevelEnum,
  confidence: z.number().min(0).max(1),
  action: ConfidenceActionEnum,
  claims: z.array(ClaimSchema).default([]),
  verifierResults: z.array(VerifierResultSchema).default([]),
  refusalReason: z.string().default(''),
  ragSupportScore: z.number().min(0).max(1).default(0),
  multiModelAgreement: z.number().min(0).max(1).default(0),
  evidenceRate: z.number().min(0).max(1).default(0),
  claimSpecificity: z.number().min(0).max(1).default(0),
  policyCompliance: z.number().min(0).max(1).default(1),
  timestamp: z.string(),
  durationMs: z.number().default(0),
});
export type HallucinationResult = z.infer<typeof HallucinationResultSchema>;

export const HallucinationConfigSchema = z.object({
  enabled: z.boolean().default(true),
  confidenceThreshold: z.object({
    pass: z.number().min(0).max(1).default(0.90),
    passWithWarning: z.number().min(0).max(1).default(0.70),
    flag: z.number().min(0).max(1).default(0.50),
    block: z.number().min(0).max(1).default(0.00),
  }).default({ pass: 0.90, passWithWarning: 0.70, flag: 0.50, block: 0.00 }),
  weights: z.object({
    intentRisk: z.number().min(0).max(1).default(0.10),
    ragSupport: z.number().min(0).max(1).default(0.25),
    multiModelAgreement: z.number().min(0).max(1).default(0.25),
    evidenceRate: z.number().min(0).max(1).default(0.25),
    claimSpecificity: z.number().min(0).max(1).default(0.10),
    policyCompliance: z.number().min(0).max(1).default(0.05),
  }).default({
    intentRisk: 0.10, ragSupport: 0.25, multiModelAgreement: 0.25,
    evidenceRate: 0.25, claimSpecificity: 0.10, policyCompliance: 0.05,
  }),
  riskThresholds: z.object({
    low: z.number().min(0).max(10).default(3),
    medium: z.number().min(0).max(10).default(6),
    high: z.number().min(0).max(10).default(8),
    critical: z.number().min(0).max(10).default(10),
  }).default({ low: 3, medium: 6, high: 8, critical: 10 }),
  perAgentOverrides: z.record(z.string(), z.object({
    enabled: z.boolean().optional(),
    confidenceThreshold: z.number().min(0).max(1).optional(),
    riskMultiplier: z.number().min(0).max(5).optional(),
  })).default({}),
  autoTuneEnabled: z.boolean().default(true),
  maxAutoTuneAdjustment: z.number().min(0).max(0.5).default(0.20),
  feedbackWindowDays: z.number().default(30),
  founderOverrideAlert: z.boolean().default(true),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type HallucinationConfig = z.infer<typeof HallucinationConfigSchema>;

export const FeedbackEntrySchema = z.object({
  id: z.string(),
  resultId: z.string(),
  systemAction: ConfidenceActionEnum,
  founderAction: z.enum(['approve_blocked', 'reject_passed', 'override_threshold']),
  founderNote: z.string().default(''),
  timestamp: z.string(),
  applied: z.boolean().default(false),
});
export type FeedbackEntry = z.infer<typeof FeedbackEntrySchema>;

export const HallucinationStatsSchema = z.object({
  totalChecks: z.number().default(0),
  totalPassed: z.number().default(0),
  totalPassedWithWarning: z.number().default(0),
  totalFlagged: z.number().default(0),
  totalBlocked: z.number().default(0),
  avgConfidence: z.number().default(0),
  avgDurationMs: z.number().default(0),
  byAgent: z.record(z.string(), z.object({
    checks: z.number(), blocked: z.number(), avgConfidence: z.number(),
  })).default({}),
  byRiskLevel: z.record(z.string(), z.number()).default({}),
  lastChecked: z.string().default(''),
});
export type HallucinationStats = z.infer<typeof HallucinationStatsSchema>;

export const DEFAULT_CONFIG: HallucinationConfig = {
  enabled: true,
  confidenceThreshold: { pass: 0.90, passWithWarning: 0.70, flag: 0.50, block: 0.00 },
  weights: { intentRisk: 0.10, ragSupport: 0.25, multiModelAgreement: 0.25, evidenceRate: 0.25, claimSpecificity: 0.10, policyCompliance: 0.05 },
  riskThresholds: { low: 3, medium: 6, high: 8, critical: 10 },
  perAgentOverrides: {},
  autoTuneEnabled: true,
  maxAutoTuneAdjustment: 0.20,
  feedbackWindowDays: 30,
  founderOverrideAlert: true,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

export const INTENT_RISK_MAP: Record<Intent, number> = {
  factual: 0.2, creative: 0.1, code: 0.3, analysis: 0.2, support: 0.8, strategy: 0.6, unknown: 0.9,
};

export const INTENT_LABELS: Record<Intent, string> = {
  factual: 'Factual Query', creative: 'Creative Writing', code: 'Code Generation',
  analysis: 'Data Analysis', support: 'Customer Support', strategy: 'Strategic Advice',
  unknown: 'Unknown',
};

export const RISK_LABELS: Record<RiskLevel, string> = {
  low: 'Low', medium: 'Medium', high: 'High', critical: 'Critical',
};

export const RISK_COLORS: Record<RiskLevel, string> = {
  low: 'bg-green-100 dark:bg-green-950/30 text-green-700 dark:text-green-300 border-green-200 dark:border-green-500/30',
  medium: 'bg-yellow-100 dark:bg-yellow-950/30 text-yellow-700 dark:text-yellow-300 border-yellow-200 dark:border-yellow-500/30',
  high: 'bg-orange-100 dark:bg-orange-950/30 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-500/30',
  critical: 'bg-red-100 dark:bg-red-950/30 text-red-700 dark:text-red-300 border-red-200 dark:border-red-500/30',
};

export const ACTION_COLORS: Record<ConfidenceAction, string> = {
  pass: 'bg-emerald-100 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300',
  pass_with_warning: 'bg-amber-100 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300',
  flag: 'bg-orange-100 dark:bg-orange-950/30 text-orange-700 dark:text-orange-300',
  block: 'bg-red-100 dark:bg-red-950/30 text-red-700 dark:text-red-300',
};

export function generateResultId(): string {
  return `hc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function generateFeedbackId(): string {
  return `fb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}
