import { KillSwitchConfig, KillSwitchConfigSchema } from './types';

const DEFAULT_CONFIG: KillSwitchConfig = {
  costAnomalyThreshold: 500,
  trustDropThreshold: 4.0,
  sustainedDurationMs: 900000,
  behaviorAnomalyThreshold: 80,
  autoKillSustainedMs: 3600000,
  maxKillRate: 10,
  cascadeMaxHops: 3,
  auditMaxEntries: 10000,
};

let currentConfig: KillSwitchConfig = { ...DEFAULT_CONFIG };

export function getConfig(): KillSwitchConfig {
  return { ...currentConfig };
}

export function updateConfig(partial: Partial<KillSwitchConfig>): KillSwitchConfig {
  const merged = { ...currentConfig, ...partial };
  const result = KillSwitchConfigSchema.safeParse(merged);
  if (!result.success) {
    throw new Error(`Invalid config: ${result.error.message}`);
  }
  currentConfig = result.data;
  return { ...currentConfig };
}

export function resetConfig(): KillSwitchConfig {
  currentConfig = { ...DEFAULT_CONFIG };
  return { ...currentConfig };
}
