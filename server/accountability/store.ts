import { existsSync, readFileSync, writeFileSync, copyFileSync, renameSync, mkdirSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import {
  AccountabilityProfile, AccountabilityProfileSchema, AccountabilityConfig, AccountabilityConfigSchema,
  MetricEvent, MetricEventSchema,
  ACCOUNTABILITY_FILE, ACCOUNTABILITY_EVENTS_FILE, MAX_ACCOUNTABILITY_EVENTS,
  DEFAULT_WEIGHTS,
  type ScoreSnapshot, type MetricScores, type MetricMetadata,
  generateMetricId,
} from './types';

const DATA_DIR = join(homedir(), '.business-os', 'config');
const STATE_PATH = join(DATA_DIR, ACCOUNTABILITY_FILE);
const EVENTS_PATH = join(DATA_DIR, ACCOUNTABILITY_EVENTS_FILE);
const STATE_TMP = STATE_PATH + '.tmp';
const EVENTS_TMP = EVENTS_PATH + '.tmp';
const STATE_BAK = STATE_PATH + '.bak';
const EVENTS_BAK = EVENTS_PATH + '.bak';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  console.error(`[${ts}] [ACCOUNTABILITY] [${level}] ${msg}${extraStr}`);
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

function loadFromDisk<T>(filePath: string, backupPath: string, label: string): T[] {
  if (!existsSync(filePath)) return [];
  try {
    const raw = readFileSync(filePath, 'utf-8').trim();
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) { log('ERROR', `${label} file not array, resetting`); return []; }
    return parsed as T[];
  } catch (err) {
    log('ERROR', `Failed to parse ${label}`, { error: err instanceof Error ? err.message : 'Unknown' });
    if (existsSync(backupPath)) {
      try {
        const raw = readFileSync(backupPath, 'utf-8').trim();
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) { log('WARN', `Recovered ${label} from backup`); return parsed as T[]; }
      } catch { log('ERROR', `Backup corrupt for ${label}`); }
    }
    return [];
  }
}

