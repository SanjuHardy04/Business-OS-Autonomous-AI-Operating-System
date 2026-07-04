import { existsSync, readFileSync, writeFileSync, copyFileSync, renameSync, mkdirSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import {
  TrustProfile, TrustProfileSchema, LevelChangeEvent, LevelChangeEventSchema,
  TrustConfigUpdateSchema, RecordActionSchema,
  TRUST_FILE, TRUST_EVENTS_FILE, MAX_TRUST_EVENTS, TRUST_LEVELS,
  type TrustLevel, type TrustStats,
  generateTrustId,
} from './types';

const DATA_DIR = join(homedir(), '.business-os', 'config');
const TRUST_PATH = join(DATA_DIR, TRUST_FILE);
const EVENTS_PATH = join(DATA_DIR, TRUST_EVENTS_FILE);
const TRUST_TMP = TRUST_PATH + '.tmp';
const EVENTS_TMP = EVENTS_PATH + '.tmp';
const TRUST_BAK = TRUST_PATH + '.bak';
const EVENTS_BAK = EVENTS_PATH + '.bak';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  console.error(`[${ts}] [TRUST] [${level}] ${msg}${extraStr}`);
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

let cache: TrustProfile[] | null = null;
let eventsCache: LevelChangeEvent[] | null = null;

function getAllRaw(): TrustProfile[] {
  if (cache) return cache;
  cache = loadFromDisk<TrustProfile>(TRUST_PATH, TRUST_BAK, 'trust profiles');
  return cache;
}

function getAllEventsRaw(): LevelChangeEvent[] {
  if (eventsCache) return eventsCache;
  eventsCache = loadFromDisk<LevelChangeEvent>(EVENTS_PATH, EVENTS_BAK, 'trust events');
  return eventsCache;
}

export function getProfile(agentId: string): TrustProfile | undefined {
  return getAllRaw().find(p => p.agentId === agentId);
}

export function getAllProfiles(): TrustProfile[] {
  return getAllRaw();
}

export function getOrCreateProfile(agentId: string, agentName?: string): TrustProfile {
  const existing = getProfile(agentId);
  if (existing) return existing;
  const now = new Date().toISOString();
  const profile: TrustProfile = TrustProfileSchema.parse({
    agentId,
    agentName: agentName || agentId,
    currentLevel: 'L1',
    currentLevelSince: now,
    highestLevel: 'L1',
    lowestLevel: 'L1',
    promotionCount: 0,
    demotionCount: 0,
    frozen: false,
    frozenUntil: null,
    maxLevel: null,
    minLevel: null,
    stats: {
      totalDrafts: 0, approvedDrafts: 0, rejectedDrafts: 0, approvalRate: 0,
      autoActions: 0, autoSuccesses: 0, autoFailures: 0,
      policyViolations: 0, securityIncidents: 0, customerComplaints: 0, financialLosses: 0,
      lastActionTime: null, lastPromotionCheck: null,
    },
    history: [],
    createdAt: now,
    updatedAt: now,
  });
  const all = getAllRaw();
  all.push(profile);
  if (atomicWrite(TRUST_PATH, TRUST_TMP, TRUST_BAK, all)) cache = all;
  return profile;
}

export function getLevel(agentId: string): TrustLevel {
  const p = getProfile(agentId);
  return p?.currentLevel ?? 'L1';
}

export async function updateProfile(agentId: string, updates: Partial<TrustProfile>): Promise<TrustProfile | null> {
  await mutex.acquire();
  try {
    const all = getAllRaw();
    const idx = all.findIndex(p => p.agentId === agentId);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...updates, agentId, updatedAt: new Date().toISOString() };
    if (atomicWrite(TRUST_PATH, TRUST_TMP, TRUST_BAK, all)) {
      cache = all;
      return all[idx];
    }
    return null;
  } finally { mutex.release(); }
}

export async function recordLevelChange(event: LevelChangeEvent): Promise<boolean> {
  await mutex.acquire();
  try {
    const events = getAllEventsRaw();
    events.push(event);
    while (events.length > MAX_TRUST_EVENTS) events.shift();
    if (atomicWrite(EVENTS_PATH, EVENTS_TMP, EVENTS_BAK, events)) {
      eventsCache = events;
      return true;
    }
    return false;
  } finally { mutex.release(); }
}

