import { existsSync, readFileSync, writeFileSync, copyFileSync, renameSync, mkdirSync, appendFileSync, createReadStream } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import {
  HallucinationConfig, HallucinationConfigSchema, HallucinationResult, HallucinationStats,
  HallucinationStatsSchema, FeedbackEntry, FeedbackEntrySchema,
  DEFAULT_CONFIG, HALLUCINATION_CONFIG_FILE, HALLUCINATION_EVENTS_FILE,
  HALLUCINATION_FEEDBACK_FILE, MAX_EVENTS, MAX_FEEDBACK_ENTRIES,
  generateResultId, generateFeedbackId,
} from './types';

const DATA_DIR = join(homedir(), '.business-os', 'config');
const CONFIG_PATH = join(DATA_DIR, HALLUCINATION_CONFIG_FILE);
const EVENTS_PATH = join(DATA_DIR, HALLUCINATION_EVENTS_FILE);
const FEEDBACK_PATH = join(DATA_DIR, HALLUCINATION_FEEDBACK_FILE);
const CONFIG_TMP = CONFIG_PATH + '.tmp';
const CONFIG_BAK = CONFIG_PATH + '.bak';
const FEEDBACK_TMP = FEEDBACK_PATH + '.tmp';
const FEEDBACK_BAK = FEEDBACK_PATH + '.bak';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  console.error(`[${ts}] [HALLUCINATION] [${level}] ${msg}${extraStr}`);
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
}

