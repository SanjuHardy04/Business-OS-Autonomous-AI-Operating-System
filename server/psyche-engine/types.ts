import { z } from 'zod';

export const PSYCHE_ENGINE_FILE = 'psyche-engine.json';
export const PSYCHE_INTERACTIONS_FILE = 'psyche-interactions.json';
export const PSYCHE_PATTERNS_FILE = 'psyche-patterns.json';
export const PSYCHE_INSIGHTS_FILE = 'psyche-insights.json';
export const PSYCHE_OVERFLOW_DIR = 'psyche-overflow';
export const MAX_INTERACTIONS = 50000;
export const MAX_PATTERNS = 100;
export const MAX_INSIGHTS = 1000;
export const MIN_SEGMENT_SIZE = 3;
export const MIN_SEGMENT_SIZE_FOR_ELITE = 10;
export const CONFIDENCE_AGE_HOURS_FOR_ELITE = 168;

export const InteractionChannelEnum = z.enum([
  'support_ticket', 'chat', 'email', 'pricing_page', 'onboarding_flow',
  'feature_usage', 'cancellation_form', 'referral_click', 'email_open',
  'ad_view', 'sales_call', 'proposal_view', 'trial_signup', 'upgrade',
  'downgrade', 'review', 'social_media', 'in_app_message',
]);
export type InteractionChannel = z.infer<typeof InteractionChannelEnum>;

export const ObjectionCategoryEnum = z.enum([
  'price', 'complexity', 'trust', 'timing', 'competitor',
  'feature_gap', 'onboarding', 'performance', 'security', 'support_quality',
  'integration', 'scalability', 'unknown',
]);
export type ObjectionCategory = z.infer<typeof ObjectionCategoryEnum>;

export const PsychologyFrameworkEnum = z.enum([
  'cialdini', 'aida', 'pas', 'bab', 'fab',
  'loss_aversion', 'nlp', 'four_ps', 'storytelling',
]);
export type PsychologyFramework = z.infer<typeof PsychologyFrameworkEnum>;

export const FRAMEWORK_TRIGGER_KEYWORDS: Record<PsychologyFramework, string[]> = {
  cialdini: ['others like you', 'join', 'popular', 'limited time', 'exclusive', 'authority', 'expert recommended', 'trusted by', 'best-selling', 'most chosen'],
  aida: ['attention', 'imagine', 'introducing', 'discover', 'learn how', 'find out', 'start now', 'see the difference'],
  pas: ['problem', 'struggling', 'frustrated', 'wasting', 'pain point', 'suffer', 'difficulty', 'annoying'],
  bab: ['before', 'after', 'then', 'transform', 'imagine your life', 'picture this', 'what if'],
  fab: ['features', 'advantage', 'benefit', 'includes', 'comes with', 'you get', 'built-in'],
  loss_aversion: ['don\'t miss', 'last chance', 'limited', 'expiring', 'lose access', 'risk-free', 'only today', 'while supplies last'],
  nlp: ['because you', 'have you ever', 'what if you could', 'suppose', 'imagine', 'the reason', 'deep down'],
  four_ps: ['picture', 'promise', 'prove', 'push', 'visualize', 'guaranteed', 'results', 'act now'],
  storytelling: ['story', 'journey', 'struggle', 'overcame', 'transformation', 'once upon a time', 'customer story', 'case study'],
};

export const FRAMEWORK_LABELS: Record<PsychologyFramework, string> = {
  cialdini: 'Cialdini (Reciprocity, Scarcity, Authority, Consistency, Liking, Social Proof)',
  aida: 'AIDA (Attention → Interest → Desire → Action)',
  pas: 'PAS (Problem → Agitate → Solve)',
  bab: 'BAB (Before → After → Bridge)',
  fab: 'FAB (Features → Advantages → Benefits)',
  loss_aversion: 'Loss Aversion (fear of losing > desire to gain)',
  nlp: 'NLP (Neuro-Linguistic Programming patterns)',
  four_ps: '4Ps (Picture → Promise → Prove → Push)',
  storytelling: 'Storytelling (Hero → Struggle → Solution)',
};

