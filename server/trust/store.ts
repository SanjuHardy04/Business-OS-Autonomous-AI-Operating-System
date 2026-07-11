import { logger } from '../observability/logger';
import { existsSync, renameSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import { DAY_MS } from '../constants';
import { BaseFileStore } from '../lib/BaseFileStore';
import {
  TrustProfile, TrustProfileSchema, LevelChangeEvent, LevelChangeEventSchema,
  TRUST_FILE, TRUST_EVENTS_FILE, MAX_TRUST_EVENTS, TRUST_LEVELS,
  type TrustLevel,
  generateTrustId,
} from './types';

function storeLog(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('trust', `[${ts}] [${level}] ${msg}${extraStr}`);
}

class ProfilesStore extends BaseFileStore<TrustProfile[]> {
  constructor() { super({ domain: 'TRUST', fileName: TRUST_FILE }); }
  protected createDefault(): TrustProfile[] { return []; }
  getAll(): TrustProfile[] { return this.getRaw() ?? []; }
}

class EventsFileStore extends BaseFileStore<LevelChangeEvent[]> {
  constructor() { super({ domain: 'TRUST', fileName: TRUST_EVENTS_FILE }); }
  protected createDefault(): LevelChangeEvent[] { return []; }
  getAll(): LevelChangeEvent[] { return this.getRaw() ?? []; }
}

const profileStore = new ProfilesStore();
const eventsFileStore = new EventsFileStore();

function getAllRaw(): TrustProfile[] {
  return profileStore.getAll();
}

function getAllEventsRaw(): LevelChangeEvent[] {
  return eventsFileStore.getAll();
}

export function getProfile(agentId: string): TrustProfile | undefined {
  const found = getAllRaw().find(p => p.agentId === agentId);
  return found ? { ...found } : undefined;
}

export function getAllProfiles(): TrustProfile[] {
  return [...getAllRaw()];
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
  profileStore.doAtomicWrite(all);
  return profile;
}

export function getLevel(agentId: string): TrustLevel {
  const p = getProfile(agentId);
  return p?.currentLevel ?? 'L1';
}

export async function updateProfile(agentId: string, updates: Partial<TrustProfile>): Promise<TrustProfile | null> {
  const all = getAllRaw();
  const idx = all.findIndex(p => p.agentId === agentId);
  if (idx === -1) return null;
  all[idx] = { ...all[idx], ...updates, agentId, updatedAt: new Date().toISOString() };
  if (await profileStore.doWriteWithMutex(all)) {
    return all[idx];
  }
  return null;
}

export async function recordLevelChange(event: LevelChangeEvent): Promise<boolean> {
  const events = getAllEventsRaw();
  events.push(event);
  while (events.length > MAX_TRUST_EVENTS) events.shift();
  return eventsFileStore.doWriteWithMutex(events);
}

export async function seedTrustProfiles(seedData: TrustProfile[]): Promise<number> {
  const existing = getAllRaw();
  if (existing.length === 0) {
    if (profileStore.doAtomicWrite(seedData)) {
      profileStore.invalidateCache();
      storeLog('INFO', `Seeded ${seedData.length} trust profiles`);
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
  if (added === 0) { storeLog('INFO', `All ${existing.length} trust profiles up to date`); return 0; }
  const merged = [...existing, ...toAdd];
  if (profileStore.doAtomicWrite(merged)) {
    profileStore.invalidateCache();
    storeLog('INFO', `Added ${added} missing trust profiles (now ${merged.length} total)`);
    return added;
  }
  return 0;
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
  let events = [...getAllEventsRaw()].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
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

  const dayAgo = new Date(Date.now() - DAY_MS).toISOString();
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
  profileStore.reset();
  eventsFileStore.reset();
  return true;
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
