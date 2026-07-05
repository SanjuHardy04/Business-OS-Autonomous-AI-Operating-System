import { existsSync, readFileSync, writeFileSync, copyFileSync, renameSync, mkdirSync, readdirSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import {
  KnowledgeState, KnowledgeStateSchema, KnowledgeConfig, KnowledgeConfigSchema,
  KnowledgeEntry, KNOWLEDGE_FILE, VECTORS_FILE, KNOWLEDGE_CONFIG_FILE,
  DEFAULT_KNOWLEDGE_CONFIG,
  type VectorRecord,
} from './types';

const DATA_DIR = join(homedir(), '.business-os', 'knowledge');
const STATE_PATH = join(DATA_DIR, KNOWLEDGE_FILE);
const VECTORS_PATH = join(DATA_DIR, VECTORS_FILE);
const CONFIG_PATH = join(DATA_DIR, KNOWLEDGE_CONFIG_FILE);
const DOCS_DIR = join(DATA_DIR, 'docs');
const STATE_TMP = STATE_PATH + '.tmp';
const VECTORS_TMP = VECTORS_PATH + '.tmp';
const STATE_BAK = STATE_PATH + '.bak';
const VECTORS_BAK = VECTORS_PATH + '.bak';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  console.error(`[${ts}] [KNOWLEDGE] [${level}] ${msg}${extraStr}`);
}

class Mutex {
  private queue: (() => void)[] = [];
  private locked = false;
  async acquire(): Promise<void> {
    if (!this.locked) { this.locked = true; return; }
    return new Promise<void>(resolve => { this.queue.push(() => { this.locked = true; resolve(); }); });
  }
  release(): void {
    if (this.queue.length > 0) this.queue.shift()!();
    else this.locked = false;
  }
}

const mutex = new Mutex();

function ensureDir(): void {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
  if (!existsSync(DOCS_DIR)) mkdirSync(DOCS_DIR, { recursive: true });
  for (const sub of ['sop', 'policy', 'lesson', 'customer', 'campaign', 'incident', 'evaluation', 'prompt', 'product', 'competitive']) {
    const p = join(DOCS_DIR, sub);
    if (!existsSync(p)) mkdirSync(p, { recursive: true });
  }
}

function loadObject<T>(filePath: string, fallback: T): T {
  if (!existsSync(filePath)) return fallback;
  try {
    const raw = readFileSync(filePath, 'utf-8').trim();
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    const bakPath = filePath + '.bak';
    if (existsSync(bakPath)) {
      try { return JSON.parse(readFileSync(bakPath, 'utf-8').trim()) as T; }
      catch { log('ERROR', `Backup corrupt for ${filePath}`); }
    }
    return fallback;
  }
}

function atomicWrite(filePath: string, tmpPath: string, backupPath: string, data: unknown): boolean {
  try {
    ensureDir();
    const str = JSON.stringify(data, null, 2);
    if (existsSync(filePath)) copyFileSync(filePath, backupPath);
    writeFileSync(tmpPath, str, 'utf-8');
    renameSync(tmpPath, filePath);
    return true;
  } catch (err) {
    log('ERROR', `Write failed ${filePath}`, { error: err instanceof Error ? err.message : 'Unknown' });
    return false;
  }
}

let stateCache: KnowledgeState | null = null;
let configCache: KnowledgeConfig | null = null;

export function getStateRaw(): KnowledgeState {
  if (stateCache) return stateCache;
  const loaded = loadObject<KnowledgeState>(STATE_PATH, { entries: [], vectors: [], lastSyncAt: null, totalQueries: 0, totalGaps: 0 });
  const parsed = KnowledgeStateSchema.safeParse(loaded);
  if (parsed.success) { stateCache = parsed.data; return parsed.data; }
  const fallback: KnowledgeState = { entries: [], vectors: [], lastSyncAt: null, totalQueries: 0, totalGaps: 0 };
  stateCache = fallback;
  return fallback;
}

export function getConfig(): KnowledgeConfig {
  if (configCache) return configCache;
  const loaded = loadObject<KnowledgeConfig>(CONFIG_PATH, DEFAULT_KNOWLEDGE_CONFIG);
  const parsed = KnowledgeConfigSchema.safeParse(loaded);
  if (parsed.success) { configCache = parsed.data; return parsed.data; }
  configCache = DEFAULT_KNOWLEDGE_CONFIG;
  return DEFAULT_KNOWLEDGE_CONFIG;
}

