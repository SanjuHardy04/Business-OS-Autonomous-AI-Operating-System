import { z } from 'zod';

export const BusinessTypeEnum = z.enum(['saas', 'ecommerce', 'agency', 'marketplace', 'content', 'education', 'other']);
export type BusinessType = z.infer<typeof BusinessTypeEnum>;

export const ValuationFormulaSchema = z.object({
  baseMultiple: z.number().min(1).max(50).default(8),
  adjustForGrowth: z.boolean().default(true),
  adjustForRetention: z.boolean().default(true),
  adjustForMargin: z.boolean().default(true),
  adjustForConcentration: z.boolean().default(false),
  customFormula: z.string().optional(),
});

export const GrowthConfigSchema = z.object({
  targetValuation: z.number().min(0).default(1_000_000_000),
  timelineYears: z.number().min(1).max(100).default(10),
  businessType: BusinessTypeEnum.default('saas'),
  baseCurrency: z.string().default('USD'),
  productName: z.string().default(''),
  valuationFormula: ValuationFormulaSchema.default(() => ({
    baseMultiple: 8, adjustForGrowth: true, adjustForRetention: true,
    adjustForMargin: true, adjustForConcentration: false,
  })),
  valuationHistoryDays: z.number().default(365),
  autoUpdateHours: z.number().default(1),
  weeklyReviewDay: z.number().default(1),
  alertThreshold: z.number().default(10),
});

export const MilestoneSchema = z.object({
  id: z.string(),
  name: z.string(),
  level: z.enum(['seed', 'early', 'series_a', 'series_b', 'series_c', 'series_d', 'ipo']),
  revenueTarget: z.number(),
  customerTarget: z.number(),
  status: z.enum(['completed', 'on_track', 'at_risk', 'next', 'future']),
  targetDate: z.string(),
  completedDate: z.string().optional(),
  strategy: z.string().default(''),
});

export const ValuationSnapshotSchema = z.object({
  timestamp: z.string(),
  arr: z.number(),
  mrr: z.number(),
  multiple: z.number(),
  valuation: z.number(),
  growthRate: z.number(),
  retention: z.number(),
  grossMargin: z.number(),
  concentration: z.number(),
  milestone: z.string(),
});

export const GrowthStrategySchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  expectedImpact: z.string(),
  riskLevel: z.enum(['low', 'medium', 'high']),
  channels: z.array(z.string()).default([]),
  estimatedCost: z.number().default(0),
  estimatedRevenue: z.number().default(0),
  status: z.enum(['draft', 'pending_approval', 'approved', 'active', 'completed', 'rejected']),
  createdAt: z.string(),
  approvedAt: z.string().optional(),
  executedAt: z.string().optional(),
});

export const GrowthStateSchema = z.object({
  config: GrowthConfigSchema,
  milestones: z.array(MilestoneSchema),
  snapshots: z.array(ValuationSnapshotSchema),
  strategies: z.array(GrowthStrategySchema),
  currentValuation: z.number().default(0),
  currentMultiple: z.number().default(0),
  progressPercent: z.number().default(0),
  updatedAt: z.string(),
});

export type GrowthConfig = z.infer<typeof GrowthConfigSchema>;
export type Milestone = z.infer<typeof MilestoneSchema>;
export type ValuationSnapshot = z.infer<typeof ValuationSnapshotSchema>;
export type GrowthStrategy = z.infer<typeof GrowthStrategySchema>;
export type GrowthState = z.infer<typeof GrowthStateSchema>;

export const MILESTONE_CONFIG = {
  seed: { name: 'Seed', revenueTarget: 0, customerTarget: 0 },
  early: { name: 'Early Traction', revenueTarget: 100_000, customerTarget: 1_000 },
  series_a: { name: 'Series A', revenueTarget: 500_000, customerTarget: 5_000 },
  series_b: { name: 'Series B', revenueTarget: 5_000_000, customerTarget: 50_000 },
  series_c: { name: 'Series C', revenueTarget: 20_000_000, customerTarget: 200_000 },
  series_d: { name: 'Series D', revenueTarget: 50_000_000, customerTarget: 500_000 },
  ipo: { name: 'IPO', revenueTarget: 100_000_000, customerTarget: 1_000_000 },
} as const;
