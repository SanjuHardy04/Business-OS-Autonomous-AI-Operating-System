import { BaseFileStore } from '../../lib/BaseFileStore';
import {
  type GraphIndex,
  type GraphifyConfig,
  EMPTY_GRAPH_INDEX,
  DEFAULT_GRAPHIFY_CONFIG,
  GRAPHIFY_FILE as GRAPHIFY_INDEX_FILE,
  GRAPHIFY_CONFIG_FILE,
} from './types';

class GraphIndexStore extends BaseFileStore<GraphIndex> {
  constructor(graphDir: string) {
    super({
      domain: 'GRAPHIFY_INDEX',
      fileName: GRAPHIFY_INDEX_FILE,
      dataDir: graphDir,
      createIfMissing: true,
    });
  }
  protected createDefault(): GraphIndex {
    return EMPTY_GRAPH_INDEX;
  }

  get(): GraphIndex {
    return this.getRaw() ?? EMPTY_GRAPH_INDEX;
  }

  save(index: GraphIndex): boolean {
    index.lastIndexedAt = new Date().toISOString();
    const ok = this.doAtomicWrite(index);
    if (ok) this.cache = index;
    return ok;
  }
}

class GraphConfigStore extends BaseFileStore<GraphifyConfig> {
  constructor(graphDir: string) {
    super({
      domain: 'GRAPHIFY_CONFIG',
      fileName: GRAPHIFY_CONFIG_FILE,
      dataDir: graphDir,
      createIfMissing: true,
    });
  }
  protected createDefault(): GraphifyConfig {
    return { ...DEFAULT_GRAPHIFY_CONFIG };
  }

  get(): GraphifyConfig {
    return this.getRaw() ?? { ...DEFAULT_GRAPHIFY_CONFIG };
  }

  update(partial: Partial<GraphifyConfig>): boolean {
    const current = this.get();
    const updated = { ...current, ...partial };
    const ok = this.doAtomicWrite(updated);
    if (ok) this.cache = updated;
    return ok;
  }
}

export function createStores(graphDir: string): {
  indexStore: GraphIndexStore;
  configStore: GraphConfigStore;
} {
  return {
    indexStore: new GraphIndexStore(graphDir),
    configStore: new GraphConfigStore(graphDir),
  };
}
