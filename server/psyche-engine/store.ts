import { logger } from '../observability/logger';
import { BaseFileStore } from '../lib/BaseFileStore';
import {
  PSYCHE_ENGINE_FILE, PSYCHE_INTERACTIONS_FILE, PSYCHE_PATTERNS_FILE,
  PSYCHE_INSIGHTS_FILE, MAX_INTERACTIONS, MAX_PATTERNS, MAX_INSIGHTS,
  type Interaction, type Segment, type PatternInsight, type ChurnPrediction,
  type PsycheEngineState, type PsycheEngineHealth,
  InteractionSchema, SegmentSchema, PatternInsightSchema,
  PsycheEngineStateSchema, generateSegmentId,
} from './types';
import { getConfig } from './config';

function storeLog(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('psyche-engine', `[${ts}] [${level}] ${msg}${extraStr}`);
}

class PsycheStateStore extends BaseFileStore<PsycheEngineState | null> {
  constructor() { super({ domain: 'PSYCHE_ENGINE', fileName: PSYCHE_ENGINE_FILE }); }
  protected createDefault(): PsycheEngineState | null { return null; }
  get(): PsycheEngineState | null { return this.getRaw(); }
}

class InteractionStore extends BaseFileStore<Interaction[]> {
  constructor() { super({ domain: 'PSYCHE_ENGINE', fileName: PSYCHE_INTERACTIONS_FILE }); }
  protected createDefault(): Interaction[] { return []; }
  getAll(): Interaction[] { return this.getRaw() ?? []; }
}

class PatternStore extends BaseFileStore<Segment[]> {
  constructor() { super({ domain: 'PSYCHE_ENGINE', fileName: PSYCHE_PATTERNS_FILE }); }
  protected createDefault(): Segment[] { return []; }
  getAll(): Segment[] { return this.getRaw() ?? []; }
}

class InsightStore extends BaseFileStore<PatternInsight[]> {
  constructor() { super({ domain: 'PSYCHE_ENGINE', fileName: PSYCHE_INSIGHTS_FILE }); }
  protected createDefault(): PatternInsight[] { return []; }
  getAll(): PatternInsight[] { return this.getRaw() ?? []; }
}

const stateStore = new PsycheStateStore();
const interactionStore = new InteractionStore();
const patternStore = new PatternStore();
const insightStore = new InsightStore();

let lastBatchDurationMs = 0;

function getState(): PsycheEngineState {
  const s = stateStore.get();
  if (s) return s;
  const now = new Date().toISOString();
  const fresh: PsycheEngineState = PsycheEngineStateSchema.parse({
    interactionsTotal: 0,
    segmentsTotal: 0,
    insightsGenerated: 0,
    lastBatchRun: null,
    overflowBufferUsage: 0,
    systemHealthy: true,
    trustSystemHealthy: true,
    createdAt: now,
    updatedAt: now,
  });
  stateStore.doAtomicWrite(fresh);
  stateStore.invalidateCache();
  return fresh;
}

function writeState(state: PsycheEngineState): boolean {
  state.updatedAt = new Date().toISOString();
  return stateStore.doAtomicWrite(state);
}

export function recordInteraction(interaction: Interaction): boolean {
  const all = interactionStore.getAll();
  all.push(interaction);
  while (all.length > MAX_INTERACTIONS) all.shift();
  const state = getState();
  state.interactionsTotal = all.length;
  writeState(state);
  return interactionStore.doAtomicWrite(all);
}

export function getInteractions(limit = 100, offset = 0, agentId?: string): Interaction[] {
  let events = [...interactionStore.getAll()]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (agentId) events = events.filter(e => e.agentId === agentId);
  return events.slice(offset, offset + limit);
}

export function getInteractionCount(): number {
  return interactionStore.getAll().length;
}

export function getInteractionsByDateRange(start: string, end: string): Interaction[] {
  return interactionStore.getAll().filter(i => i.createdAt >= start && i.createdAt < end);
}

export function getSegments(): Segment[] {
  return patternStore.getAll();
}

export function getSegment(segmentId: string): Segment | undefined {
  return patternStore.getAll().find(s => s.id === segmentId);
}

export function writeSegments(segments: Segment[]): boolean {
  const clamped = segments.slice(0, MAX_PATTERNS);
  const state = getState();
  state.segmentsTotal = clamped.length;
  writeState(state);
  return patternStore.doAtomicWrite(clamped);
}

