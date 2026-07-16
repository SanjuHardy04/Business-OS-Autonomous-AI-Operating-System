import type { PluginManifest, PluginModule, PluginContext } from './sdk';
import { PluginError, validateManifest, detectDependencyIssues } from './sdk';

export { PluginError, validateManifest, detectDependencyIssues } from './sdk';
export type { PluginManifest, PluginModule, PluginContext, PluginType } from './sdk';

export interface LoadedPlugin {
  manifest: PluginManifest;
  module: PluginModule;
  loadedAt: string;
  status: 'loaded' | 'error';
  error?: string;
}

export interface PluginSystemConfig {
  maxPlugins: number;
  failOnMissingDependency: boolean;
}

const DEFAULT_CONFIG: PluginSystemConfig = {
  maxPlugins: 500,
  failOnMissingDependency: true,
};

export class PluginSystem {
  private readonly plugins = new Map<string, LoadedPlugin>();
  private readonly config: PluginSystemConfig;

  constructor(config: Partial<PluginSystemConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  get size(): number {
    return this.plugins.size;
  }

  list(): LoadedPlugin[] {
    return [...this.plugins.values()];
  }

  get(id: string): LoadedPlugin | undefined {
    return this.plugins.get(id);
  }

  isLoaded(id: string): boolean {
    return this.plugins.has(id);
  }

  private loadedIds(): Set<string> {
    return new Set([...this.plugins.keys()]);
  }

  register(
    module: PluginModule,
    ctx: PluginContext = { config: {}, logger: () => {} },
  ): LoadedPlugin {
    const manifest = validateManifest(module.manifest);
    if (this.plugins.has(manifest.id)) {
      throw new PluginError('ALREADY_LOADED', `[ALREADY_LOADED] Plugin "${manifest.id}" is already loaded`);
    }
    if (this.plugins.size >= this.config.maxPlugins) {
      throw new PluginError('LOAD_FAILED', `[LOAD_FAILED] Plugin limit ${this.config.maxPlugins} reached`);
    }
    const missing = detectDependencyIssues(manifest, this.loadedIds());
    if (missing.length > 0 && this.config.failOnMissingDependency) {
      throw new PluginError('DEP_MISSING', `[DEP_MISSING] Plugin "${manifest.id}" missing dependencies: ${missing.join(', ')}`);
    }
    const entry: LoadedPlugin = {
      manifest,
      module,
      loadedAt: new Date().toISOString(),
      status: 'loaded',
    };
    this.plugins.set(manifest.id, entry);
    if (manifest.enabled && module.onLoad) {
      try {
        const result = module.onLoad(ctx);
        if (result instanceof Promise) {
          result.catch(err => {
            entry.status = 'error';
            entry.error = err instanceof Error ? err.message : String(err);
          });
        }
      } catch (err) {
        entry.status = 'error';
        entry.error = err instanceof Error ? err.message : String(err);
      }
    }
    return entry;
  }

  unregister(id: string, ctx: PluginContext = { config: {}, logger: () => {} }): void {
    const entry = this.plugins.get(id);
    if (!entry) {
      throw new PluginError('NOT_FOUND', `[NOT_FOUND] Plugin "${id}" is not loaded`);
    }
    if (entry.module.onUnload) {
      try {
        const result = entry.module.onUnload(ctx);
        if (result instanceof Promise) {
          result.catch(() => {});
        }
      } catch {
        // unload best-effort
      }
    }
    this.plugins.delete(id);
  }

  getByType(type: PluginManifest['type']): LoadedPlugin[] {
    return this.list().filter(p => p.manifest.type === type);
  }

  configure(id: string, config: Record<string, unknown>, ctx: PluginContext): void {
    const entry = this.plugins.get(id);
    if (!entry) {
      throw new PluginError('NOT_FOUND', `Plugin "${id}" is not loaded`);
    }
    const merged = { ...ctx, config: { ...ctx.config, ...config } };
    const result = entry.module.onConfigChange?.(merged, config);
    if (result instanceof Promise) {
      result.catch(err => {
        entry.status = 'error';
        entry.error = err instanceof Error ? err.message : String(err);
      });
    }
  }

  health(): { ok: boolean; count: number; byType: Record<string, number>; errors: number } {
    const byType: Record<string, number> = {};
    let errors = 0;
    for (const p of this.plugins.values()) {
      byType[p.manifest.type] = (byType[p.manifest.type] ?? 0) + 1;
      if (p.status === 'error') errors++;
    }
    return { ok: errors === 0, count: this.plugins.size, byType, errors };
  }

  clear(): void {
    this.plugins.clear();
  }
}

export const pluginSystem = new PluginSystem();
