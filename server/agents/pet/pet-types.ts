import { z } from 'zod';
import { AgentManifestSchema } from '../manifests/manifest-types';
import { PersonalityProfileSchema } from '../advanced/personality';
import { ToolAccessPolicySchema } from '../security/tool-access';

export const PetMetaSchema = z.object({
  name: z.string().min(1).max(256),
  description: z.string().max(2048).default(''),
  author: z.string().max(256).default(''),
  exportedAt: z.string(),
  sourceAgentId: z.string().min(1).max(64),
  tags: z.array(z.string().min(1).max(64)).default([]),
  appVersion: z.string().max(32).default(''),
});

export type PetMeta = z.infer<typeof PetMetaSchema>;

export const PetSchema = z.object({
  petVersion: z.string().regex(/^\d+\.\d+\.\d+$/, 'Must follow semver (e.g. 1.0.0)'),
  meta: PetMetaSchema,
  manifest: AgentManifestSchema,
  personality: PersonalityProfileSchema.optional(),
  toolPolicy: ToolAccessPolicySchema.optional(),
});

export type PetBundle = z.infer<typeof PetSchema>;

export const PET_CURRENT_VERSION = '1.0.0';

export interface PetExportOpts {
  includePersonality?: boolean;
  includeToolPolicy?: boolean;
}

export interface PetImportOpts {
  id?: string;
  name?: string;
}

export interface PetImportResult {
  agentId: string;
  sourceAgentId: string;
  warnings: string[];
}

export interface PetValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}
