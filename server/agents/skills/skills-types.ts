import { z } from 'zod';

export const SKILLS_SYSTEM_VERSION = '1.0.0';

export const SkillManifestSchema = z.object({
  id: z.string().min(1).max(64).regex(/^[a-z0-9-]+$/, 'Must be lowercase alphanumeric with dashes'),
  name: z.string().min(1).max(128),
  version: z.string().regex(/^\d+\.\d+\.\d+$/, 'Must follow semver'),
  description: z.string().default(''),
  category: z.string().default('general'),
  tags: z.array(z.string()).default([]),
  icon: z.string().default('🧩'),
  accentColor: z.string().default('teal'),
});
export type SkillManifest = z.infer<typeof SkillManifestSchema>;

export const SkillDefinitionSchema = z.object({
  manifest: SkillManifestSchema,
  tools: z.array(z.string().min(1)).default([]),
  promptFragments: z.array(z.string()).default([]),
  configOverrides: z.record(z.string(), z.unknown()).default({}),
  dependencies: z.array(z.string()).default([]),
  permissions: z.array(z.string()).default([]),
});
export type SkillDefinition = z.infer<typeof SkillDefinitionSchema>;

export const SkillInstallRequestSchema = z.object({
  agentId: z.string().min(1).max(64).regex(/^[a-z0-9-]+$/, 'Must be lowercase alphanumeric with dashes'),
  skillId: z.string().min(1).max(64).regex(/^[a-z0-9-]+$/, 'Must be lowercase alphanumeric with dashes'),
});
export type SkillInstallRequest = z.infer<typeof SkillInstallRequestSchema>;

export const SkillInstallResultSchema = z.object({
  agentId: z.string(),
  skillId: z.string(),
  skillName: z.string(),
  status: z.enum(['installed', 'uninstalled', 'failed']),
  installedTools: z.array(z.string()).default([]),
  warnings: z.array(z.string()).default([]),
});
export type SkillInstallResult = z.infer<typeof SkillInstallResultSchema>;

export const SkillQuerySchema = z.object({
  query: z.string().default(''),
  category: z.string().optional(),
  tag: z.string().optional(),
  limit: z.number().int().positive().max(100).default(20),
  offset: z.number().int().nonnegative().default(0),
});
export type SkillQuery = z.infer<typeof SkillQuerySchema>;