function loadJSON<T>(filePath: string, backupPath: string, fallback: T): T {
  if (!existsSync(filePath)) return fallback;
  try {
    const raw = readFileSync(filePath, 'utf-8').trim();
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    if (existsSync(backupPath)) {
      try { return JSON.parse(readFileSync(backupPath, 'utf-8').trim()) as T; }
      catch { log('ERROR', `Backup corrupt: ${filePath}`); }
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

let configCache: HallucinationConfig | null = null;
let eventsCache: string[] | null = null;
let feedbackCache: FeedbackEntry[] | null = null;
let statsCache: HallucinationStats | null = null;

export function getConfig(): HallucinationConfig {
  if (configCache) return configCache;
  const loaded = loadJSON<HallucinationConfig>(CONFIG_PATH, CONFIG_BAK, DEFAULT_CONFIG);
  const parsed = HallucinationConfigSchema.safeParse(loaded);
  if (parsed.success) { configCache = parsed.data; return parsed.data; }
  log('WARN', 'Config validation failed, using defaults', { errors: parsed.error?.issues });
  configCache = DEFAULT_CONFIG;
  return DEFAULT_CONFIG;
}

export async function updateConfig(updates: Partial<HallucinationConfig>): Promise<HallucinationConfig> {
  await mutex.acquire();
  try {
    const current = getConfig();
    const updated = { ...current, ...updates, updatedAt: new Date().toISOString() };
    const parsed = HallucinationConfigSchema.safeParse(updated);
    if (!parsed.success) throw new Error(`Invalid config: ${parsed.error.message}`);
    if (atomicWrite(CONFIG_PATH, CONFIG_TMP, CONFIG_BAK, parsed.data)) {
      configCache = parsed.data;
      return parsed.data;
    }
    throw new Error('Failed to write config');
  } finally { mutex.release(); }
}

function loadEvents(): string[] {
  if (eventsCache) return eventsCache;
  if (!existsSync(EVENTS_PATH)) { eventsCache = []; return []; }
  try {
    const raw = readFileSync(EVENTS_PATH, 'utf-8').trim();
    eventsCache = raw ? raw.split('\n').filter(Boolean) : [];
    return eventsCache;
  } catch {
    eventsCache = [];
    return [];
  }
}

function persistEvents(): boolean {
  try {
    ensureDir();
    const data = (eventsCache || []).join('\n') + '\n';
    writeFileSync(EVENTS_PATH, data, 'utf-8');
    return true;
  } catch (err) {
    log('ERROR', 'Failed to persist events', { error: err instanceof Error ? err.message : 'Unknown' });
    return false;
  }
}

export function addResult(result: Omit<HallucinationResult, 'id'>): HallucinationResult {
  const full: HallucinationResult = { ...result, id: generateResultId() };
  const events = loadEvents();
  events.push(JSON.stringify(full));
  while (events.length > MAX_EVENTS) events.shift();
  eventsCache = events;
  persistEvents();
  statsCache = null;
  return full;
}

export function getResults(limit = 100, offset = 0): { results: HallucinationResult[]; total: number } {
  const events = loadEvents();
  const total = events.length;
  const slice = events.slice(Math.max(0, total - offset - limit), total - offset);
  const results = slice.map(e => JSON.parse(e) as HallucinationResult).reverse();
  return { results, total };
}

export function getResultsByAgent(agentId: string, limit = 50): HallucinationResult[] {
  const events = loadEvents();
  const matching: HallucinationResult[] = [];
  for (let i = events.length - 1; i >= 0 && matching.length < limit; i--) {
    const r = JSON.parse(events[i]) as HallucinationResult;
    if (r.agentId === agentId) matching.push(r);
  }
  return matching;
}

function loadFeedback(): FeedbackEntry[] {
  if (feedbackCache) return feedbackCache;
  feedbackCache = loadJSON<FeedbackEntry[]>(FEEDBACK_PATH, FEEDBACK_BAK, []);
  return feedbackCache;
}

export function addFeedback(entry: Omit<FeedbackEntry, 'id'>): FeedbackEntry {
  const full: FeedbackEntry = { ...entry, id: generateFeedbackId() };
  const all = loadFeedback();
  all.push(full);
  while (all.length > MAX_FEEDBACK_ENTRIES) all.shift();
  feedbackCache = all;
  atomicWrite(FEEDBACK_PATH, FEEDBACK_TMP, FEEDBACK_BAK, all);
  statsCache = null;
  return full;
}

export function getFeedback(windowDays?: number): FeedbackEntry[] {
  const all = loadFeedback();
  if (!windowDays) return all;
  const cutoff = new Date(Date.now() - windowDays * 86400000).toISOString();
  return all.filter(e => e.timestamp >= cutoff);
}

export function computeStats(): HallucinationStats {
  if (statsCache) return statsCache;
  const events = loadEvents();
  if (events.length === 0) {
    statsCache = HallucinationStatsSchema.parse({});
    return statsCache;
  }
  const results = events.map(e => JSON.parse(e) as HallucinationResult);
  const total = results.length;
  const totalPassed = results.filter(r => r.action === 'pass').length;
  const totalPassedWithWarning = results.filter(r => r.action === 'pass_with_warning').length;
  const totalFlagged = results.filter(r => r.action === 'flag').length;
  const totalBlocked = results.filter(r => r.action === 'block').length;
  const avgConfidence = +(results.reduce((s, r) => s + r.confidence, 0) / total).toFixed(3);
  const avgDuration = Math.round(results.reduce((s, r) => s + r.durationMs, 0) / total);

  const byAgent: Record<string, { checks: number; blocked: number; avgConfidence: number }> = {};
  const byRiskLevel: Record<string, number> = {};
  for (const r of results) {
    if (!byAgent[r.agentId]) byAgent[r.agentId] = { checks: 0, blocked: 0, avgConfidence: 0 };
    byAgent[r.agentId].checks++;
    if (r.action === 'block') byAgent[r.agentId].blocked++;
    byRiskLevel[r.riskLevel] = (byRiskLevel[r.riskLevel] || 0) + 1;
  }
  for (const [id, data] of Object.entries(byAgent)) {
    const agentResults = results.filter(r => r.agentId === id);
    data.avgConfidence = +(agentResults.reduce((s, r) => s + r.confidence, 0) / agentResults.length).toFixed(3);
  }

  const stats: HallucinationStats = {
    totalChecks: total,
    totalPassed,
    totalPassedWithWarning,
    totalFlagged,
    totalBlocked,
    avgConfidence,
    avgDurationMs: avgDuration,
    byAgent,
    byRiskLevel,
    lastChecked: results[results.length - 1]?.timestamp || '',
  };
  statsCache = stats;
  return stats;
}

export async function resetData(): Promise<boolean> {
  await mutex.acquire();
  try {
    eventsCache = null;
    feedbackCache = null;
    statsCache = null;
    configCache = null;
    if (existsSync(EVENTS_PATH)) renameSync(EVENTS_PATH, EVENTS_PATH + '.reset.' + Date.now());
    if (existsSync(FEEDBACK_PATH)) renameSync(FEEDBACK_PATH, FEEDBACK_PATH + '.reset.' + Date.now());
    if (existsSync(CONFIG_PATH)) renameSync(CONFIG_PATH, CONFIG_PATH + '.reset.' + Date.now());
    return true;
  } finally { mutex.release(); }
}

export function health() {
  const config = getConfig();
  const stats = computeStats();
  return {
    ok: true,
    enabled: config.enabled,
    totalChecks: stats.totalChecks,
    avgConfidence: stats.avgConfidence,
    blockedCount: stats.totalBlocked,
    passedCount: stats.totalPassed,
    flaggedCount: stats.totalFlagged,
    lastChecked: stats.lastChecked,
    feedbackEntries: loadFeedback().length,
  };
}