export function writeSegment(segment: Segment): boolean {
  const all = patternStore.getAll();
  const idx = all.findIndex(s => s.id === segment.id);
  if (idx >= 0) {
    all[idx] = { ...segment, updatedAt: new Date().toISOString() };
  } else {
    all.push(segment);
  }
  return writeSegments(all);
}

export function getInsights(limit = 50, severity?: string): PatternInsight[] {
  let items = [...insightStore.getAll()]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (severity) items = items.filter(i => i.severity === severity);
  return items.slice(0, limit);
}

export function addInsight(insight: PatternInsight): boolean {
  const all = insightStore.getAll();
  all.push(insight);
  while (all.length > MAX_INSIGHTS) all.shift();
  const state = getState();
  state.insightsGenerated = all.length;
  writeState(state);
  return insightStore.doAtomicWrite(all);
}

export function addInsights(insights: PatternInsight[]): number {
  let added = 0;
  for (const insight of insights) {
    if (addInsight(insight)) added++;
  }
  return added;
}

export function getHealth(): PsycheEngineHealth {
  const state = getState();
  const now = Date.now();
  const dayAgo = new Date(now - 86400000).toISOString();

  const allInteractions = interactionStore.getAll();
  const recentInteractions = allInteractions.filter(i => i.createdAt >= dayAgo);
  const segments = patternStore.getAll();
  const activeSegments = segments.filter(s => s.status !== 'dead' && s.status !== 'collecting');

  const consumers = new Set<string>();
  for (const i of allInteractions) {
    if (i.createdAt >= dayAgo) consumers.add(i.agentId);
  }

  const isUnhealthy = state.lastBatchRun
    ? (now - new Date(state.lastBatchRun).getTime()) > 3600000
    : false;
  const isCritical = !state.systemHealthy || !state.trustSystemHealthy;

  return {
    status: isCritical ? 'critical' : isUnhealthy ? 'degraded' : 'ok',
    interactionsLogged24h: recentInteractions.length,
    segmentsActive: activeSegments.length,
    insightsGenerated24h: getInsights(100).filter(i => i.createdAt >= dayAgo).length,
    agentsConsumingInsights: consumers.size,
    lastBatchRun: state.lastBatchRun,
    avgBatchDurationMs: lastBatchDurationMs,
    trustSystemHealthy: state.trustSystemHealthy,
    overflowBufferUsage: state.overflowBufferUsage,
  };
}

export function updateState(updates: Partial<PsycheEngineState>): PsycheEngineState | null {
  const state = getState();
  Object.assign(state, updates);
  state.updatedAt = new Date().toISOString();
  if (stateStore.doAtomicWrite(state)) {
    return state;
  }
  return null;
}

export function setLastBatchDuration(durationMs: number): void {
  lastBatchDurationMs = durationMs;
}

export function setTrustHealthy(healthy: boolean): void {
  const state = getState();
  state.trustSystemHealthy = healthy;
  writeState(state);
}

export function setSystemHealthy(healthy: boolean): void {
  const state = getState();
  state.systemHealthy = healthy;
  writeState(state);
}

export async function seedInteractions(seedData: Interaction[]): Promise<number> {
  const existing = interactionStore.getAll();
  if (existing.length > 0) {
    storeLog('INFO', `Interactions already seeded (${existing.length} existing)`);
    return 0;
  }
  if (interactionStore.doAtomicWrite(seedData)) {
    interactionStore.invalidateCache();
    const state = getState();
    state.interactionsTotal = seedData.length;
    writeState(state);
    storeLog('INFO', `Seeded ${seedData.length} interactions`);
    return seedData.length;
  }
  return 0;
}

export async function seedSegments(seedData: Segment[]): Promise<number> {
  const existing = patternStore.getAll();
  if (existing.length > 0) {
    storeLog('INFO', `Segments already seeded (${existing.length} existing)`);
    return 0;
  }
  if (patternStore.doAtomicWrite(seedData)) {
    patternStore.invalidateCache();
    const state = getState();
    state.segmentsTotal = seedData.length;
    writeState(state);
    storeLog('INFO', `Seeded ${seedData.length} segments`);
    return seedData.length;
  }
  return 0;
}

export async function resetPsycheEngineData(): Promise<boolean> {
  stateStore.reset();
  interactionStore.reset();
  patternStore.reset();
  insightStore.reset();
  lastBatchDurationMs = 0;
  return true;
}
