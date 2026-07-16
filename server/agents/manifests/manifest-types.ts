import { z } from 'zod';
import { AGENT_TIERS, AGENT_AUTONOMY_LEVELS, DEPARTMENT_IDS } from '../agent-config-types';

export const HealthProbeConfigSchema = z.object({
  enabled: z.boolean().default(true),
  interval: z.number().positive().default(60000),
  smokeCommand: z.string().optional(),
  timeout: z.number().positive().default(10000),
});

export const DEFAULT_HEALTH_PROBE = { enabled: true, interval: 60000, timeout: 10000 };

export const RuntimeConfigSchema = z.object({
  maxConcurrency: z.number().int().positive().default(1),
  timeout: z.number().positive().default(300000),
  healthProbe: HealthProbeConfigSchema.default(DEFAULT_HEALTH_PROBE),
});

export const DEFAULT_RUNTIME = { maxConcurrency: 1, timeout: 300000, healthProbe: DEFAULT_HEALTH_PROBE };

export const InferenceConfigSchema = z.object({
  primary: z.string().min(1),
  fallback: z.string().optional(),
  temperature: z.number().min(0).max(2).default(0.7),
  maxTokens: z.number().int().positive().default(4096),
});

export const MemoryConfigSchema = z.object({
  provider: z.enum(['hybrid', 'episodic', 'semantic', 'none']).default('hybrid'),
  shortTerm: z.number().int().positive().default(50),
  longTerm: z.boolean().default(true),
  semantic: z.boolean().default(true),
});

export const DEFAULT_MEMORY = { provider: 'hybrid' as const, shortTerm: 50, longTerm: true, semantic: true };

export const TrustConfigSchema = z.object({
  level: z.number().int().min(1).max(5).default(3),
  requireApproval: z.array(z.string()).default([]),
});

export const DEFAULT_TRUST = { level: 3, requireApproval: [] as string[] };

export const McpConfigSchema = z.object({
  enabled: z.boolean().default(true),
  allowedServers: z.array(z.string()).default([]),
  blockedTools: z.array(z.string()).default([]),
});

export const DEFAULT_MCP = { enabled: true, allowedServers: [] as string[], blockedTools: [] as string[] };

export const AgentManifestSchema = z.object({
  id: z.string().min(1).max(64).regex(/^[a-z0-9-]+$/, 'ID must be lowercase alphanumeric with dashes'),
  name: z.string().min(1).max(128),
  role: z.string().min(1).max(512),
  model: z.string().min(1).max(64),
  backupModel: z.string().max(64).optional(),
  autonomyLevel: z.number().int().refine((v): v is 1 | 2 | 3 => [1, 2, 3].includes(v)),
  tier: z.enum(AGENT_TIERS),
  departmentId: z.enum(DEPARTMENT_IDS).optional(),
  departmentHeadId: z.string().max(64).optional(),
  dailyBudget: z.number().nonnegative().default(25),
  icon: z.string().default('robot'),
  accentColor: z.string().default('teal'),
  systemPrompt: z.string().max(32768).optional(),
  toolNames: z.array(z.string().min(1)).max(256).optional(),
  useSystemKey: z.boolean().default(true),
  apiKey: z.string().max(1024).optional(),
  runtime: RuntimeConfigSchema.default(DEFAULT_RUNTIME),
  inference: InferenceConfigSchema.optional(),
  memory: MemoryConfigSchema.default(DEFAULT_MEMORY),
  trust: TrustConfigSchema.default(DEFAULT_TRUST),
  mcp: McpConfigSchema.default(DEFAULT_MCP),
});

export type AgentManifest = z.infer<typeof AgentManifestSchema>;

export const MANIFESTS_DIR = 'manifests';
