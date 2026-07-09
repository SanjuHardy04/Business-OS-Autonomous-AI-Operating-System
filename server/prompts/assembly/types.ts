import { z } from 'zod';

export const PromptLayerEnum = z.enum(['base', 'dept', 'action', 'safety', 'example']);
export type PromptLayer = z.infer<typeof PromptLayerEnum>;

export const PromptVersionSchema = z.object({
  major: z.number().min(0),
  minor: z.number().min(0),
  patch: z.number().min(0),
});
export type PromptVersion = z.infer<typeof PromptVersionSchema>;

export const PromptFileSchema = z.object({
  id: z.string(),
  path: z.string(),
  version: z.string(),
  content: z.string(),
  maxTokens: z.number().min(10).max(8192),
  layer: PromptLayerEnum,
  department: z.string().optional(),
  agentId: z.string().optional(),
  actionType: z.string().optional(),
  updatedAt: z.string(),
  checksum: z.string(),
  enabled: z.boolean().default(true),
});
export type PromptFile = z.infer<typeof PromptFileSchema>;

export const PromptMetadataSchema = z.object({
  id: z.string(),
  name: z.string(),
  version: z.string(),
  layer: PromptLayerEnum,
  maxTokens: z.number(),
  department: z.string().optional(),
  agentId: z.string().optional(),
  actionType: z.string().optional(),
  updatedAt: z.string(),
  enabled: z.boolean(),
});
export type PromptMetadata = z.infer<typeof PromptMetadataSchema>;

export const AssembledPromptSchema = z.object({
  id: z.string(),
  agentId: z.string(),
  actionType: z.string().optional(),
  content: z.string(),
  totalTokens: z.number(),
  layersUsed: z.array(PromptLayerEnum),
  versions: z.record(z.string(), z.string()),
  assembledAt: z.string(),
  cacheKey: z.string(),
  degraded: z.boolean().default(false),
});
export type AssembledPrompt = z.infer<typeof AssembledPromptSchema>;

export const PromptDeployConfigSchema = z.object({
  targetVersion: z.string(),
  canaryPercent: z.number().min(0).max(100).default(0),
  rollbackVersion: z.string().optional(),
  deployStrategy: z.enum(['immediate', 'canary', 'rolling']).default('immediate'),
  createdAt: z.string(),
  deployedAt: z.string().optional(),
  status: z.enum(['pending', 'deploying', 'active', 'rolled-back', 'failed']).default('pending'),
});
export type PromptDeployConfig = z.infer<typeof PromptDeployConfigSchema>;

export const PromptTestResultSchema = z.object({
  promptId: z.string(),
  agentId: z.string(),
  actionType: z.string().optional(),
  totalTests: z.number(),
  passed: z.number(),
  failed: z.number(),
  score: z.number().min(0).max(100),
  regressionDetected: z.boolean(),
  previousScore: z.number().optional(),
  failures: z.array(z.object({
    testId: z.string(),
    expected: z.string(),
    actual: z.string(),
    severity: z.enum(['info', 'warning', 'critical']),
  })),
  timestamp: z.string(),
});
export type PromptTestResult = z.infer<typeof PromptTestResultSchema>;

export const PromptAssemblyConfigSchema = z.object({
  defaultBaseVersion: z.string().default('v3'),
  defaultSafetyVersion: z.string().default('v1'),
  cacheMaxEntries: z.number().default(500),
  cacheTtlMs: z.number().default(300_000),
  enabled: z.boolean().default(true),
  degradedFallback: z.boolean().default(true),
  maxAssemblyTokens: z.number().default(2000),
  hardTokenCeiling: z.number().default(4096),
  truncationPriority: z.array(PromptLayerEnum).default(['example', 'action', 'safety', 'dept', 'base']),
});
export type PromptAssemblyConfig = z.infer<typeof PromptAssemblyConfigSchema>;

export const PromptHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'unhealthy']),
  promptFileCount: z.number(),
  cachedAssemblies: z.number(),
  lastAssemblyTime: z.string().optional(),
  defaultVersion: z.string(),
  errors: z.array(z.string()).default([]),
});
export type PromptHealth = z.infer<typeof PromptHealthSchema>;

export const PROMPT_DIR = 'server/prompts';
export const BASE_DIR = `${PROMPT_DIR}/base`;
export const DEPT_DIR = `${PROMPT_DIR}/dept`;
export const ACTION_DIR = `${PROMPT_DIR}/actions`;
export const SAFETY_DIR = `${PROMPT_DIR}/safety`;
export const EXAMPLE_DIR = `${PROMPT_DIR}/examples`;
export const STORE_FILE = 'prompt-store.json';
export const CACHE_FILE = 'prompt-cache.jsonl';
export const ASSEMBLY_CONFIG_FILE = 'prompt-assembly-config.json';
export const VERSION_HISTORY_FILE = 'prompt-versions.jsonl';
export const TEST_RESULTS_FILE = 'prompt-test-results.jsonl';
export const BACKUP_DIR = 'backups';
export const MAX_JSONL_ENTRIES = 10_000;
export const MAX_BACKUPS = 10;

export const DEFAULT_ASSEMBLY_CONFIG: PromptAssemblyConfig = {
  defaultBaseVersion: 'v3',
  defaultSafetyVersion: 'v1',
  cacheMaxEntries: 500,
  cacheTtlMs: 300_000,
  enabled: true,
  degradedFallback: true,
  maxAssemblyTokens: 2000,
  hardTokenCeiling: 4096,
  truncationPriority: ['example', 'action', 'safety', 'dept', 'base'],
};
