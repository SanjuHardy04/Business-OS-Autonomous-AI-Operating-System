import { existsSync, writeFileSync, renameSync, readdirSync, mkdirSync } from 'fs';
import { join } from 'path';
import { logger } from '../observability/logger';
import { BaseFileStore } from '../lib/BaseFileStore';
import { getSubDir } from '../config';
import {
  KnowledgeState, KnowledgeStateSchema, KnowledgeConfig, KnowledgeConfigSchema,
  KnowledgeEntry, KNOWLEDGE_FILE, KNOWLEDGE_CONFIG_FILE,
  DEFAULT_KNOWLEDGE_CONFIG,
  type VectorRecord,
} from './types';

const DATA_DIR = getSubDir('knowledge');
const DOCS_DIR = join(DATA_DIR, 'docs');

function storeLog(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('KNOWLEDGE', `[${ts}] [${level}] ${msg}${extraStr}`);
}

class StateFileStore extends BaseFileStore<KnowledgeState> {
  constructor() { super({ domain: 'KNOWLEDGE', fileName: KNOWLEDGE_FILE, dataDir: DATA_DIR }); }
  protected createDefault(): KnowledgeState | null { return null; }
  get(): KnowledgeState | null { return this.getRaw(); }
}

class ConfigFileStore extends BaseFileStore<KnowledgeConfig> {
  constructor() { super({ domain: 'KNOWLEDGE', fileName: KNOWLEDGE_CONFIG_FILE, dataDir: DATA_DIR }); }
  protected createDefault(): KnowledgeConfig | null { return null; }
  get(): KnowledgeConfig | null { return this.getRaw(); }
}

const stateStore = new StateFileStore();
const configStore = new ConfigFileStore();

function ensureDocDirs(): void {
  const subs = ['sop', 'policy', 'lesson', 'customer', 'campaign', 'incident', 'evaluation', 'prompt', 'product', 'competitive'];
  for (const sub of subs) {
    const p = join(DOCS_DIR, sub);
    if (!existsSync(p)) {
      try { mkdirSync(p, { recursive: true }); } catch { logger.warn('KNOWLEDGE', 'Failed to create doc dir'); }
    }
  }
}

let stateCache: KnowledgeState | null = null;
let configCache: KnowledgeConfig | null = null;

const FALLBACK_STATE: KnowledgeState = { entries: [], vectors: [], lastSyncAt: null, totalQueries: 0, totalGaps: 0 };

function loadStateFromDisk(): KnowledgeState {
  const loaded = stateStore.get();
  if (loaded) {
    const parsed = KnowledgeStateSchema.safeParse(loaded);
    if (parsed.success) return parsed.data;
  }
  return { ...FALLBACK_STATE };
}

export function getStateRaw(): KnowledgeState {
  if (stateCache) return structuredClone(stateCache);
  stateCache = loadStateFromDisk();
  return structuredClone(stateCache);
}

function getStateInternal(): KnowledgeState {
  if (!stateCache) stateCache = loadStateFromDisk();
  return stateCache;
}

export function getConfig(): KnowledgeConfig {
  if (configCache) return configCache;
  const loaded = configStore.get();
  const parsed = loaded ? KnowledgeConfigSchema.safeParse(loaded) : null;
  if (parsed?.success) { configCache = parsed.data; return parsed.data; }
  configCache = DEFAULT_KNOWLEDGE_CONFIG;
  return DEFAULT_KNOWLEDGE_CONFIG;
}

export async function updateConfig(updates: Partial<KnowledgeConfig>): Promise<KnowledgeConfig> {
  const current = getConfig();
  const updated = { ...current, ...updates };
  const parsed = KnowledgeConfigSchema.safeParse(updated);
  if (!parsed.success) throw new Error(`Invalid config: ${parsed.error.message}`);
  if (configStore.doAtomicWrite(parsed.data)) {
    configCache = parsed.data;
    return parsed.data;
  }
  throw new Error('Failed to write config');
}

export function getEntry(knowledgeId: string): KnowledgeEntry | undefined {
  const found = getStateRaw().entries.find(e => e.id === knowledgeId);
  return found ? { ...found } : undefined;
}

export function getAllEntries(category?: string): KnowledgeEntry[] {
  const entries = getStateRaw().entries.filter(e => !e.archived);
  if (category) return entries.filter(e => e.category === category);
  return entries;
}

export function getAllVectors(): VectorRecord[] {
  const state = getStateRaw();
  return [...state.vectors];
}

