import { z } from 'zod';

export const DataSourceSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('manual'), enteredBy: z.string(), enteredAt: z.string() }),
  z.object({ type: z.literal('webhook'), source: z.string(), receivedAt: z.string() }),
  z.object({ type: z.literal('aura'), source: z.string(), lastSync: z.string() }),
  z.object({ type: z.literal('calculated'), formula: z.string(), inputs: z.array(z.string()) }),
  z.object({ type: z.literal('budget'), from: z.string() }),
  z.object({ type: z.literal('estimated'), method: z.string() }),
  z.object({ type: z.literal('billed'), provider: z.string(), period: z.string() }),
  z.object({ type: z.literal('internal'), component: z.string() }),
  z.object({ type: z.literal('unknown') }),
]);

export const RevenueSectionSchema = z.object({
  mrr: z.number(),
  arr: z.number(),
  growth: z.number(),
  source: DataSourceSchema,
});

export const CostSectionSchema = z.object({
  total: z.number(),
  breakdown: z.record(z.string(), z.number()),
  source: DataSourceSchema,
});

export const AgentSpendSchema = z.object({
  id: z.string(),
  name: z.string(),
  model: z.string(),
  spend: z.number(),
  budget: z.number(),
  budgetPct: z.number(),
});

export const AiSpendSectionSchema = z.object({
  total: z.number(),
  byProvider: z.record(z.string(), z.number()),
  byAgent: z.array(AgentSpendSchema),
  budgets: z.record(z.string(), z.number()),
  source: DataSourceSchema,
});

export const GrowthSectionSchema = z.object({
  signups: z.number(),
  activation: z.number(),
  retention: z.number(),
  ltv: z.number(),
  cac: z.number(),
  source: DataSourceSchema,
});

export const ModelQualitySectionSchema = z.object({
  accuracy: z.number(),
  hallucinationRate: z.number(),
  latency: z.number(),
  costPer1k: z.number(),
  source: DataSourceSchema,
});

export const SecuritySectionSchema = z.object({
  alerts: z.number(),
  keyStatus: z.record(z.string(), z.boolean()),
  failedLogins: z.number(),
  promptInjections: z.number(),
  source: DataSourceSchema,
});

export const CustomerSectionSchema = z.object({
  csat: z.number(),
  nps: z.number(),
  tickets: z.number(),
  responseTime: z.number(),
  source: DataSourceSchema,
});

export const MarketingSectionSchema = z.object({
  spend: z.number(),
  roas: z.number(),
  cac: z.number(),
  byChannel: z.record(z.string(), z.number()),
  source: DataSourceSchema,
});

export const IncidentSchema = z.object({
  id: z.string(),
  title: z.string(),
  severity: z.enum(['critical', 'high', 'medium', 'low']),
  status: z.enum(['open', 'resolving', 'resolved']),
  timestamp: z.string(),
});

export const HealthSectionSchema = z.object({
  uptime: z.number(),
  errorRate: z.number(),
  p95Latency: z.number(),
  queueDepth: z.number(),
  source: DataSourceSchema,
});

export const IncidentsSectionSchema = z.object({
  open: z.array(IncidentSchema),
  resolving: z.array(IncidentSchema),
  resolved: z.array(IncidentSchema),
  critical: z.number(),
  source: DataSourceSchema,
});

export const AgentPerformanceSchema = z.object({
  id: z.string(),
  name: z.string(),
  model: z.string(),
  status: z.string(),
  tasksCompleted: z.number(),
  successRate: z.number(),
  spend: z.number(),
  budget: z.number(),
  autonomyLevel: z.number(),
  trustLevel: z.string().optional(),
  priority: z.string().optional(),
  estimatedValuePerHour: z.number().optional(),
});

export const AgentSectionSchema = z.object({
  total: z.number(),
  active: z.number(),
  paused: z.number(),
  killed: z.number(),
  error: z.number(),
  offline: z.number(),
  list: z.array(AgentPerformanceSchema),
  source: DataSourceSchema,
});

export const PendingApprovalSchema = z.object({
  id: z.string(),
  department: z.string(),
  action: z.string(),
  risk: z.string(),
  costImpact: z.number(),
  ageHours: z.number(),
  confidence: z.number(),
});

export const ApprovalsSectionSchema = z.object({
  pending: z.array(PendingApprovalSchema),
  pendingCount: z.number(),
  oldestHours: z.number(),
  highRiskCount: z.number(),
  totalImpact: z.number(),
  source: DataSourceSchema,
});

export const AnomalySchema = z.object({
  id: z.string(),
  type: z.string(),
  severity: z.enum(['critical', 'warning', 'info']),
  message: z.string(),
  data: z.record(z.string(), z.unknown()),
  timestamp: z.string(),
  acknowledged: z.boolean(),
  acknowledgedAt: z.string().optional(),
  acknowledgedBy: z.string().optional(),
});

