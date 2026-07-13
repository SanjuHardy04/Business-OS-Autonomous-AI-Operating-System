import { z } from 'zod';

export const InstructionsConfigSchema = z.object({
  maxPromptTokens: z.number().min(500).max(8000).default(3000),
  devPromptTokens: z.number().min(1000).max(16000).default(5000),
  deployMinScore: z.number().min(0).max(10).default(7.0),
  staleDaysWarning: z.number().min(1).max(365).default(30),
  staleDaysCritical: z.number().min(1).max(730).default(60),
  maxDeploysPerDay: z.number().min(1).max(10).default(3),
  cacheTTLHours: z.number().min(1).max(168).default(24),
  hardTokenCeiling: z.number().min(1000).max(16000).default(8000),
  maxTestCasesPerDept: z.number().min(1).max(50).default(10),
  enableSelfGuarding: z.boolean().default(true),
  enableDeferredLoading: z.boolean().default(true),
  enableVersionCheck: z.boolean().default(true),
  enableAutoRollback: z.boolean().default(true),
});

export type InstructionsConfig = z.infer<typeof InstructionsConfigSchema>;

let config: InstructionsConfig = InstructionsConfigSchema.parse({});

export function getConfig(): InstructionsConfig {
  return { ...config };
}

export function updateConfig(updates: Partial<InstructionsConfig>): InstructionsConfig {
  const merged = { ...config, ...updates };
  const parsed = InstructionsConfigSchema.safeParse(merged);
  if (!parsed.success) {
    throw new Error(`Invalid config: ${parsed.error.flatten().fieldErrors}`);
  }
  config = parsed.data;
  return getConfig();
}

export function resetConfig(): InstructionsConfig {
  config = InstructionsConfigSchema.parse({});
  return getConfig();
}
