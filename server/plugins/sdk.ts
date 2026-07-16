import { z } from 'zod';

export const PluginTypeSchema = z.enum([
  'provider',
  'channel',
  'memory',
  'tool',
  'middleware',
  'ui',
]);

export const PluginManifestSchema = z.object({
  id: z.string().min(1).regex(/^[a-z0-9-]+$/, 'id must be kebab-case'),
  name: z.string().min(1),
  version: z.string().min(1),
  description: z.string().default(''),
  type: PluginTypeSchema,
  author: z.string().default('unknown'),
  dependencies: z.array(z.string()).default([]),
  permissions: z.array(z.string()).default([]),
  entrypoint: z.string().default('index.ts'),
  enabled: z.boolean().default(true),
});

export type PluginType = z.infer<typeof PluginTypeSchema>;
export type PluginManifest = z.infer<typeof PluginManifestSchema>;

export interface PluginContext {
  agentId?: string;
  config: Record<string, unknown>;
  logger: (level: 'info' | 'warn' | 'error', msg: string, extra?: unknown) => void;
  registerTool?: (tool: unknown) => void;
  registerProvider?: (provider: unknown) => void;
  registerChannel?: (channel: unknown) => void;
}

export interface PluginModule {
  manifest: PluginManifest;
  onLoad?: (ctx: PluginContext) => Promise<void> | void;
  onUnload?: (ctx: PluginContext) => Promise<void> | void;
  onConfigChange?: (ctx: PluginContext, config: Record<string, unknown>) => Promise<void> | void;
  exports?: Record<string, unknown>;
}

export class PluginError extends Error {
  constructor(
    public readonly code: 'NOT_FOUND' | 'ALREADY_LOADED' | 'DEP_MISSING' | 'INVALID' | 'LOAD_FAILED' | 'UNLOAD_FAILED',
    message: string,
  ) {
    super(message);
    this.name = 'PluginError';
  }
}

export function validateManifest(raw: unknown): PluginManifest {
  const result = PluginManifestSchema.safeParse(raw);
  if (!result.success) {
    throw new PluginError('INVALID', `Invalid plugin manifest: ${result.error.issues.map(i => i.path.join('.')).join(', ')}`);
  }
  return result.data;
}

export function detectDependencyIssues(manifest: PluginManifest, loadedIds: Set<string>): string[] {
  return manifest.dependencies.filter(dep => !loadedIds.has(dep));
}