export const TopDecisionSchema = z.object({
  id: z.string(),
  title: z.string(),
  risk: z.enum(['critical', 'high', 'medium', 'low']),
  impact: z.number(),
  deadline: z.string(),
  aiRecommendation: z.string(),
  action: z.object({
    label: z.string(),
    route: z.string(),
    params: z.record(z.string(), z.string()).optional(),
  }),
  context: z.record(z.string(), z.unknown()).optional(),
});

export const SummaryErrorSchema = z.object({
  section: z.string(),
  message: z.string(),
});

export const CostSavingsSectionSchema = z.object({
  totalSaved: z.number(),
  totalCost: z.number(),
  savingsPercent: z.number(),
  tokensSaved: z.number(),
  totalRequests: z.number(),
  avgTokensPerRequest: z.number(),
  truncationsResolved: z.number(),
  byModel: z.record(z.string(), z.object({
    requests: z.number(),
    outputTokens: z.number(),
    cost: z.number(),
  })).optional(),
});

export const HallucinationByAgentSchema = z.object({
  checks: z.number(),
  blocked: z.number(),
  avgConfidence: z.number(),
});

export const HallucinationSectionSchema = z.object({
  totalChecks: z.number(),
  totalPassed: z.number(),
  totalPassedWithWarning: z.number(),
  totalFlagged: z.number(),
  totalBlocked: z.number(),
  avgConfidence: z.number(),
  blockRate: z.number(),
  warningRate: z.number(),
  avgDurationMs: z.number(),
  byRiskLevel: z.record(z.string(), z.number()),
  byAgent: z.record(z.string(), HallucinationByAgentSchema),
  lastChecked: z.string(),
  autoTuneEnabled: z.boolean(),
  enabled: z.boolean(),
  source: DataSourceSchema,
});

export const ValuationSectionSchema = z.object({
  currentValuation: z.number(),
  targetValuation: z.number(),
  progressPercent: z.number(),
  currentMultiple: z.number(),
  currentMilestone: z.string(),
  timeToTarget: z.string().optional(),
  nextAction: z.string().optional(),
  source: DataSourceSchema,
});

export const DashboardSummarySchema = z.object({
  timestamp: z.string(),
  stale: z.boolean(),
  errors: z.array(SummaryErrorSchema),
  revenue: RevenueSectionSchema,
  costs: CostSectionSchema,
  aiSpend: AiSpendSectionSchema,
  growth: GrowthSectionSchema,
  modelQuality: ModelQualitySectionSchema,
  security: SecuritySectionSchema,
  customers: CustomerSectionSchema,
  marketing: MarketingSectionSchema,
  health: HealthSectionSchema,
  incidents: IncidentsSectionSchema,
  agents: AgentSectionSchema,
  approvals: ApprovalsSectionSchema,
  anomalies: z.array(AnomalySchema),
  topDecisions: z.array(TopDecisionSchema),
  valuation: ValuationSectionSchema,
  hallucination: HallucinationSectionSchema,
  costSavings: CostSavingsSectionSchema.optional(),
});

export type DataSource = z.infer<typeof DataSourceSchema>;
export type DashboardSummary = z.infer<typeof DashboardSummarySchema>;
export type RevenueSection = z.infer<typeof RevenueSectionSchema>;
export type CostSection = z.infer<typeof CostSectionSchema>;
export type AiSpendSection = z.infer<typeof AiSpendSectionSchema>;
export type GrowthSection = z.infer<typeof GrowthSectionSchema>;
export type ModelQualitySection = z.infer<typeof ModelQualitySectionSchema>;
export type SecuritySection = z.infer<typeof SecuritySectionSchema>;
export type CustomerSection = z.infer<typeof CustomerSectionSchema>;
export type MarketingSection = z.infer<typeof MarketingSectionSchema>;
export type HealthSection = z.infer<typeof HealthSectionSchema>;
export type IncidentsSection = z.infer<typeof IncidentsSectionSchema>;
export type AgentsSection = z.infer<typeof AgentSectionSchema>;
export type ApprovalsSection = z.infer<typeof ApprovalsSectionSchema>;
export type Anomaly = z.infer<typeof AnomalySchema>;
export type TopDecision = z.infer<typeof TopDecisionSchema>;
export type SummaryError = z.infer<typeof SummaryErrorSchema>;
export type AgentPerformance = z.infer<typeof AgentPerformanceSchema>;
export type PendingApproval = z.infer<typeof PendingApprovalSchema>;
export type HallucinationSection = z.infer<typeof HallucinationSectionSchema>;
export type HallucinationByAgent = z.infer<typeof HallucinationByAgentSchema>;
export type CostSavingsSection = z.infer<typeof CostSavingsSectionSchema>;
