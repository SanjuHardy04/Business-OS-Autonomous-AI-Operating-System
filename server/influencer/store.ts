import { logger } from '../observability/logger';
import { existsSync, readFileSync, writeFileSync, copyFileSync, renameSync, mkdirSync } from 'fs';
import { join } from 'path';
import type { InfluencerState, InfluencerProfile, InfluencerConfig } from './types';
import { getSubDir } from '../config';
import { createDefaultConfig, createDefaultInfluencers } from './seeds';
const DATA_DIR = getSubDir('config');
const STATE_PATH = join(DATA_DIR, 'influencer-state.json');
const STATE_TMP = STATE_PATH + '.tmp';
const STATE_BAK = STATE_PATH + '.bak';

let cache: InfluencerState | null = null;

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('influencer', `[${ts}] [${level}] ${msg}${extraStr}`);
}

function ensureDir(): void {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
}

function loadFromDisk(): InfluencerState | null {
  if (!existsSync(STATE_PATH)) return null;
  try {
    const raw = readFileSync(STATE_PATH, 'utf-8').trim();
    if (!raw) return null;
    return JSON.parse(raw) as InfluencerState;
  } catch (err) {
    log('ERROR', 'Failed to parse influencer state', { error: err instanceof Error ? err.message : 'Unknown' });
    if (existsSync(STATE_BAK)) {
      try {
        const raw = readFileSync(STATE_BAK, 'utf-8').trim();
        if (!raw) return null;
        log('WARN', 'Recovered from backup');
        return JSON.parse(raw) as InfluencerState;
      } catch { log('ERROR', 'Backup corrupt'); }
    }
    return null;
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
    log('ERROR', 'Write failed', { error: err instanceof Error ? err.message : 'Unknown' });
    return false;
  }
}

export function getState(): InfluencerState {
  if (cache) return cache;
  const loaded = loadFromDisk();
  if (loaded) { cache = loaded; return loaded; }
  const defaultState: InfluencerState = {
    config: createDefaultConfig(),
    influencers: createDefaultInfluencers(),
    pendingVideos: 0,
    totalVideosGenerated: 0,
    totalCost: 0,
    updatedAt: new Date().toISOString(),
  };
  if (atomicWrite(STATE_PATH, STATE_TMP, STATE_BAK, defaultState)) cache = defaultState;
  return defaultState;
}

export function updateState(updates: Partial<InfluencerState>): InfluencerState | null {
  const state = getState();
  const updated: InfluencerState = { ...state, ...updates, updatedAt: new Date().toISOString() };
  if (atomicWrite(STATE_PATH, STATE_TMP, STATE_BAK, updated)) { cache = updated; return updated; }
  return null;
}

export function updateConfig(config: InfluencerConfig): InfluencerState | null {
  return updateState({ config });
}

export function updateInfluencer(id: string, updates: Partial<InfluencerProfile>): InfluencerState | null {
  const state = getState();
  const influencers = state.influencers.map(inf => inf.id === id ? { ...inf, ...updates } : inf);
  return updateState({ influencers });
}

export function addInfluencer(profile: InfluencerProfile): InfluencerState | null {
  const state = getState();
  const influencers = [...state.influencers, profile];
  return updateState({ influencers });
}

export function addPendingVideo(): InfluencerState | null {
  const state = getState();
  return updateState({ pendingVideos: state.pendingVideos + 1 });
}

export function completeVideo(cost: number): InfluencerState | null {
  const state = getState();
  return updateState({
    pendingVideos: Math.max(0, state.pendingVideos - 1),
    totalVideosGenerated: state.totalVideosGenerated + 1,
    totalCost: state.totalCost + cost,
  });
}
