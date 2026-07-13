import { z } from 'zod';

export const TrustCustomerConfigSchema = z.object({
  minConfidenceToAutoSend: z.number().min(0).max(1).default(0.5),
  maxCitationsPerMessage: z.number().int().min(1).max(50).default(3),
  recencyPenaltyDays: z.number().min(1).max(365).default(7),
  defaultModeB2B: z.enum(['full', 'natural', 'minimal', 'internal']).default('full'),
  defaultModeConsumer: z.enum(['full', 'natural', 'minimal', 'internal']).default('natural'),
  defaultModeSocial: z.enum(['full', 'natural', 'minimal', 'internal']).default('minimal'),
  confidenceStalenessMinutes: z.number().int().min(1).max(1440).default(60),
  emergencyOverrideEnabled: z.boolean().default(true),
  maxNotificationsDaily: z.number().int().min(0).max(100).default(5),
  maxClaimsPerSession: z.number().int().min(1).max(10000).default(500),
  maxCitationsResolveMs: z.number().int().min(100).max(10000).default(2000),
  fullModeThreshold: z.number().min(0).max(1).default(0.95),
  naturalModeThreshold: z.number().min(0).max(1).default(0.70),
  blockThreshold: z.number().min(0).max(1).default(0.25),
  humanReviewThreshold: z.number().min(0).max(1).default(0.50),
});

export type TrustCustomerConfig = z.infer<typeof TrustCustomerConfigSchema>;

export const DEFAULT_TRUST_CONFIG: TrustCustomerConfig = TrustCustomerConfigSchema.parse({});

export let currentConfig: TrustCustomerConfig = { ...DEFAULT_TRUST_CONFIG };

export function updateConfig(updates: Partial<TrustCustomerConfig>): TrustCustomerConfig {
  const parsed = TrustCustomerConfigSchema.partial().parse(updates);
  currentConfig = { ...currentConfig, ...Object.fromEntries(
    Object.entries(parsed).filter(([_, v]) => v !== undefined)
  ) };
  return currentConfig;
}

export function getConfig(): TrustCustomerConfig {
  return { ...currentConfig };
}

export function resetConfig(): TrustCustomerConfig {
  currentConfig = { ...DEFAULT_TRUST_CONFIG };
  return currentConfig;
}
