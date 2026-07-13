import { z } from 'zod';

export const AcquisitionConfigSchema = z.object({
  totalDailyBudget: z.number().int().min(0).max(10000000).default(50000),
  maxActiveChannels: z.number().int().min(1).max(50).default(20),
  newChannelTestBudget: z.number().int().min(100).max(50000).default(5000),
  newChannelTestDays: z.number().int().min(1).max(30).default(7),
  autokillROAS: z.number().min(0).max(5).default(0.5),
  autokillDays: z.number().int().min(3).max(60).default(14),
  minChannelAllocation: z.number().min(0.01).max(0.25).default(0.05),
  maxChannelAllocation: z.number().min(0.10).max(1.0).default(0.50),
  attributionModel: z.enum(['first_touch', 'last_touch', 'linear']).default('linear'),
  creativeVariantsPerCampaign: z.number().int().min(3).max(50).default(10),
  qaRequired: z.boolean().default(true),
  floodProtectionThreshold: z.number().min(2).max(100).default(5),
  floodProtectionMinutes: z.number().int().min(10).max(1440).default(60),
  budgetWarningThreshold: z.number().min(0.1).max(1).default(0.8),
  autoPilotMode: z.boolean().default(false),
});

export type AcquisitionConfig = z.infer<typeof AcquisitionConfigSchema>;

export const DEFAULT_CONFIG: AcquisitionConfig = AcquisitionConfigSchema.parse({});

export let currentConfig: AcquisitionConfig = { ...DEFAULT_CONFIG };

export function updateConfig(updates: Partial<AcquisitionConfig>): AcquisitionConfig {
  const parsed = AcquisitionConfigSchema.partial().parse(updates);
  currentConfig = { ...currentConfig, ...Object.fromEntries(
    Object.entries(parsed).filter(([_, v]) => v !== undefined)
  ) };
  return currentConfig;
}

export function getConfig(): AcquisitionConfig {
  return { ...currentConfig };
}

export function resetConfig(): AcquisitionConfig {
  currentConfig = { ...DEFAULT_CONFIG };
  return currentConfig;
}
