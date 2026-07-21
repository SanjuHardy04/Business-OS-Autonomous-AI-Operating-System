import { logger } from '../observability/logger';
import { existsSync, writeFileSync, renameSync, readFileSync, mkdirSync } from 'fs';
import { join } from 'path';
import { DAY_MS } from '../constants';
import { BaseFileStore } from '../lib/BaseFileStore';
import { getSubDir } from '../config';
import { withFileLock } from '../lib/FileLock';
import {
  HallucinationConfig, HallucinationConfigSchema, HallucinationResult, HallucinationStats,
  HallucinationStatsSchema, FeedbackEntry, FeedbackEntrySchema,
  DEFAULT_CONFIG, HALLUCINATION_CONFIG_FILE, HALLUCINATION_EVENTS_FILE,
  HALLUCINATION_FEEDBACK_FILE, MAX_EVENTS, MAX_FEEDBACK_ENTRIES,
  generateResultId, generateFeedbackId,
} from './types';

function getDataDir() { return getSubDir('config'); }
function getEventsPath() { return join(getDataDir(), HALLUCINATION_EVENTS_FILE); }

function storeLog(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('hallucination', `[${ts}] [${level}] ${msg}${extraStr}`);
}

class ConfigFileStore extends BaseFileStore<HallucinationConfig> {
  constructor() { super({ domain: 'HALLUCINATION', fileName: HALLUCINATION_CONFIG_FILE }); }
  protected createDefault(): HallucinationConfig | null { return null; }
  get(): HallucinationConfig | null { return this.getRaw(); }
}

class FeedbackFileStore extends BaseFileStore<FeedbackEntry[]> {
  constructor() { super({ domain: 'HALLUCINATION', fileName: HALLUCINATION_FEEDBACK_FILE }); }
  protected createDefault(): FeedbackEntry[] { return []; }
  getAll(): FeedbackEntry[] { return this.getRaw() ?? []; }
}

let _configStore: ConfigFileStore | null = null;
let _feedbackStore: FeedbackFileStore | null = null;

function getConfigStore(): ConfigFileStore {
  if (!_configStore) _configStore = new ConfigFileStore();
  return _configStore;
}

function getFeedbackStore(): FeedbackFileStore {
  if (!_feedbackStore) _feedbackStore = new FeedbackFileStore();
  return _feedbackStore;
}

let configCache: HallucinationConfig | null = null;

export function clearCaches(): void {
  configCache = null;
  eventsCache = null;
  feedbackCache = null;
  statsCache = null;
  _configStore = null;
  _feedbackStore = null;
}
let eventsCache: string[] | null = null;
let feedbackCache: FeedbackEntry[] | null = null;
let statsCache: HallucinationStats | null = null;

export function getConfig(): HallucinationConfig {
  if (configCache) return configCache;
  const loaded = getConfigStore().get();
  const parsed = loaded ? HallucinationConfigSchema.safeParse(loaded) : null;
  if (parsed?.success) { configCache = parsed.data; return parsed.data; }
  storeLog('WARN', 'Config validation failed, using defaults');
  configCache = DEFAULT_CONFIG;
  return DEFAULT_CONFIG;
}

export async function updateConfig(updates: Partial<HallucinationConfig>): Promise<HallucinationConfig> {
  const current = getConfig();
  const updated = { ...current, ...updates, updatedAt: new Date().toISOString() };
  const parsed = HallucinationConfigSchema.safeParse(updated);
  if (!parsed.success) throw new Error(`Invalid config: ${parsed.error.message}`);
  if (getConfigStore().doAtomicWrite(parsed.data)) {
    configCache = parsed.data;
    return parsed.data;
  }
  throw new Error('Failed to write config');
}

function loadEvents(): string[] {
  if (eventsCache) return eventsCache;
  if (!existsSync(getEventsPath())) { eventsCache = []; return []; }
  try {
    const raw = readFileSync(getEventsPath(), 'utf-8').trim();
    eventsCache = raw ? raw.split('\n').filter(Boolean) : [];
    return eventsCache;
  } catch {
    eventsCache = [];
    return [];
  }
}

async function persistEvents(): Promise<boolean> {
  try {
    return withFileLock(getEventsPath(), () => {
      if (!existsSync(getDataDir())) { mkdirSync(getDataDir(), { recursive: true }); }
      const data = (eventsCache || []).join('\n') + '\n';
      writeFileSync(getEventsPath(), data, 'utf-8');
    }).then(() => true).catch(err => {
      storeLog('ERROR', 'Failed to persist events', { error: err instanceof Error ? err.message : 'Unknown' });
      return false;
    });
  } catch {
    return false;
  }
}

export async function addResult(result: Omit<HallucinationResult, 'id'>): Promise<HallucinationResult> {
  const full: HallucinationResult = { ...result, id: generateResultId() };
  const events = loadEvents();
  events.push(JSON.stringify(full));
  while (events.length > MAX_EVENTS) events.shift();
  eventsCache = events;
  await persistEvents();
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
  feedbackCache = getFeedbackStore().getAll();
  return feedbackCache;
}

export function addFeedback(entry: Omit<FeedbackEntry, 'id'>): FeedbackEntry {
  const full: FeedbackEntry = { ...entry, id: generateFeedbackId() };
  const all = loadFeedback();
  all.push(full);
  while (all.length > MAX_FEEDBACK_ENTRIES) all.shift();
  feedbackCache = all;
  getFeedbackStore().doAtomicWrite(all);
  statsCache = null;
  return full;
}

export function getFeedback(windowDays?: number): FeedbackEntry[] {
  const all = loadFeedback();
  if (!windowDays) return all;
  const cutoff = new Date(Date.now() - windowDays * DAY_MS).toISOString();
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

  const byAgent: Record<string, { checks: number; blocked: number; confidenceSum: number; avgConfidence: number }> = {};
  const byRiskLevel: Record<string, number> = {};
  let totalPassed = 0, totalPassedWithWarning = 0, totalFlagged = 0, totalBlocked = 0;
  let confidenceSum = 0, durationSum = 0;
  for (const r of results) {
    if (r.action === 'pass') totalPassed++;
    else if (r.action === 'pass_with_warning') totalPassedWithWarning++;
    else if (r.action === 'flag') totalFlagged++;
    else if (r.action === 'block') totalBlocked++;
    confidenceSum += r.confidence;
    durationSum += r.durationMs;
    if (!byAgent[r.agentId]) byAgent[r.agentId] = { checks: 0, blocked: 0, confidenceSum: 0, avgConfidence: 0 };
    byAgent[r.agentId].checks++;
    byAgent[r.agentId].confidenceSum += r.confidence;
    if (r.action === 'block') byAgent[r.agentId].blocked++;
    byRiskLevel[r.riskLevel] = (byRiskLevel[r.riskLevel] || 0) + 1;
  }
  const avgConfidence = +(confidenceSum / total).toFixed(3);
  const avgDuration = Math.round(durationSum / total);
  for (const data of Object.values(byAgent)) {
    data.avgConfidence = +(data.confidenceSum / data.checks).toFixed(3);
    delete (data as any).confidenceSum;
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
  clearCaches();
  if (existsSync(getEventsPath())) renameSync(getEventsPath(), getEventsPath() + '.reset.' + Date.now());
  return true;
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
