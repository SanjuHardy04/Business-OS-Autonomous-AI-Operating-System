import { z } from 'zod';
import {
  QAREWRITE_THRESHOLD, QABLOCK_THRESHOLD, QAQUARANTINE_THRESHOLD,
  QADEFAULT_SCORE, QAMAX_CHECKS_PER_AGENT_PER_MIN,
  QACHECK_TIMEOUT_MS, QATOTAL_TIMEOUT_MS, QADEEP_SCAN_RATE,
  QA_OSCILLATION_WINDOW_DAYS, QA_OSCILLATION_AMPLITUDE,
} from './types';

export interface QAConfig {
  passThreshold: number;
  rewriteThreshold: number;
  blockThreshold: number;
  quarantineThreshold: number;
  defaultScore: number;
  maxChecksPerAgentPerMin: number;
  deepScanSampleRate: number;
  checkTimeoutMs: number;
  totalQaTimeoutMs: number;
  oscillationWindowDays: number;
  oscillationAmplitudeThreshold: number;
  modelFallbackOrder: string[];
  quarantineWebhook: string;
}

export const DEFAULT_QA_CONFIG: QAConfig = {
  passThreshold: 0.80,
  rewriteThreshold: QAREWRITE_THRESHOLD,
  blockThreshold: QABLOCK_THRESHOLD,
  quarantineThreshold: QAQUARANTINE_THRESHOLD,
  defaultScore: QADEFAULT_SCORE,
  maxChecksPerAgentPerMin: QAMAX_CHECKS_PER_AGENT_PER_MIN,
  deepScanSampleRate: QADEEP_SCAN_RATE,
  checkTimeoutMs: QACHECK_TIMEOUT_MS,
  totalQaTimeoutMs: QATOTAL_TIMEOUT_MS,
  oscillationWindowDays: QA_OSCILLATION_WINDOW_DAYS,
  oscillationAmplitudeThreshold: QA_OSCILLATION_AMPLITUDE,
  modelFallbackOrder: ['claude-sonnet-4', 'openai-gpt-4o', 'keyword'],
  quarantineWebhook: '',
};

const ConfigFileSchema = z.object({
  passThreshold: z.number().min(0).max(1).optional(),
  rewriteThreshold: z.number().min(0).max(1).optional(),
  blockThreshold: z.number().min(0).max(1).optional(),
  quarantineThreshold: z.number().min(0).max(1).optional(),
  defaultScore: z.number().min(0).max(1).optional(),
  maxChecksPerAgentPerMin: z.number().int().min(1).max(10000).optional(),
  deepScanSampleRate: z.number().min(0).max(1).optional(),
  checkTimeoutMs: z.number().int().min(1000).max(120000).optional(),
  totalQaTimeoutMs: z.number().int().min(5000).max(300000).optional(),
  oscillationWindowDays: z.number().int().min(1).max(30).optional(),
  oscillationAmplitudeThreshold: z.number().min(0).max(1).optional(),
  modelFallbackOrder: z.array(z.string()).min(1).max(10).optional(),
  quarantineWebhook: z.string().max(500).optional(),
});

export type ConfigUpdate = z.infer<typeof ConfigFileSchema>;

let currentConfig: QAConfig = { ...DEFAULT_QA_CONFIG };

export function getConfig(): QAConfig {
  return { ...currentConfig };
}

export function updateConfig(update: ConfigUpdate): QAConfig {
  const parsed = ConfigFileSchema.parse(update);
  currentConfig = {
    ...currentConfig,
    ...Object.fromEntries(
      Object.entries(parsed).filter(([_, v]) => v !== undefined)
    ),
  };
  return getConfig();
}

export function resetConfig(): QAConfig {
  currentConfig = { ...DEFAULT_QA_CONFIG };
  return getConfig();
}

export function loadConfigFromFile(configPath: string): QAConfig {
  try {
    const fs = require('node:fs');
    const raw = fs.readFileSync(configPath, 'utf-8');
    const json = JSON.parse(raw);
    const parsed = ConfigFileSchema.parse(json);
    currentConfig = {
      ...DEFAULT_QA_CONFIG,
      ...Object.fromEntries(
        Object.entries(parsed).filter(([_, v]) => v !== undefined)
      ),
    };
  } catch {
    currentConfig = { ...DEFAULT_QA_CONFIG };
  }
  return getConfig();
}