function loadObjectFromDisk<T>(filePath: string, backupPath: string, label: string, fallback: T): T {
  if (!existsSync(filePath)) return fallback;
  try {
    const raw = readFileSync(filePath, 'utf-8').trim();
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    if (existsSync(backupPath)) {
      try { return JSON.parse(readFileSync(backupPath, 'utf-8').trim()) as T; }
      catch { log('ERROR', `Backup corrupt for ${label}`); }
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

let stateCache: AccountabilityProfile[] | null = null;
let eventsCache: MetricEvent[] | null = null;
let configCache: AccountabilityConfig | null = null;

const DEFAULT_CONFIG: AccountabilityConfig = {
  calculationIntervalMs: 300000,
  scoreBaseline: 6,
  confidenceThreshold: 50,
  eliteThreshold: 9.0,
  normalThreshold: 7.0,
  warningThreshold: 6.0,
  lockThreshold: 4.0,
  weights: { ...DEFAULT_WEIGHTS },
  staleDaysThreshold: 7,
  staleDecayPerDay: 0.1,
  oscillationThreshold: 2.5,
  oscillationPenalty: 0.5,
  lowCountPenalty: true,
};

function getAllRaw(): AccountabilityProfile[] {
  if (stateCache) return stateCache;
  stateCache = loadFromDisk<AccountabilityProfile>(STATE_PATH, STATE_BAK, 'accountability profiles');
  return stateCache;
}

function getAllEventsRaw(): MetricEvent[] {
  if (eventsCache) return eventsCache;
  eventsCache = loadFromDisk<MetricEvent>(EVENTS_PATH, EVENTS_BAK, 'accountability events');
  return eventsCache;
}

export function getConfig(): AccountabilityConfig {
  if (configCache) return configCache;
  const loaded = loadObjectFromDisk<AccountabilityConfig>(
    join(DATA_DIR, 'accountability-config.json'),
    join(DATA_DIR, 'accountability-config.json.bak'),
    'accountability config',
    DEFAULT_CONFIG,
  );
  const parsed = AccountabilityConfigSchema.safeParse(loaded);
  if (parsed.success) { configCache = parsed.data; return parsed.data; }
  configCache = DEFAULT_CONFIG;
  return DEFAULT_CONFIG;
}

export async function updateConfig(updates: Partial<AccountabilityConfig>): Promise<AccountabilityConfig> {
  await mutex.acquire();
  try {
    const current = getConfig();
    const updated = { ...current, ...updates };
    const parsed = AccountabilityConfigSchema.safeParse(updated);
    if (!parsed.success) throw new Error(`Invalid config: ${parsed.error.message}`);
    const path = join(DATA_DIR, 'accountability-config.json');
    const tmp = path + '.tmp';
    const bak = path + '.bak';
    if (atomicWrite(path, tmp, bak, parsed.data)) {
      configCache = parsed.data;
      return parsed.data;
    }
    throw new Error('Failed to write config');
  } finally { mutex.release(); }
}

export function getProfile(agentId: string): AccountabilityProfile | undefined {
  return getAllRaw().find(p => p.agentId === agentId);
}

export function getAllProfiles(): AccountabilityProfile[] {
  return getAllRaw();
}

export function getOrCreateProfile(agentId: string, agentName?: string): AccountabilityProfile {
  const existing = getProfile(agentId);
  if (existing) return existing;
  const now = new Date().toISOString();
  const profile: AccountabilityProfile = AccountabilityProfileSchema.parse({
    agentId,
    agentName: agentName || agentId,
    currentScore: 6,
    previousScore: 6,
    currentThreshold: 'normal',
    lastCalculationTime: now,
    scoreHistory: [],
    metricBuckets: {
      approvalEvents: [],
      correctionEvents: [],
      escalationEvents: [],
      costEvents: [],
      ratingEvents: [],
      incidentEvents: [],
    },
    createdAt: now,
    updatedAt: now,
  });
  const all = getAllRaw();
  all.push(profile);
  if (atomicWrite(STATE_PATH, STATE_TMP, STATE_BAK, all)) stateCache = all;
  return profile;
}

export async function updateProfile(agentId: string, updates: Partial<AccountabilityProfile>): Promise<AccountabilityProfile | null> {
  await mutex.acquire();
  try {
    const all = getAllRaw();
    const idx = all.findIndex(p => p.agentId === agentId);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...updates, agentId, updatedAt: new Date().toISOString() } as AccountabilityProfile;
    if (atomicWrite(STATE_PATH, STATE_TMP, STATE_BAK, all)) {
      stateCache = all;
      return all[idx];
    }
    return null;
  } finally { mutex.release(); }
}

export function addMetricEvent(event: Omit<MetricEvent, 'id'>): MetricEvent {
  const full: MetricEvent = { ...event, id: generateMetricId() };
  const events = getAllEventsRaw();
  events.push(full);
  while (events.length > MAX_ACCOUNTABILITY_EVENTS) events.shift();
  if (atomicWrite(EVENTS_PATH, EVENTS_TMP, EVENTS_BAK, events)) eventsCache = events;
  return full;
}

export function getMetricEvents(agentId: string, windowDays: number): MetricEvent[] {
  const cutoff = new Date(Date.now() - windowDays * 86400000).toISOString();
  return getAllEventsRaw().filter(e => e.agentId === agentId && e.timestamp >= cutoff);
}

export function getRecentMetricEvents(windowDays: number): MetricEvent[] {
  const cutoff = new Date(Date.now() - windowDays * 86400000).toISOString();
  return getAllEventsRaw().filter(e => e.timestamp >= cutoff);
}

export function getAllAgentsFromSeed(): { id: string; name: string }[] {
  return getAllRaw().map(p => ({ id: p.agentId, name: p.agentName }));
}

export async function seedProfiles(seedData: AccountabilityProfile[]): Promise<number> {
  await mutex.acquire();
  try {
    const existing = getAllRaw();
    if (existing.length === 0) {
      if (atomicWrite(STATE_PATH, STATE_TMP, STATE_BAK, seedData)) {
        stateCache = seedData;
        log('INFO', `Seeded ${seedData.length} accountability profiles`);
        return seedData.length;
      }
      return 0;
    }
    const existingIds = new Set(existing.map(p => p.agentId));
    let added = 0;
    const toAdd: AccountabilityProfile[] = [];
    for (const seed of seedData) {
      if (!existingIds.has(seed.agentId)) {
        toAdd.push(seed);
        added++;
      }
    }
    if (added === 0) { log('INFO', `All ${existing.length} profiles up to date`); return 0; }
    const merged = [...existing, ...toAdd];
    if (atomicWrite(STATE_PATH, STATE_TMP, STATE_BAK, merged)) {
      stateCache = merged;
      log('INFO', `Added ${added} missing profiles (now ${merged.length} total)`);
      return added;
    }
    return 0;
  } finally { mutex.release(); }
}

export async function resetData(): Promise<boolean> {
  await mutex.acquire();
  try {
    stateCache = null;
    eventsCache = null;
    configCache = null;
    if (existsSync(STATE_PATH)) renameSync(STATE_PATH, STATE_PATH + '.reset.' + Date.now());
    if (existsSync(EVENTS_PATH)) renameSync(EVENTS_PATH, EVENTS_PATH + '.reset.' + Date.now());
    return true;
  } finally { mutex.release(); }
}

export function health() {
  const profiles = getAllRaw();
  const recentEvents = getRecentMetricEvents(1);
  return {
    ok: true,
    profileCount: profiles.length,
    agentsWithScores: profiles.filter(p => p.scoreHistory.length > 0).length,
    recentEventCount: recentEvents.length,
    lastEventTime: recentEvents.length > 0 ? recentEvents[recentEvents.length - 1].timestamp : null,
  };
}