export async function updateConfig(updates: Partial<KnowledgeConfig>): Promise<KnowledgeConfig> {
  await mutex.acquire();
  try {
    const current = getConfig();
    const updated = { ...current, ...updates };
    const parsed = KnowledgeConfigSchema.safeParse(updated);
    if (!parsed.success) throw new Error(`Invalid config: ${parsed.error.message}`);
    if (atomicWrite(CONFIG_PATH, CONFIG_PATH + '.tmp', CONFIG_PATH + '.bak', parsed.data)) {
      configCache = parsed.data;
      return parsed.data;
    }
    throw new Error('Failed to write config');
  } finally { mutex.release(); }
}

export function getEntry(knowledgeId: string): KnowledgeEntry | undefined {
  return getStateRaw().entries.find(e => e.id === knowledgeId);
}

export function getAllEntries(category?: string): KnowledgeEntry[] {
  const entries = getStateRaw().entries.filter(e => !e.archived);
  if (category) return entries.filter(e => e.category === category);
  return entries;
}

export function getAllVectors(): VectorRecord[] {
  const state = getStateRaw();
  if (state.vectors.length > 0) return state.vectors;
  const loaded = loadObject<VectorRecord[]>(VECTORS_PATH, []);
  return loaded;
}

export async function addEntry(entry: KnowledgeEntry, vector: VectorRecord): Promise<boolean> {
  await mutex.acquire();
  try {
    const state = getStateRaw();
    state.entries.push(entry);
    state.vectors.push(vector);
    const ok = atomicWrite(STATE_PATH, STATE_TMP, STATE_BAK, state);
    if (ok) {
      stateCache = state;
      writeDocFile(entry);
    }
    return ok;
  } finally { mutex.release(); }
}

export async function updateEntry(id: string, updates: Partial<KnowledgeEntry>): Promise<KnowledgeEntry | null> {
  await mutex.acquire();
  try {
    const state = getStateRaw();
    const idx = state.entries.findIndex(e => e.id === id);
    if (idx === -1) return null;
    state.entries[idx] = { ...state.entries[idx], ...updates, id, updatedAt: new Date().toISOString() } as KnowledgeEntry;
    if (atomicWrite(STATE_PATH, STATE_TMP, STATE_BAK, state)) {
      stateCache = state;
      writeDocFile(state.entries[idx]);
      return state.entries[idx];
    }
    return null;
  } finally { mutex.release(); }
}

export async function deleteEntry(id: string): Promise<boolean> {
  await mutex.acquire();
  try {
    const state = getStateRaw();
    const idx = state.entries.findIndex(e => e.id === id);
    if (idx === -1) return false;
    state.entries.splice(idx, 1);
    state.vectors = state.vectors.filter(v => v.knowledgeId !== id);
    if (atomicWrite(STATE_PATH, STATE_TMP, STATE_BAK, state)) {
      stateCache = state;
      const docPath = getDocFilePath(state.entries.find(e => e.id === id));
      if (docPath && existsSync(docPath)) renameSync(docPath, docPath + '.deleted.' + Date.now());
      return true;
    }
    return false;
  } finally { mutex.release(); }
}

export async function incrementQueryCount(): Promise<void> {
  await mutex.acquire();
  try {
    const state = getStateRaw();
    state.totalQueries++;
    stateCache = state;
    atomicWrite(STATE_PATH, STATE_TMP, STATE_BAK, state);
  } finally { mutex.release(); }
}

export async function recordGap(): Promise<void> {
  await mutex.acquire();
  try {
    const state = getStateRaw();
    state.totalGaps++;
    stateCache = state;
    atomicWrite(STATE_PATH, STATE_TMP, STATE_BAK, state);
  } finally { mutex.release(); }
}

function getDocFilePath(entry: KnowledgeEntry | undefined): string | null {
  if (!entry) return null;
  return join(DOCS_DIR, entry.category, `${entry.id}.md`);
}

function writeDocFile(entry: KnowledgeEntry): void {
  try {
    ensureDir();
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
    log('ERROR', `Failed to write doc file for ${entry.id}`, { error: err instanceof Error ? err.message : 'Unknown' });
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
  await mutex.acquire();
  try {
    stateCache = null;
    configCache = null;
    const suffix = '.reset.' + Date.now();
    if (existsSync(STATE_PATH)) renameSync(STATE_PATH, STATE_PATH + suffix);
    if (existsSync(VECTORS_PATH)) renameSync(VECTORS_PATH, VECTORS_PATH + suffix);
    if (existsSync(CONFIG_PATH)) renameSync(CONFIG_PATH, CONFIG_PATH + suffix);
    return true;
  } finally { mutex.release(); }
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
