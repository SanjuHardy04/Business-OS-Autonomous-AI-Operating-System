import { z } from 'zod';
import { PluginSystem } from '../plugins/index';
import {
  PluginManifestSchema,
  validateManifest,
  detectDependencyIssues,
  type PluginManifest,
  type PluginModule,
} from '../plugins/sdk';
import type { PluginContext } from '../plugins/sdk';

export const MarketplaceEntrySchema = z.object({
  manifest: PluginManifestSchema,
  source: z.string().min(1),
});
export type MarketplaceEntry = z.infer<typeof MarketplaceEntrySchema>;

export class PluginRegistry {
  private readonly catalog = new Map<string, MarketplaceEntry>();

  constructor(private readonly system: PluginSystem = new PluginSystem()) {}

  get systemRef(): PluginSystem {
    return this.system;
  }

  publish(entry: MarketplaceEntry): void {
    const parsed = MarketplaceEntrySchema.parse(entry);
    this.catalog.set(parsed.manifest.id, parsed);
  }

  unpublish(id: string): boolean {
    return this.catalog.delete(id);
  }

  available(): MarketplaceEntry[] {
    return [...this.catalog.values()];
  }

  search(query: string): MarketplaceEntry[] {
    const q = query.toLowerCase();
    return this.available().filter(e =>
      e.manifest.id.toLowerCase().includes(q) ||
      e.manifest.name.toLowerCase().includes(q),
    );
  }

  install(id: string, ctx: PluginContext = { config: {}, logger: () => {} }): string {
    const entry = this.catalog.get(id);
    if (!entry) {
      throw new Error(`[NOT_IN_CATALOG] Plugin "${id}" is not available in the registry`);
    }
    const loaded = new Set(this.system.list().map(p => p.manifest.id));
    const issues = detectDependencyIssues(entry.manifest, loaded);
    if (issues.length > 0) {
      throw new Error(`[DEP_ISSUES] ${issues.join('; ')}`);
    }
    const module: PluginModule = { manifest: entry.manifest };
    this.system.register(module, ctx);
    return id;
  }

  uninstall(id: string): void {
    if (!this.system.isLoaded(id)) {
      throw new Error(`[NOT_INSTALLED] Plugin "${id}" is not installed`);
    }
    this.system.unregister(id);
  }

  installed(): string[] {
    return this.system.list().map(p => p.manifest.id);
  }

  isInstalled(id: string): boolean {
    return this.system.isLoaded(id);
  }

  manifestOf(id: string): PluginManifest | undefined {
    return this.system.get(id)?.manifest ?? this.catalog.get(id)?.manifest;
  }
}

export const pluginRegistry = new PluginRegistry();

export function makeManifest(raw: unknown): PluginManifest {
  return validateManifest(raw);
}
