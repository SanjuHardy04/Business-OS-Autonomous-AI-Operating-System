import type {
  FrameworkAdapter, AdapterFramework, AdapterInfo,
  AdapterHealth, AdapterRegistryConfig, AethosAgentProxy,
} from './types';
import { AdapterRegistryConfigSchema } from './types';
import { wrapAsAethosAgent } from './adapter';

export class AdapterRegistry {
  private adapters = new Map<AdapterFramework, FrameworkAdapter>();
  private agents = new Map<string, AethosAgentProxy>();
  private config: AdapterRegistryConfig;
  private listeners = new Set<(event: string, data: unknown) => void>();

  constructor(config?: Partial<AdapterRegistryConfig>) {
    this.config = AdapterRegistryConfigSchema.parse(config ?? {});
  }

  getConfig(): AdapterRegistryConfig {
    return { ...this.config };
  }

  register(adapter: FrameworkAdapter): void {
    if (this.adapters.size >= this.config.maxAdapters) {
      throw new Error(`Max adapters reached (${this.config.maxAdapters})`);
    }
    if (this.adapters.has(adapter.framework)) {
      throw new Error(`Adapter already registered for framework "${adapter.framework}"`);
    }
    this.adapters.set(adapter.framework, adapter);
    this.emit('registered', { framework: adapter.framework });
  }

  unregister(framework: AdapterFramework): boolean {
    const removed = this.adapters.delete(framework);
    if (removed) {
      for (const [id, agent] of this.agents) {
        if (agent.framework === framework) {
          this.agents.delete(id);
        }
      }
      this.emit('unregistered', { framework });
    }
    return removed;
  }

  getAdapter(framework: AdapterFramework): FrameworkAdapter | undefined {
    return this.adapters.get(framework);
  }

  hasAdapter(framework: AdapterFramework): boolean {
    return this.adapters.has(framework);
  }

  listAdapters(): FrameworkAdapter[] {
    return Array.from(this.adapters.values());
  }

  getRegisteredFrameworks(): AdapterFramework[] {
    return Array.from(this.adapters.keys());
  }

  getAdapterInfo(framework: AdapterFramework): AdapterInfo | null {
    return this.adapters.get(framework)?.getInfo() ?? null;
  }

  getAllAdapterInfo(): AdapterInfo[] {
    return Array.from(this.adapters.values()).map(a => a.getInfo());
  }

  getAdapterHealth(framework: AdapterFramework): AdapterHealth | null {
    return this.adapters.get(framework)?.getHealth() ?? null;
  }

  getAllAdapterHealth(): AdapterHealth[] {
    return Array.from(this.adapters.values()).map(a => a.getHealth());
  }

  createAgent(framework: AdapterFramework, name?: string): AethosAgentProxy {
    const adapter = this.adapters.get(framework);
    if (!adapter) throw new Error(`No adapter registered for framework "${framework}"`);
    const allowed = this.agents.size < this.config.maxAdapters;
    if (!allowed) throw new Error(`Max agents reached (${this.config.maxAdapters})`);
    const agent = wrapAsAethosAgent(adapter, name);
    this.agents.set(agent.id, agent);
    this.emit('agent-created', { id: agent.id, framework: agent.framework, name: agent.name });
    return agent;
  }

  getAgent(id: string): AethosAgentProxy | undefined {
    return this.agents.get(id);
  }

  listAgents(): AethosAgentProxy[] {
    return Array.from(this.agents.values());
  }

  removeAgent(id: string): boolean {
    const removed = this.agents.delete(id);
    if (removed) this.emit('agent-removed', { id });
    return removed;
  }

  on(callback: (event: string, data: unknown) => void): () => void {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  private emit(event: string, data: unknown): void {
    for (const cb of this.listeners) {
      try { cb(event, data); } catch { }
    }
  }

  getStats(): { totalAdapters: number; totalAgents: number; frameworks: string[] } {
    return {
      totalAdapters: this.adapters.size,
      totalAgents: this.agents.size,
      frameworks: Array.from(this.adapters.keys()),
    };
  }

  reset(): void {
    this.adapters.clear();
    this.agents.clear();
    this.emit('reset', {});
  }
}

export const adapterRegistry = new AdapterRegistry();
