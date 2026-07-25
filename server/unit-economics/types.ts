import { z } from 'zod';

export const METRIC_INPUT_FIELDS = [
  'revenuePerUser', 'grossMargin', 'cac', 'retentionRate',
  'aiCostPerCustomer', 'costPerInference', 'supportCost',
  'adSpend', 'adRevenue', 'cashFlow', 'totalCustomers',
  'totalInferences', 'revenue',
] as const;
export type MetricInputField = typeof METRIC_INPUT_FIELDS[number];

export const METRIC_COMPUTED_FIELDS = [
  'ltv', 'churnRate', 'adRoi', 'profitabilityScore', 'aiCostRatio',
] as const;
export type MetricComputedField = typeof METRIC_COMPUTED_FIELDS[number];

export const ALL_METRIC_FIELDS = [...METRIC_INPUT_FIELDS, ...METRIC_COMPUTED_FIELDS] as const;
export type MetricField = typeof ALL_METRIC_FIELDS[number];

export const MetricSnapshotSchema = z.object({
  id: z.string().min(1),
  // Input metrics
  revenuePerUser: z.number().min(0),       // cents
  grossMargin: z.number().min(0).max(100),  // percentage
  cac: z.number().min(0),                    // cents
  retentionRate: z.number().min(0).max(100), // percentage
  aiCostPerCustomer: z.number().min(0),      // cents
  costPerInference: z.number().min(0),       // cents (float)
  supportCost: z.number().min(0),            // cents
  adSpend: z.number().min(0),                // cents
  adRevenue: z.number().min(0),              // cents
  cashFlow: z.number(),                      // cents (can be negative)
  totalCustomers: z.number().int().min(0),   // count
  totalInferences: z.number().int().min(0),  // count
  revenue: z.number().min(0),                // cents
  // Computed fields
  ltv: z.number().min(0),                    // cents
  churnRate: z.number().min(0).max(100),     // percentage
  adRoi: z.number(),                          // percentage (can be negative)
  profitabilityScore: z.number().min(0).max(100),
  aiCostRatio: z.number().min(0),            // percentage (can exceed 100)
  // Metadata
  period: z.string().min(1),                  // ISO date string YYYY-MM-DD
  notes: z.string().max(5000).default(''),
  tags: z.array(z.string().max(50)).default([]),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable().default(null),
});
export type MetricSnapshot = z.infer<typeof MetricSnapshotSchema>;

export const CreateMetricSnapshotSchema = z.object({
  revenuePerUser: z.number().min(0),
  grossMargin: z.number().min(0).max(100),
  cac: z.number().min(0),
  retentionRate: z.number().min(0).max(100),
  aiCostPerCustomer: z.number().min(0),
  costPerInference: z.number().min(0),
  supportCost: z.number().min(0),
  adSpend: z.number().min(0),
  adRevenue: z.number().min(0),
  cashFlow: z.number(),
  totalCustomers: z.number().int().min(0),
  totalInferences: z.number().int().min(0),
  revenue: z.number().min(0),
  period: z.string().min(1).optional(),
  notes: z.string().max(5000).default(''),
  tags: z.array(z.string().max(50)).default([]),
});
export type CreateMetricSnapshot = z.input<typeof CreateMetricSnapshotSchema>;

export const SnapshotFilterSchema = z.object({
  periodStart: z.string().optional(),
  periodEnd: z.string().optional(),
  metricKeys: z.array(z.enum(ALL_METRIC_FIELDS)).optional(),
  sortBy: z.enum(['period', 'createdAt', 'profitabilityScore', 'revenue']).default('period'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  limit: z.number().int().min(1).max(365).default(90),
  offset: z.number().int().min(0).default(0),
  includeDeleted: z.boolean().default(false),
});
export type SnapshotFilter = z.input<typeof SnapshotFilterSchema>;

export const UnitEconomicsConfigSchema = z.object({
  retentionDays: z.number().int().min(30).max(730).default(365),
  maxSnapshots: z.number().int().min(12).max(10000).default(365),
  dataDir: z.string().optional(),
  alertThresholds: z.object({
    minLtvCacRatio: z.number().min(0).max(20).default(3),
    minGrossMargin: z.number().min(0).max(100).default(60),
    maxChurnRate: z.number().min(0).max(100).default(5),
    maxAiCostRatio: z.number().min(0).max(100).default(20),
    minAdRoi: z.number().min(0).max(50).default(2),
  }).default({
    minLtvCacRatio: 3,
    minGrossMargin: 60,
    maxChurnRate: 5,
    maxAiCostRatio: 20,
    minAdRoi: 2,
  }),
  autoPruneEnabled: z.boolean().default(true),
});
export type UnitEconomicsConfig = z.infer<typeof UnitEconomicsConfigSchema>;

export const DEFAULT_UNIT_ECONOMICS_CONFIG: UnitEconomicsConfig = {
  retentionDays: 365,
  maxSnapshots: 365,
  alertThresholds: {
    minLtvCacRatio: 3,
    minGrossMargin: 60,
    maxChurnRate: 5,
    maxAiCostRatio: 20,
    minAdRoi: 2,
  },
  autoPruneEnabled: true,
};

export const MetricStatsSchema = z.object({
  min: z.number(),
  max: z.number(),
  avg: z.number(),
  latest: z.number(),
  latestPeriod: z.string(),
});
export type MetricStats = z.infer<typeof MetricStatsSchema>;

export const UnitEconomicsStatsSchema = z.object({
  totalSnapshots: z.number(),
  firstPeriod: z.string().nullable(),
  lastPeriod: z.string().nullable(),
  metrics: z.record(z.string(), MetricStatsSchema),
  profitabilityScore: z.number().min(0).max(100).nullable(),
});
export type UnitEconomicsStats = z.infer<typeof UnitEconomicsStatsSchema>;

export const TrendEntrySchema = z.object({
  period: z.string(),
  value: z.number(),
  delta: z.number().nullable(),
  deltaPercent: z.number().nullable(),
});
export type TrendEntry = z.infer<typeof TrendEntrySchema>;

export const TrendResultSchema = z.object({
  metricKey: z.string(),
  entries: z.array(TrendEntrySchema),
  direction: z.enum(['improving', 'declining', 'stable', 'mixed']),
});
export type TrendResult = z.infer<typeof TrendResultSchema>;

export const OptimizationSuggestionSchema = z.object({
  area: z.string(),
  severity: z.enum(['critical', 'high', 'medium', 'low']),
  message: z.string(),
  currentValue: z.number(),
  targetValue: z.number(),
  expectedImpact: z.string(),
  metricKey: z.string(),
});
export type OptimizationSuggestion = z.infer<typeof OptimizationSuggestionSchema>;

export const OptimizationResultSchema = z.object({
  profitabilityScore: z.number().min(0).max(100),
  score: z.number(),
  suggestions: z.array(OptimizationSuggestionSchema),
  summary: z.string(),
});
export type OptimizationResult = z.infer<typeof OptimizationResultSchema>;

export function generateSnapshotId(): string {
  return crypto.randomUUID();
}
