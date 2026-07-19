import { z } from 'zod';
import { AGENT_TIERS, DEPARTMENT_IDS } from '../agent-config-types';

export const BLUEPRINT_CATALOG_VERSION = '1.0.0';

export const CatalogEntrySchema = z.object({
  id: z.string().min(1).max(64).regex(/^[a-z0-9-]+$/, 'Must be lowercase alphanumeric with dashes'),
  name: z.string().min(1).max(128),
  description: z.string().default(''),
  category: z.string().default('general'),
  tags: z.array(z.string()).default([]),
  icon: z.string().default('📦'),
  accentColor: z.string().default('teal'),
  version: z.string().regex(/^\d+\.\d+\.\d+$/, 'Must follow semver'),
  model: z.string().min(1).max(64),
  tier: z.enum(AGENT_TIERS),
  role: z.string().min(1).max(512),
  departmentId: z.enum(DEPARTMENT_IDS).optional(),
  autonomyLevel: z.number().int().refine((v): v is 1 | 2 | 3 => [1, 2, 3].includes(v), { message: 'Must be 1, 2, or 3' }).default(2),
  dailyBudget: z.number().nonnegative().default(25),
  systemPrompt: z.string().max(32768).optional(),
  toolNames: z.array(z.string().min(1)).max(256).optional(),
});
export type CatalogEntry = z.infer<typeof CatalogEntrySchema>;

export const DeployCatalogEntrySchema = z.object({
  name: z.string().min(1).max(128),
  agentId: z.string().min(1).max(64).regex(/^[a-z0-9-]+$/).optional(),
});
export type DeployCatalogEntry = z.infer<typeof DeployCatalogEntrySchema>;

export const DeployResultSchema = z.object({
  agentId: z.string(),
  name: z.string(),
  status: z.enum(['deploying', 'deployed', 'failed']),
  warnings: z.array(z.string()).default([]),
});
export type DeployResult = z.infer<typeof DeployResultSchema>;

export const BlueprintRecommendationSchema = z.object({
  blueprintId: z.string(),
  name: z.string(),
  confidence: z.number().min(0).max(1),
  reason: z.string(),
});
export type BlueprintRecommendation = z.infer<typeof BlueprintRecommendationSchema>;

export const CatalogQuerySchema = z.object({
  query: z.string().default(''),
  category: z.string().optional(),
  tag: z.string().optional(),
  limit: z.number().int().positive().max(100).default(20),
  offset: z.number().int().nonnegative().default(0),
});
export type CatalogQuery = z.infer<typeof CatalogQuerySchema>;
