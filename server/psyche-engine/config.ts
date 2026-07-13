import { z } from 'zod';

export const PsycheEngineConfigSchema = z.object({
  maxInteractionsPerBatch: z.number().int().min(100).max(500000).default(10000),
  maxPatternAgeDays: z.number().int().min(1).max(365).default(90),
  minConfidenceForAutoAction: z.number().min(0).max(1).default(0.50),
  minSegmentSizeForAnalysis: z.number().int().min(1).max(5000).default(10),
  minConfidenceAgeHours: z.number().int().min(1).max(720).default(168),
  recencyPenaltyDays: z.number().int().min(1).max(365).default(7),
  triggerVarianceThreshold: z.number().min(0).max(1).default(0.40),
  objectionTimeoutMs: z.number().int().min(10).max(5000).default(100),
  overflowMaxFiles: z.number().int().min(1).max(100).default(10),
  maxSegmentsTracked: z.number().int().min(10).max(1000).default(100),
  churnPredictionWindowDays: z.number().int().min(1).max(90).default(14),
  zeroLtvSunsetDays: z.number().int().min(7).max(365).default(30),
  eliteScoreThreshold: z.number().min(0).max(10).default(8.0),
  growingScoreThreshold: z.number().min(0).max(10).default(6.0),
  atRiskScoreThreshold: z.number().min(0).max(10).default(4.0),
  churningScoreThreshold: z.number().min(0).max(10).default(2.0),
  batchIntervalMinutes: z.number().int().min(1).max(1440).default(15),
  churnPredictionMinSamples: z.number().int().min(5).max(1000).default(30),
  varianceSampleDays: z.number().int().min(7).max(90).default(30),
  biasPenaltyMax: z.number().min(0).max(1).default(0.30),
});

export type PsycheEngineConfig = z.infer<typeof PsycheEngineConfigSchema>;

export const DEFAULT_PSYCHE_CONFIG: PsycheEngineConfig = PsycheEngineConfigSchema.parse({});

export let currentConfig: PsycheEngineConfig = { ...DEFAULT_PSYCHE_CONFIG };

export function updateConfig(updates: Partial<PsycheEngineConfig>): PsycheEngineConfig {
  const parsed = PsycheEngineConfigSchema.partial().parse(updates);
  currentConfig = { ...currentConfig, ...Object.fromEntries(
    Object.entries(parsed).filter(([_, v]) => v !== undefined)
  ) };
  return currentConfig;
}

export function getConfig(): PsycheEngineConfig {
  return { ...currentConfig };
}

export function resetConfig(): PsycheEngineConfig {
  currentConfig = { ...DEFAULT_PSYCHE_CONFIG };
  return currentConfig;
}