export async function seedTrustProfiles(seedData: TrustProfile[]): Promise<number> {
  await mutex.acquire();
  try {
    const existing = getAllRaw();
    if (existing.length === 0) {
      if (atomicWrite(TRUST_PATH, TRUST_TMP, TRUST_BAK, seedData)) {
        cache = seedData;
        log('INFO', `Seeded ${seedData.length} trust profiles`);
        return seedData.length;
      }
      return 0;
    }
    const existingIds = new Set(existing.map(p => p.agentId));
    let added = 0;
    const toAdd: TrustProfile[] = [];
    for (const seed of seedData) {
      if (!existingIds.has(seed.agentId)) {
        toAdd.push(seed);
        added++;
      }
    }
    if (added === 0) { log('INFO', `All ${existing.length} trust profiles up to date`); return 0; }
    const merged = [...existing, ...toAdd];
    if (atomicWrite(TRUST_PATH, TRUST_TMP, TRUST_BAK, merged)) {
      cache = merged;
      log('INFO', `Added ${added} missing trust profiles (now ${merged.length} total)`);
      return added;
    }
    return 0;
  } finally { mutex.release(); }
}

export async function updateStats(agentId: string, actionType: string, approved?: boolean): Promise<void> {
  const profile = getProfile(agentId);
  if (!profile) return;
  const stats = { ...profile.stats };
  const now = new Date().toISOString();
  stats.lastActionTime = now;

  if (actionType === 'draft') {
    stats.totalDrafts = (stats.totalDrafts || 0) + 1;
    if (approved === true) stats.approvedDrafts = (stats.approvedDrafts || 0) + 1;
    else if (approved === false) stats.rejectedDrafts = (stats.rejectedDrafts || 0) + 1;
    const total = stats.approvedDrafts + stats.rejectedDrafts;
    stats.approvalRate = total > 0 ? stats.approvedDrafts / total : 0;
  } else if (actionType === 'auto_action') {
    stats.autoActions = (stats.autoActions || 0) + 1;
    if (approved !== false) stats.autoSuccesses = (stats.autoSuccesses || 0) + 1;
    else stats.autoFailures = (stats.autoFailures || 0) + 1;
  } else if (actionType === 'policy_violation') {
    stats.policyViolations = (stats.policyViolations || 0) + 1;
  } else if (actionType === 'security_incident') {
    stats.securityIncidents = (stats.securityIncidents || 0) + 1;
  } else if (actionType === 'customer_complaint') {
    stats.customerComplaints = (stats.customerComplaints || 0) + 1;
  } else if (actionType === 'financial_loss') {
    stats.financialLosses = (stats.financialLosses || 0) + 1;
  }
  await updateProfile(agentId, { stats } as any);
}

export function getLevelChangeEvents(limit = 50, agentId?: string): LevelChangeEvent[] {
  let events = getAllEventsRaw().sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  if (agentId) events = events.filter(e => e.agentId === agentId);
  return events.slice(0, limit);
}

export function getTrustStats(): {
  totalProfiles: number;
  byLevel: Record<string, number>;
  promoted24h: number;
  demoted24h: number;
  frozenCount: number;
  highestLevel: string;
  lowestLevel: string;
} {
  const profiles = getAllRaw();
  const byLevel: Record<string, number> = {};
  for (const l of TRUST_LEVELS) byLevel[l] = 0;
  let highest: TrustLevel = 'L1';
  let lowest: TrustLevel = 'L5';
  let frozenCount = 0;

  for (const p of profiles) {
    byLevel[p.currentLevel] = (byLevel[p.currentLevel] || 0) + 1;
    if (TRUST_LEVELS.indexOf(p.currentLevel) > TRUST_LEVELS.indexOf(highest)) highest = p.currentLevel;
    if (TRUST_LEVELS.indexOf(p.currentLevel) < TRUST_LEVELS.indexOf(lowest)) lowest = p.currentLevel;
    if (p.frozen) frozenCount++;
  }

  const dayAgo = new Date(Date.now() - 86400000).toISOString();
  const events = getAllEventsRaw().filter(e => e.timestamp >= dayAgo);
  const promoted24h = events.filter(e => e.trigger === 'auto_promote' || e.trigger === 'manual_promote' || e.trigger === 'founder_approve').length;
  const demoted24h = events.filter(e => e.trigger === 'auto_demote' || e.trigger === 'manual_demote').length;

  return {
    totalProfiles: profiles.length,
    byLevel,
    promoted24h,
    demoted24h,
    frozenCount,
    highestLevel: highest,
    lowestLevel: lowest,
  };
}

export async function resetTrustData(): Promise<boolean> {
  await mutex.acquire();
  try {
    cache = null;
    eventsCache = null;
    if (existsSync(TRUST_PATH)) renameSync(TRUST_PATH, TRUST_PATH + '.reset.' + Date.now());
    if (existsSync(EVENTS_PATH)) renameSync(EVENTS_PATH, EVENTS_PATH + '.reset.' + Date.now());
    return true;
  } finally { mutex.release(); }
}

export function health() {
  const profiles = getAllRaw();
  return {
    ok: true,
    profileCount: profiles.length,
    byLevel: TRUST_LEVELS.reduce((acc, l) => { acc[l] = profiles.filter(p => p.currentLevel === l).length; return acc; }, {} as Record<string, number>),
    eventCount: getAllEventsRaw().length,
  };
}
