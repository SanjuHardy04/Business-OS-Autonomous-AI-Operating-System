import { logger } from '../observability/logger';
import { BaseFileStore } from '../lib/BaseFileStore';
import {
  TRUST_CUSTOMER_FILE, TRUST_STATE_FILE, MAX_CONFIDENCE_EVENTS,
  type TrustState, type AgentTrustProfile, type TrustSession,
  type ConfidenceEvent, type CitationEvent, type TrustCustomerHealth,
  TrustStateSchema, AgentTrustProfileSchema, TrustSessionSchema,
  ConfidenceEventSchema, CitationEventSchema,
} from './types';

function storeLog(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('trust-customer', `[${ts}] [${level}] ${msg}${extraStr}`);
}

class TrustStateStore extends BaseFileStore<TrustState | null> {
  constructor() { super({ domain: 'TRUST_CUSTOMER', fileName: TRUST_STATE_FILE }); }
  protected createDefault(): TrustState | null { return null; }
  get(): TrustState | null { return this.getRaw(); }
}

class TrustEventStore extends BaseFileStore<ConfidenceEvent[]> {
  constructor() { super({ domain: 'TRUST_CUSTOMER', fileName: TRUST_CUSTOMER_FILE }); }
  protected createDefault(): ConfidenceEvent[] { return []; }
  getAll(): ConfidenceEvent[] { return this.getRaw() ?? []; }
}

const stateStore = new TrustStateStore();
const eventStore = new TrustEventStore();

function getState(): TrustState {
  const s = stateStore.get();
  if (s) return s;
  const now = new Date().toISOString();
  const fresh: TrustState = TrustStateSchema.parse({
    sessions: [],
    agentProfiles: [],
    lastScoredAt: null,
    lastCitationAt: null,
    systemHealthy: true,
    emergencyMode: false,
    createdAt: now,
    updatedAt: now,
  });
  stateStore.doAtomicWrite(fresh);
  stateStore.invalidateCache();
  return fresh;
}

function writeState(state: TrustState): boolean {
  state.updatedAt = new Date().toISOString();
  return stateStore.doAtomicWrite(state);
}

export function getAgentProfile(agentId: string): AgentTrustProfile | undefined {
  const state = getState();
  return state.agentProfiles.find(p => p.agentId === agentId);
}

export function getOrCreateAgentProfile(agentId: string, agentName?: string, dept?: string): AgentTrustProfile {
  const existing = getAgentProfile(agentId);
  if (existing) return { ...existing };
  const now = new Date().toISOString();
  const profile: AgentTrustProfile = AgentTrustProfileSchema.parse({
    agentId,
    agentName: agentName || agentId,
    dept: dept || '',
    totalClaimsScored: 0,
    avgConfidence: 1.0,
    minConfidence: 1.0,
    maxConfidence: 1.0,
    citationsGenerated: 0,
    citationsResolved: 0,
    citationsFailed: 0,
    messagesBlocked: 0,
    messagesSent: 0,
    selfCorrections: 0,
    transparencyViolations: 0,
    lastClaimTime: null,
    createdAt: now,
    updatedAt: now,
  });
  const state = getState();
  state.agentProfiles.push(profile);
  writeState(state);
  return profile;
}

export function getAllAgentProfiles(): AgentTrustProfile[] {
  const state = getState();
  return [...state.agentProfiles];
}

export async function updateAgentProfile(agentId: string, updates: Partial<AgentTrustProfile>): Promise<AgentTrustProfile | null> {
  const state = getState();
  const idx = state.agentProfiles.findIndex(p => p.agentId === agentId);
  if (idx === -1) return null;
  state.agentProfiles[idx] = {
    ...state.agentProfiles[idx],
    ...updates,
    agentId,
    updatedAt: new Date().toISOString(),
  };
  if (await stateStore.doWriteWithMutex(state)) {
    return state.agentProfiles[idx];
  }
  return null;
}

export function getSession(sessionId: string): TrustSession | undefined {
  const state = getState();
  return state.sessions.find(s => s.sessionId === sessionId);
}

export function getOrCreateSession(sessionId: string, customerId?: string): TrustSession {
  const existing = getSession(sessionId);
  if (existing) return { ...existing };
  const now = new Date().toISOString();
  const session: TrustSession = TrustSessionSchema.parse({
    sessionId,
    customerId: customerId || '',
    mode: 'natural',
    agentsInvolved: [],
    confidenceEvents: [],
    citationEvents: [],
    messagesSent: 0,
    messagesBlocked: 0,
    lastModeOverride: null,
    createdAt: now,
    updatedAt: now,
  });
  const state = getState();
  state.sessions.push(session);
  writeState(state);
  return session;
}

export async function updateSession(sessionId: string, updates: Partial<TrustSession>): Promise<TrustSession | null> {
  const state = getState();
  const idx = state.sessions.findIndex(s => s.sessionId === sessionId);
  if (idx === -1) return null;
  state.sessions[idx] = {
    ...state.sessions[idx],
    ...updates,
    sessionId,
    updatedAt: new Date().toISOString(),
  };
  if (await stateStore.doWriteWithMutex(state)) {
    return state.sessions[idx];
  }
  return null;
}