export async function addEntry(entry: KnowledgeEntry, vector: VectorRecord): Promise<boolean> {
  const state = getStateInternal();
  state.entries.push(entry);
  state.vectors.push(vector);
  if (stateStore.doAtomicWrite(state)) {
    writeDocFile(entry);
    return true;
  }
  return false;
}

export async function updateEntry(id: string, updates: Partial<KnowledgeEntry>): Promise<KnowledgeEntry | null> {
  const state = getStateInternal();
  const idx = state.entries.findIndex(e => e.id === id);
  if (idx === -1) return null;
  state.entries[idx] = { ...state.entries[idx], ...updates, id, updatedAt: new Date().toISOString() } as KnowledgeEntry;
  if (stateStore.doAtomicWrite(state)) {
    writeDocFile(state.entries[idx]);
    return state.entries[idx];
  }
  return null;
}

export async function deleteEntry(id: string): Promise<boolean> {
  const state = getStateInternal();
  const idx = state.entries.findIndex(e => e.id === id);
  if (idx === -1) return false;
  const entry = state.entries[idx];
  state.entries.splice(idx, 1);
  state.vectors = state.vectors.filter(v => v.knowledgeId !== id);
  if (stateStore.doAtomicWrite(state)) {
    const docPath = getDocFilePath(entry);
    if (docPath && existsSync(docPath)) renameSync(docPath, docPath + '.deleted.' + Date.now());
    return true;
  }
  return false;
}

export async function incrementQueryCount(): Promise<void> {
  const state = getStateInternal();
  state.totalQueries++;
  stateStore.doAtomicWrite(state);
}

export async function recordGap(): Promise<void> {
  const state = getStateInternal();
  state.totalGaps++;
  stateStore.doAtomicWrite(state);
}

function getDocFilePath(entry: KnowledgeEntry | undefined): string | null {
  if (!entry) return null;
  return join(DOCS_DIR, entry.category, `${entry.id}.md`);
}

function writeDocFile(entry: KnowledgeEntry): void {
  try {
    ensureDocDirs();
    const fp = join(DOCS_DIR, entry.category, `${entry.id}.md`);
    const content = [
      `# ${entry.title}`,
      ``,
      `- **ID:** ${entry.id}`,
      `- **Category:** ${entry.category}`,
      `- **Source Agent:** ${entry.sourceAgent}`,
      `- **Created:** ${entry.createdAt}`,
      `- **Updated:** ${entry.updatedAt}`,
      `- **Confidence:** ${entry.confidence}`,
      `- **Access Level:** ${entry.accessLevel}`,
      `- **Tags:** ${entry.tags.join(', ')}`,
      ``,
      `---`,
      ``,
      entry.content,
    ].join('\n');
    writeFileSync(fp, content, 'utf-8');
  } catch (err) {
    storeLog('ERROR', `Failed to write doc file for ${entry.id}`, { error: err instanceof Error ? err.message : 'Unknown' });
  }
}

export function getStats(): {
  totalEntries: number;
  totalVectors: number;
  byCategory: Record<string, number>;
  averageConfidence: number;
  totalQueries: number;
  totalGaps: number;
  lastSyncAt: string | null;
  oldestEntry: string | null;
  newestEntry: string | null;
  archivedCount: number;
} {
  const state = getStateRaw();
  const active = state.entries.filter(e => !e.archived);
  const byCategory: Record<string, number> = {};
  for (const e of active) {
    byCategory[e.category] = (byCategory[e.category] || 0) + 1;
  }
  const avgConf = active.length > 0
    ? +(active.reduce((s, e) => s + e.confidence, 0) / active.length).toFixed(3)
    : 0;
  const sorted = [...state.entries].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  return {
    totalEntries: active.length,
    totalVectors: state.vectors.length,
    byCategory,
    averageConfidence: avgConf,
    totalQueries: state.totalQueries,
    totalGaps: state.totalGaps,
    lastSyncAt: state.lastSyncAt,
    oldestEntry: sorted.length > 0 ? sorted[0].createdAt : null,
    newestEntry: sorted.length > 0 ? sorted[sorted.length - 1].createdAt : null,
    archivedCount: state.entries.filter(e => e.archived).length,
  };
}

export async function resetData(): Promise<boolean> {
  stateCache = null;
  configCache = null;
  stateStore.reset();
  configStore.reset();
  return true;
}

export function health() {
  const state = getStateRaw();
  return {
    ok: true,
    entryCount: state.entries.length,
    vectorCount: state.vectors.length,
    totalQueries: state.totalQueries,
    totalGaps: state.totalGaps,
    lastSyncAt: state.lastSyncAt,
  };
}
