import { z } from 'zod';

export const TRUST_CUSTOMER_FILE = 'trust-customer.json';
export const TRUST_STATE_FILE = 'trust-customer-state.json';
export const MAX_CONFIDENCE_EVENTS = 50000;
export const MAX_CITATIONS = 50000;

export const TRANSPARENCY_MODES = ['full', 'natural', 'minimal', 'internal'] as const;
export type TransparencyMode = typeof TRANSPARENCY_MODES[number];

export const SOURCE_RELIABILITY = ['sop', 'analytics', 'agent_observation', 'inference'] as const;
export type SourceReliability = typeof SOURCE_RELIABILITY[number];

export const SOURCE_RELIABILITY_VALUES: Record<SourceReliability, number> = {
  sop: 1.0,
  analytics: 0.85,
  agent_observation: 0.4,
  inference: 0.1,
};

export const SOURCE_TYPE_LABELS: Record<SourceReliability, string> = {
  sop: 'SOP Engine / Verified Document',
  analytics: 'Analytics Dashboard',
  agent_observation: 'Agent Direct Observation',
  inference: 'AI Inference / Estimate',
};

export const ConfidenceScoreSchema = z.object({
  value: z.number().min(0).max(1),
  sourceReliability: z.number().min(0).max(1),
  recencyPenalty: z.number().min(0).max(1),
  dataPrecision: z.number().min(0).max(1),
  sourceType: z.enum(SOURCE_RELIABILITY),
  sourceLabel: z.string(),
  recencyHours: z.number().min(0),
  isPrediction: z.boolean().default(false),
  crossedReferenced: z.boolean().default(false),
  crossReferenceMismatch: z.boolean().default(false),
  detail: z.string().default(''),
});

export type ConfidenceScore = z.infer<typeof ConfidenceScoreSchema>;

export const ConfidenceEventSchema = z.object({
  id: z.string(),
  agentId: z.string(),
  claim: z.string(),
  confidence: ConfidenceScoreSchema,
  timestamp: z.string(),
  durationMs: z.number().default(0),
});

export type ConfidenceEvent = z.infer<typeof ConfidenceEventSchema>;

export const CitationSchema = z.object({
  citation: z.string(),
  sourceId: z.string(),
  sourceTitle: z.string(),
  sourceUrl: z.string().default(''),
  matchStatus: z.enum(['matched', 'not_found', 'ambiguous', 'deleted']),
  matchedAt: z.string(),
});

export type Citation = z.infer<typeof CitationSchema>;

export const CitationEventSchema = z.object({
  id: z.string(),
  agentId: z.string(),
  claim: z.string(),
  citations: z.array(CitationSchema).default([]),
  timestamp: z.string(),
  durationMs: z.number().default(0),
});

export type CitationEvent = z.infer<typeof CitationEventSchema>;

export const TransparencyConfigSchema = z.object({
  mode: z.enum(TRANSPARENCY_MODES),
  modeLabel: z.string(),
  showConfidence: z.boolean(),
  showCitation: z.boolean(),
  confidenceThreshold: z.number().min(0).max(1),
  naturalLanguageThreshold: z.number().min(0).max(1),
  collapsedCitationThreshold: z.number().int().min(1).max(20),
});

export type TransparencyConfig = z.infer<typeof TransparencyConfigSchema>;

export const TRANSPARENCY_MODE_CONFIGS: Record<TransparencyMode, Omit<TransparencyConfig, 'confidenceThreshold' | 'naturalLanguageThreshold' | 'collapsedCitationThreshold'>> = {
  full: { mode: 'full', modeLabel: 'Full Transparency', showConfidence: true, showCitation: true },
  natural: { mode: 'natural', modeLabel: 'Natural Language', showConfidence: false, showCitation: true },
  minimal: { mode: 'minimal', modeLabel: 'Minimal', showConfidence: false, showCitation: false },
  internal: { mode: 'internal', modeLabel: 'Internal Only', showConfidence: true, showCitation: true },
};

export const TrustSessionSchema = z.object({
  sessionId: z.string(),
  customerId: z.string().default(''),
  mode: z.enum(TRANSPARENCY_MODES),
  agentsInvolved: z.array(z.string()).default([]),
  confidenceEvents: z.array(ConfidenceEventSchema).default([]),
  citationEvents: z.array(CitationEventSchema).default([]),
  messagesSent: z.number().default(0),
  messagesBlocked: z.number().default(0),
  lastModeOverride: z.string().nullable().default(null),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type TrustSession = z.infer<typeof TrustSessionSchema>;

export const AgentTrustProfileSchema = z.object({
  agentId: z.string(),
  agentName: z.string(),
  dept: z.string().default(''),
  totalClaimsScored: z.number().default(0),
  avgConfidence: z.number().default(1.0),
  minConfidence: z.number().default(1.0),
  maxConfidence: z.number().default(1.0),
  citationsGenerated: z.number().default(0),
  citationsResolved: z.number().default(0),
  citationsFailed: z.number().default(0),
  messagesBlocked: z.number().default(0),
  messagesSent: z.number().default(0),
  selfCorrections: z.number().default(0),
  transparencyViolations: z.number().default(0),
  lastClaimTime: z.string().nullable().default(null),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type AgentTrustProfile = z.infer<typeof AgentTrustProfileSchema>;

export const TrustStateSchema = z.object({
  sessions: z.array(TrustSessionSchema).default([]),
  agentProfiles: z.array(AgentTrustProfileSchema).default([]),
  lastScoredAt: z.string().nullable().default(null),
  lastCitationAt: z.string().nullable().default(null),
  systemHealthy: z.boolean().default(true),
  emergencyMode: z.boolean().default(false),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type TrustState = z.infer<typeof TrustStateSchema>;

export function generateTrustEventId(): string {
  return `tc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function generateSessionId(): string {
  return `tses-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function getDefaultTransparencyConfig(overrides?: Partial<TransparencyConfig>): TransparencyConfig {
  return TransparencyConfigSchema.parse({
    mode: 'natural',
    modeLabel: 'Natural Language',
    showConfidence: false,
    showCitation: true,
    confidenceThreshold: 0.5,
    naturalLanguageThreshold: 0.7,
    collapsedCitationThreshold: 3,
    ...overrides,
  });
}

export const ScoredClaimSchema = z.object({
  rawClaim: z.string(),
  confidence: ConfidenceScoreSchema,
  citations: z.array(CitationSchema).default([]),
  enrichedMessage: z.string(),
  transparencyModeUsed: z.enum(TRANSPARENCY_MODES),
  blocked: z.boolean(),
  blockReason: z.string().default(''),
  timestamp: z.string(),
});

export type ScoredClaim = z.infer<typeof ScoredClaimSchema>;

export const TrustCustomerHealthSchema = z.object({
  status: z.enum(['ok', 'degraded', 'critical']),
  avgConfidence: z.number(),
  sessionsActive: z.number(),
  agentsTracked: z.number(),
  citationsResolved24h: z.number().default(0),
  citationsTotal24h: z.number().default(0),
  messagesScored24h: z.number().default(0),
  messagesBlocked24h: z.number().default(0),
  minutesSinceLastScore: z.number().default(-1),
  minutesSinceLastCitation: z.number().default(-1),
  transparencyModeDistribution: z.record(z.string(), z.number()).default({}),
  emergencyMode: z.boolean().default(false),
});

export type TrustCustomerHealth = z.infer<typeof TrustCustomerHealthSchema>;
