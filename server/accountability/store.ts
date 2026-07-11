import { logger } from '../observability/logger';
import { existsSync, renameSync } from 'fs';
import { DAY_MS } from '../constants';
import { BaseFileStore } from '../lib/BaseFileStore';
import { getSubDir } from '../config';
import {
  AccountabilityProfile, AccountabilityProfileSchema, AccountabilityConfig, AccountabilityConfigSchema,
  MetricEvent, MetricEventSchema,
  ACCOUNTABILITY_FILE, ACCOUNTABILITY_EVENTS_FILE, MAX_ACCOUNTABILITY_EVENTS,
  DEFAULT_WEIGHTS,
  type ScoreSnapshot, type MetricScores, type MetricMetadata,
  generateMetricId,
} from './types';
import { FIVE_MINUTES_MS } from '../constants';

const DATA_DIR = getSubDir('config');

function storeLog(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('accountability', `[${ts}] [${level}] ${msg}${extraStr}`);
}

class ProfilesStore extends BaseFileStore<AccountabilityProfile[]> {
  constructor() { super({ domain: 'ACCOUNTABILITY', fileName: ACCOUNTABILITY_FILE }); }
  protected createDefault(): AccountabilityProfile[] { return []; }
  getAll(): AccountabilityProfile[] { return this.getRaw() ?? []; }
}

class EventsStore extends BaseFileStore<MetricEvent[]> {
  constructor() { super({ domain: 'ACCOUNTABILITY', fileName: ACCOUNTABILITY_EVENTS_FILE }); }
  protected createDefault(): MetricEvent[] { return []; }
  getAll(): MetricEvent[] { return this.getRaw() ?? []; }
}

class ConfigStore extends BaseFileStore<AccountabilityConfig> {
  constructor() { super({ domain: 'ACCOUNTABILITY', fileName: 'accountability-config.json' }); }
  protected createDefault(): AccountabilityConfig | null { return null; }
  get(): AccountabilityConfig | null { return this.getRaw(); }
}

const profileStore = new ProfilesStore();
const eventsStore = new EventsStore();
const configStore = new ConfigStore();

const DEFAULT_CONFIG: AccountabilityConfig = {
  calculationIntervalMs: FIVE_MINUTES_MS,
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
  return profileStore.getAll();
}

function getAllEventsRaw(): MetricEvent[] {
  return eventsStore.getAll();
}

function loadConfigFromDisk(): AccountabilityConfig {
  const loaded = configStore.get();
  if (loaded) {
    const parsed = AccountabilityConfigSchema.safeParse(loaded);
    if (parsed.success) return parsed.data;
  }
  return DEFAULT_CONFIG;
}

let configCache: AccountabilityConfig | null = null;

export function getConfig(): AccountabilityConfig {
  if (configCache) return configCache;
  configCache = loadConfigFromDisk();
  return configCache;
}

export async function updateConfig(updates: Partial<AccountabilityConfig>): Promise<AccountabilityConfig> {
  const current = getConfig();
  const updated = { ...current, ...updates };
  const parsed = AccountabilityConfigSchema.safeParse(updated);
  if (!parsed.success) throw new Error(`Invalid config: ${parsed.error.message}`);
  if (configStore.doAtomicWrite(parsed.data)) {
    configCache = parsed.data;
    return parsed.data;
  }
  throw new Error('Failed to write config');
}

export function getProfile(agentId: string): AccountabilityProfile | undefined {
  const found = getAllRaw().find(p => p.agentId === agentId);
  return found ? { ...found } : undefined;
}

export function getAllProfiles(): AccountabilityProfile[] {
  return [...getAllRaw()];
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
  profileStore.doAtomicWrite(all);
  return profile;
}

export async function updateProfile(agentId: string, updates: Partial<AccountabilityProfile>): Promise<AccountabilityProfile | null> {
  const all = getAllRaw();
  const idx = all.findIndex(p => p.agentId === agentId);
  if (idx === -1) return null;
  all[idx] = { ...all[idx], ...updates, agentId, updatedAt: new Date().toISOString() } as AccountabilityProfile;
  if (await profileStore.doWriteWithMutex(all)) {
    return all[idx];
  }
  return null;
}

export function addMetricEvent(event: Omit<MetricEvent, 'id'>): MetricEvent {
  const full: MetricEvent = { ...event, id: generateMetricId() };
  const events = getAllEventsRaw();
  events.push(full);
  while (events.length > MAX_ACCOUNTABILITY_EVENTS) events.shift();
  eventsStore.doAtomicWrite(events);
  return full;
}

export function getMetricEvents(agentId: string, windowDays: number): MetricEvent[] {
  const cutoff = new Date(Date.now() - windowDays * DAY_MS).toISOString();
  return getAllEventsRaw().filter(e => e.agentId === agentId && e.timestamp >= cutoff).map(e => structuredClone(e));
}

export function getRecentMetricEvents(windowDays: number): MetricEvent[] {
  const cutoff = new Date(Date.now() - windowDays * DAY_MS).toISOString();
  return getAllEventsRaw().filter(e => e.timestamp >= cutoff).map(e => structuredClone(e));
}

export function getAllAgentsFromSeed(): { id: string; name: string }[] {
  return getAllRaw().map(p => ({ id: p.agentId, name: p.agentName }));
}

export async function seedProfiles(seedData: AccountabilityProfile[]): Promise<number> {
  const existing = getAllRaw();
  if (existing.length === 0) {
    if (profileStore.doAtomicWrite(seedData)) {
      profileStore.invalidateCache();
      storeLog('INFO', `Seeded ${seedData.length} accountability profiles`);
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
  if (added === 0) { storeLog('INFO', `All ${existing.length} profiles up to date`); return 0; }
  const merged = [...existing, ...toAdd];
  if (profileStore.doAtomicWrite(merged)) {
    profileStore.invalidateCache();
    storeLog('INFO', `Added ${added} missing profiles (now ${merged.length} total)`);
    return added;
  }
  return 0;
}

export async function resetData(): Promise<boolean> {
  configCache = null;
  profileStore.reset();
  eventsStore.reset();
  return true;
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
