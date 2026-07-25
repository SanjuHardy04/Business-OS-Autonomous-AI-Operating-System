import { z } from 'zod';

export const RISK_LEVELS = ['low', 'medium', 'high', 'critical'] as const;
export type RiskLevel = typeof RISK_LEVELS[number];

export const DevilsAdvocateRequestSchema = z.object({
  recommendation: z.string().min(1).max(100000),
  context: z.string().max(100000).optional(),
  forceAdvocate: z.boolean().optional().default(false),
});
export type DevilsAdvocateRequest = z.infer<typeof DevilsAdvocateRequestSchema>;

export const DevilsAdvocateResponseSchema = z.object({
  id: z.string().min(1),
  optionA: z.string().min(1),
  optionB: z.string().min(1),
  counterArguments: z.tuple([z.string(), z.string(), z.string()]),
  riskLevel: z.enum(RISK_LEVELS),
  finalRecommendation: z.string().min(1),
  wasChallenged: z.boolean(),
  error: z.string().optional(),
});
export type DevilsAdvocateResponse = z.infer<typeof DevilsAdvocateResponseSchema>;

export const DecisionRecordSchema = z.object({
  id: z.string().min(1),
  timestamp: z.string().datetime(),
  recommendation: z.string(),
  context: z.string().default(''),
  optionA: z.string(),
  optionB: z.string(),
  counterArguments: z.array(z.string()),
  riskLevel: z.string(),
  finalRecommendation: z.string(),
  wasChallenged: z.boolean(),
  error: z.string().optional(),
  createdAt: z.string().datetime(),
});
export type DecisionRecord = z.infer<typeof DecisionRecordSchema>;

export const DevilsAdvocateStatsSchema = z.object({
  totalDecisions: z.number().int().min(0),
  challengedCount: z.number().int().min(0),
  riskDistribution: z.record(z.string(), z.number().int().min(0)),
});
export type DevilsAdvocateStats = z.infer<typeof DevilsAdvocateStatsSchema>;

export const DevilsAdvocateConfigSchema = z.object({
  dataDir: z.string().optional(),
  maxDecisions: z.number().int().min(10).max(100000).default(10000),
  flushIntervalMs: z.number().int().min(1000).max(60000).default(5000),
  trivialThreshold: z.number().int().min(10).max(10000).default(50),
  model: z.string().default('claude-sonnet-5'),
  taskType: z.string().default('normal'),
});
export type DevilsAdvocateConfig = z.infer<typeof DevilsAdvocateConfigSchema>;

export const DEFAULT_DEVILS_ADVOCATE_CONFIG: DevilsAdvocateConfig = {
  maxDecisions: 10000,
  flushIntervalMs: 5000,
  trivialThreshold: 50,
  model: 'claude-sonnet-5',
  taskType: 'normal',
};

export const DecisionFilterSchema = z.object({
  limit: z.number().int().min(1).max(1000).default(50),
  offset: z.number().int().min(0).default(0),
});
export type DecisionFilter = z.infer<typeof DecisionFilterSchema>;

export function generateDecisionId(): string {
  return crypto.randomUUID();
}
