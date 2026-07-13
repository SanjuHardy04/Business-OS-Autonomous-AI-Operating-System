import { z } from 'zod';
import type { CommConfig } from './types';
import { DEFAULT_COMM_CONFIG } from './types';

const ConfigFileSchema = z.object({
  maxMessagesPerMinutePerAgent: z.number().int().min(1).max(10000).optional(),
  maxUnreadAgeHours: z.number().int().min(1).max(720).optional(),
  maxRetries: z.number().int().min(0).max(10).optional(),
  retryBaseDelayMs: z.number().int().min(100).max(60000).optional(),
  archiveAfterDays: z.number().int().min(1).max(365).optional(),
  dlqWarningThreshold: z.number().int().min(10).max(100000).optional(),
  dlqCriticalThreshold: z.number().int().min(100).max(500000).optional(),
  backpressureThreshold: z.number().int().min(100).max(100000).optional(),
  maxBatchFanOut: z.number().int().min(5).max(500).optional(),
  walFlushIntervalMs: z.number().int().min(50).max(10000).optional(),
  healthCheckIntervalMs: z.number().int().min(1000).max(60000).optional(),
  zombieAfterHours: z.number().int().min(1).max(720).optional(),
});

export type ConfigUpdate = z.infer<typeof ConfigFileSchema>;

let currentConfig: CommConfig = { ...DEFAULT_COMM_CONFIG };

export function getConfig(): CommConfig {
  return { ...currentConfig };
}

export function updateConfig(update: ConfigUpdate): CommConfig {
  const parsed = ConfigFileSchema.parse(update);
  currentConfig = {
    ...currentConfig,
    ...Object.fromEntries(
      Object.entries(parsed).filter(([_, v]) => v !== undefined)
    ),
  };
  return getConfig();
}

export function resetConfig(): CommConfig {
  currentConfig = { ...DEFAULT_COMM_CONFIG };
  return getConfig();
}

export function loadConfigFromFile(configPath: string): CommConfig {
  try {
    const fs = require('node:fs');
    const raw = fs.readFileSync(configPath, 'utf-8');
    const json = JSON.parse(raw);
    const parsed = ConfigFileSchema.parse(json);
    currentConfig = {
      ...DEFAULT_COMM_CONFIG,
      ...Object.fromEntries(
        Object.entries(parsed).filter(([_, v]) => v !== undefined)
      ),
    };
  } catch {
    currentConfig = { ...DEFAULT_COMM_CONFIG };
  }
  return getConfig();
}