export function getAllSessions(): TrustSession[] {
  const state = getState();
  return [...state.sessions];
}

export function getActiveSessions(hoursThreshold = 24): TrustSession[] {
  const cutoff = new Date(Date.now() - hoursThreshold * 3600000).toISOString();
  const state = getState();
  return state.sessions.filter(s => s.updatedAt >= cutoff);
}

export function recordConfidenceEvent(event: ConfidenceEvent): boolean {
  const all = eventStore.getAll();
  all.push(event);
  while (all.length > MAX_CONFIDENCE_EVENTS) all.shift();
  const state = getState();
  state.lastScoredAt = new Date().toISOString();
  writeState(state);
  return eventStore.doAtomicWrite(all);
}

export function getConfidenceEvents(limit = 100, agentId?: string): ConfidenceEvent[] {
  let events = [...eventStore.getAll()].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  if (agentId) events = events.filter(e => e.agentId === agentId);
  return events.slice(0, limit);
}

export function getConfidenceEventCount(agentId?: string): number {
  const all = eventStore.getAll();
  if (agentId) return all.filter(e => e.agentId === agentId).length;
  return all.length;
}

export function getHealth(): TrustCustomerHealth {
  const state = getState();
  const now = Date.now();
  const minutesSinceScore = state.lastScoredAt
    ? Math.floor((now - new Date(state.lastScoredAt).getTime()) / 60000)
    : -1;
  const minutesSinceCitation = state.lastCitationAt
    ? Math.floor((now - new Date(state.lastCitationAt).getTime()) / 60000)
    : -1;

  const allProfiles = state.agentProfiles;
  const totalConfidence = allProfiles.reduce((sum, p) => sum + p.avgConfidence, 0);
  const avgConfidence = allProfiles.length > 0 ? totalConfidence / allProfiles.length : 0;

  const activeSessions = getActiveSessions(24);
  const modeDist: Record<string, number> = {};
  for (const s of activeSessions) {
    modeDist[s.mode] = (modeDist[s.mode] || 0) + 1;
  }

  const events = getConfidenceEvents(10000);
  const dayAgo = new Date(now - 86400000).toISOString();
  const recentEvents = events.filter(e => e.timestamp >= dayAgo);

  const recentCitations24h = recentEvents.filter(e => e.confidence.crossedReferenced).length;
  const blocked24h = state.agentProfiles.reduce((sum, p) => sum + p.messagesBlocked, 0);

  const isUnhealthy = minutesSinceScore > 30;
  const isCritical = !state.systemHealthy;

  return {
    status: isCritical ? 'critical' : isUnhealthy ? 'degraded' : 'ok',
    avgConfidence: Math.round(avgConfidence * 100) / 100,
    sessionsActive: activeSessions.length,
    agentsTracked: allProfiles.length,
    citationsResolved24h: recentCitations24h,
    citationsTotal24h: recentEvents.length,
    messagesScored24h: recentEvents.length,
    messagesBlocked24h: blocked24h,
    minutesSinceLastScore: minutesSinceScore,
    minutesSinceLastCitation: minutesSinceCitation,
    transparencyModeDistribution: modeDist,
    emergencyMode: state.emergencyMode,
  };
}

export function setSystemHealthy(healthy: boolean): void {
  const state = getState();
  state.systemHealthy = healthy;
  writeState(state);
}

export function setEmergencyMode(enabled: boolean): void {
  const state = getState();
  state.emergencyMode = enabled;
  writeState(state);
}

export function isEmergencyMode(): boolean {
  return getState().emergencyMode;
}

export async function seedAgentProfiles(seedData: AgentTrustProfile[]): Promise<number> {
  const state = getState();
  if (state.agentProfiles.length === 0) {
    if (stateStore.doAtomicWrite({
      ...state,
      agentProfiles: seedData,
      updatedAt: new Date().toISOString(),
    })) {
      stateStore.invalidateCache();
      storeLog('INFO', `Seeded ${seedData.length} agent trust profiles`);
      return seedData.length;
    }
    return 0;
  }
  const existingIds = new Set(state.agentProfiles.map(p => p.agentId));
  let added = 0;
  const toAdd: AgentTrustProfile[] = [];
  for (const seed of seedData) {
    if (!existingIds.has(seed.agentId)) {
      toAdd.push(seed);
      added++;
    }
  }
  if (added === 0) { storeLog('INFO', `All ${state.agentProfiles.length} trust profiles up to date`); return 0; }
  state.agentProfiles.push(...toAdd);
  if (stateStore.doAtomicWrite(state)) {
    stateStore.invalidateCache();
    storeLog('INFO', `Added ${added} missing trust profiles (now ${state.agentProfiles.length} total)`);
    return added;
  }
  return 0;
}

export async function resetTrustCustomerData(): Promise<boolean> {
  stateStore.reset();
  eventStore.reset();
  return true;
}