export const OBJECTION_PATTERNS: Record<ObjectionCategory, RegExp[]> = {
  price: [/too expensive/i, /too much/i, /can't afford/i, /overpriced/i, /cost.*too high/i, /budget/i, /\$\d+.*too much/, /not worth/i, /pricey/i, /steep/i, /out of my/i],
  complexity: [/too complicated/i, /confusing/i, /complex/i, /hard to use/i, /difficult/i, /overwhelming/i, /steep learning curve/i, /not intuitive/i, /clunky/i],
  trust: [/don't trust/i, /unsure/i, /hesitant/i, /skeptical/i, /prove it/i, /show me/i, /evidence/i, /guarantee/i, /scam/i],
  timing: [/not now/i, /later/i, /not ready/i, /too soon/i, /next quarter/i, /busy/i, /check back/i, /not a priority/i, /maybe next/i],
  competitor: [/use.*already/i, /switched.*from/i, /better.*at/i, /competitor/i, /alternative/i, /other.*tool/i, /migrating/i],
  feature_gap: [/missing/i, /doesn't have/i, /need.*feature/i, /wish it had/i, /lack.*integration/i, /not supported/i, /can't.*do/i],
  onboarding: [/confused/i, /don't understand/i, /where.*find/i, /how.*use/i, /unclear/i, /stuck/i, /tutorial/i, /walkthrough/i, /guidance/i, /first step/i],
  performance: [/slow/i, /lag/i, /crash/i, /bug/i, /error/i, /broken/i, /freeze/i, /timeout/i, /unresponsive/i, /glitch/i],
  security: [/secure/i, /privacy/i, /data.*safe/i, /encryption/i, /compliance/i, /gdpr/i, /pci/i, /hipaa/i, /breach/i, /permission/i],
  support_quality: [/no response/i, /ignored/i, /useless/i, /unhelpful/i, /slow.*support/i, /no help/i, /not answering/i, /rude/i],
  integration: [/doesn't integrate/i, /no.*api/i, /can't connect/i, /sync.*issue/i, /import.*fail/i, /export.*broken/i, /integrat/i, /connect.*to/i],
  scalability: [/outgrow/i, /scale/i, /limit/i, /cap/i, /max.*out/i, /enterprise.*plan/i, /grow/i, /volume/i],
  unknown: [],
};

export const InteractionSchema = z.object({
  id: z.string(),
  customerId: z.string().min(1),
  agentId: z.string().min(1),
  channel: InteractionChannelEnum,
  context: z.string().default(''),
  outcome: z.enum(['positive', 'negative', 'neutral', 'conversion', 'churn', 'referral']).default('neutral'),
  sentiment: z.number().min(-1).max(1).default(0),
  duration: z.number().min(0).default(0),
  text: z.string().default(''),
  objectionCategories: z.array(ObjectionCategoryEnum).default([]),
  objectionPhrases: z.array(z.string()).default([]),
  triggerFrameworks: z.array(PsychologyFrameworkEnum).default([]),
  triggerPhrases: z.array(z.string()).default([]),
  sourceReliability: z.number().min(0).max(1).default(0.5),
  language: z.string().default('en'),
  metadata: z.record(z.string(), z.unknown()).default({}),
  createdAt: z.string(),
});

export type Interaction = z.infer<typeof InteractionSchema>;

export const SegmentSchema = z.object({
  id: z.string(),
  name: z.string(),
  size: z.number().min(0).default(0),
  avgLtv: z.number().min(0).default(0),
  churnRate: z.number().min(0).max(1).default(0),
  activationRate: z.number().min(0).max(1).default(0),
  retentionRate: z.number().min(0).max(1).default(0),
  growthRate: z.number().min(0).max(1).default(0),
  avgSentiment: z.number().min(-1).max(1).default(0),
  commonObjections: z.array(ObjectionCategoryEnum).default([]),
  effectiveTriggers: z.array(PsychologyFrameworkEnum).default([]),
  topFeatures: z.array(z.string()).default([]),
  avgTimeToValue: z.number().min(0).default(0),
  score: z.number().min(0).max(10).default(5.0),
  dataConfidence: z.number().min(0).max(1).default(0),
  status: z.enum(['elite', 'growing', 'at_risk', 'churning', 'dead', 'collecting']).default('collecting'),
  consecutiveLowScoreDays: z.number().default(0),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type Segment = z.infer<typeof SegmentSchema>;

export const PatternInsightSchema = z.object({
  id: z.string(),
  type: z.enum(['objection_trend', 'trigger_performance', 'segment_shift', 'churn_prediction', 'behavioral_pattern', 'opportunity']),
  title: z.string(),
  description: z.string(),
  segmentId: z.string().optional(),
  confidence: z.number().min(0).max(1).default(0),
  sourceType: z.enum(['analytics', 'sop', 'agent_observation', 'inference']).default('inference'),
  sourceLabel: z.string().default('Psychology Engine'),
  sampleSize: z.number().default(0),
  appliesTo: z.array(z.string()).default([]),
  action: z.string().default(''),
  severity: z.enum(['critical', 'warning', 'info']).default('info'),
  isHypothesis: z.boolean().default(true),
  createdAt: z.string(),
});

export type PatternInsight = z.infer<typeof PatternInsightSchema>;

export const ChurnPredictionSchema = z.object({
  id: z.string(),
  customerId: z.string(),
  segmentId: z.string().optional(),
  probability: z.number().min(0).max(1),
  predictedBy: z.string().default('Psychology Engine'),
  windowDays: z.number().default(14),
  signals: z.array(z.string()).default([]),
  recommendedAction: z.string().default(''),
  createdAt: z.string(),
});

export type ChurnPrediction = z.infer<typeof ChurnPredictionSchema>;

export const PsycheEngineStateSchema = z.object({
  interactionsTotal: z.number().default(0),
  segmentsTotal: z.number().default(0),
  insightsGenerated: z.number().default(0),
  lastBatchRun: z.string().nullable().default(null),
  overflowBufferUsage: z.number().min(0).max(100).default(0),
  systemHealthy: z.boolean().default(true),
  trustSystemHealthy: z.boolean().default(true),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type PsycheEngineState = z.infer<typeof PsycheEngineStateSchema>;

export const PsycheEngineHealthSchema = z.object({
  status: z.enum(['ok', 'degraded', 'critical']),
  interactionsLogged24h: z.number().default(0),
  segmentsActive: z.number().default(0),
  insightsGenerated24h: z.number().default(0),
  agentsConsumingInsights: z.number().default(0),
  lastBatchRun: z.string().nullable().default(null),
  avgBatchDurationMs: z.number().default(0),
  trustSystemHealthy: z.boolean().default(true),
  overflowBufferUsage: z.number().default(0),
});

export type PsycheEngineHealth = z.infer<typeof PsycheEngineHealthSchema>;

export function generatePsycheId(): string {
  return `psy-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

export function generateSegmentId(): string {
  return `seg-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

export function generateChurnPredictionId(): string {
  return `churn-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}
