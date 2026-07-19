import { join } from 'path';
import { readdirSync, statSync } from 'fs';
import { logger } from '../../observability/logger';
import { parseFile } from './parser';
import { buildGraph } from './builder';
import { createStores } from './store';
import {
  querySearch, queryDependencies, queryDependents, querySubgraph,
} from './query';
import {
  type GraphIndex, type GraphifyConfig, type GraphQuery, type GraphNode, type GraphEdge,
  DEFAULT_GRAPHIFY_CONFIG, EMPTY_GRAPH_INDEX,
} from './types';
import type { ParseResult } from './parser';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('graphify', `[${ts}] [${level}] ${msg}${extraStr}`);
}

function collectFiles(
  dir: string,
  extensions: string[],
  excludePatterns: string[],
  maxDepth: number,
  currentDepth: number = 0,
): string[] {
  if (currentDepth > maxDepth) return [];
  const files: string[] = [];

  try {
    const entries = readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = join(dir, entry.name).replace(/\\/g, '/');

      if (entry.isDirectory()) {
        if (excludePatterns.some(p => matchGlob(full, p))) continue;
        files.push(...collectFiles(full, extensions, excludePatterns, maxDepth, currentDepth + 1));
      } else if (entry.isFile()) {
        const ext = entry.name.split('.').pop();
        if (!ext || !extensions.includes(`.${ext}`)) continue;
        if (excludePatterns.some(p => matchGlob(full, p))) continue;
        files.push(full);
      }
    }
  } catch {
    // directory doesn't exist or can't be read
  }

  return files;
}

function matchGlob(filePath: string, pattern: string): boolean {
  if (pattern.startsWith('**/')) {
    const suffix = pattern.slice(3);
    return filePath.includes(suffix);
  }
  return filePath.endsWith(pattern);
}

function createGraphDir(projectRoot: string): string {
  return join(projectRoot, '.data', 'graphify').replace(/\\/g, '/');
}

export interface GraphifyHealth {
  ok: boolean;
  indexedFiles: number;
  indexedEntities: number;
  lastIndexedAt: string | null;
  configOverrides: string[];
}

class GraphifyEngine {
  private projectRoot: string;
  private stores: ReturnType<typeof createStores>;
  private _config: GraphifyConfig;

  constructor(projectRoot?: string) {
    this.projectRoot = projectRoot || process.env.GRAPHIFY_PROJECT_ROOT || process.cwd();
    this._config = { ...DEFAULT_GRAPHIFY_CONFIG };

    const graphDir = createGraphDir(this.projectRoot);
    this.stores = createStores(graphDir);
    this._config = this.stores.configStore.get();
  }

  get config(): GraphifyConfig {
    return this._config;
  }

  get index(): GraphIndex {
    return this.stores.indexStore.get();
  }

  saveIndex(data: GraphIndex): boolean {
    return this.stores.indexStore.save(data);
  }

  async reindex(): Promise<GraphIndex> {
    const start = Date.now();
    log('INFO', 'Reindex started', { root: this.projectRoot });

    const extensions = ['.ts', '.tsx'];
    const allFiles: string[] = [];
    for (const subDir of this._config.includePaths) {
      const dir = join(this.projectRoot, subDir).replace(/\\/g, '/');
      const subFiles = collectFiles(dir, extensions, this._config.excludePatterns, 10);
      allFiles.push(...subFiles);
    }

    log('INFO', `Found ${allFiles.length} files to parse`);

    const parseResults: ParseResult[] = [];
    for (const file of allFiles) {
      const maxBytes = (this._config.maxFileSize ?? 100000) * 1024;
      try {
        const st = statSync(file);
        if (st.size > maxBytes) {
          log('WARN', `Skipping large file: ${file}`, { size: st.size });
          continue;
        }
      } catch {
        continue;
      }

      const result = parseFile(file);
      if (result) parseResults.push(result);
    }

    log('INFO', `Parsed ${parseResults.length} files`);

    const graphIndex = buildGraph(parseResults, this.projectRoot);
    this.stores.indexStore.save(graphIndex);

    const elapsed = Date.now() - start;
    log('INFO', 'Reindex complete', {
      files: graphIndex.fileCount,
      entities: graphIndex.entityCount,
      elapsedMs: elapsed,
    });

    return graphIndex;
  }

  health(): GraphifyHealth {
    const idx = this.index;
    const cfg = this.config;
    const overrides: string[] = [];
    if (cfg.reindexOnStartup !== DEFAULT_GRAPHIFY_CONFIG.reindexOnStartup) overrides.push('reindexOnStartup');
    if (cfg.maxFileSize !== DEFAULT_GRAPHIFY_CONFIG.maxFileSize) overrides.push('maxFileSize');

    return {
      ok: true,
      indexedFiles: idx.fileCount,
      indexedEntities: idx.entityCount,
      lastIndexedAt: idx.lastIndexedAt,
      configOverrides: overrides,
    };
  }

  updateConfig(partial: Partial<GraphifyConfig>): boolean {
    const ok = this.stores.configStore.update(partial);
    if (ok) this._config = { ...this._config, ...partial };
    return ok;
  }

  search(query: Partial<GraphQuery>): GraphNode[] {
    return querySearch(query, this.index);
  }

  dependencies(nodeId: string): GraphNode[] {
    return queryDependencies(nodeId, this.index);
  }

  dependents(nodeId: string): GraphNode[] {
    return queryDependents(nodeId, this.index);
  }

  subgraph(nodeId: string, depth: number = 2) {
    return querySubgraph(nodeId, this.index, depth);
  }
}

let engineInstance: GraphifyEngine | null = null;

export function getEngine(projectRoot?: string): GraphifyEngine {
  if (!engineInstance) {
    engineInstance = new GraphifyEngine(projectRoot);
  }
  return engineInstance;
}

export function resetEngine(): void {
  engineInstance = null;
}

export type { GraphifyEngine };
