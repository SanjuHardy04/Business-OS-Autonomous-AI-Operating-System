import { existsSync, readFileSync, writeFileSync, copyFileSync, renameSync, mkdirSync } from 'fs';
import { join } from 'path';
import type { GrowthState, GrowthConfig, Milestone, GrowthStrategy, ValuationSnapshot } from './types';
import { getSubDir } from '../config';
import { logger } from '../observability/logger';
import { createDefaultConfig, createDefaultMilestones, createDefaultStrategy } from './seeds';

const DATA_DIR = getSubDir('config');
const STATE_PATH = join(DATA_DIR, 'growth-state.json');
const STATE_TMP = STATE_PATH + '.tmp';
const STATE_BAK = STATE_PATH + '.bak';

let cache: GrowthState | null = null;

export function invalidateCache(): void {
  cache = null;
}

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('growth', `[${ts}] [${level}] ${msg}${extraStr}`);
}

function ensureDir(): void {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
}

function loadFromDisk(): GrowthState | null {
  if (!existsSync(STATE_PATH)) return null;
  try {
    const raw = readFileSync(STATE_PATH, 'utf-8').trim();
    if (!raw) return null;
    return JSON.parse(raw) as GrowthState;
  } catch (err) {
    log('ERROR', 'Failed to parse growth state', { error: err instanceof Error ? err.message : 'Unknown' });
    if (existsSync(STATE_BAK)) {
      try {
        const raw = readFileSync(STATE_BAK, 'utf-8').trim();
        if (!raw) return null;
        log('WARN', 'Recovered growth state from backup');
        return JSON.parse(raw) as GrowthState;
      } catch { log('ERROR', 'Backup corrupt for growth state'); }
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

export function getState(): GrowthState {
  if (cache) return cache;
  const loaded = loadFromDisk();
  if (loaded) {
    cache = loaded;
    return loaded;
  }
  const defaultState: GrowthState = {
    config: createDefaultConfig(''),
    milestones: createDefaultMilestones(),
    snapshots: [],
    strategies: createDefaultStrategy(),
    currentValuation: 0,
    currentMultiple: 8,
    progressPercent: 0,
    updatedAt: new Date().toISOString(),
  };
  if (atomicWrite(STATE_PATH, STATE_TMP, STATE_BAK, defaultState)) cache = defaultState;
  return defaultState;
}

export function updateState(updates: Partial<GrowthState>): GrowthState | null {
  const state = getState();
  const updated: GrowthState = { ...state, ...updates, updatedAt: new Date().toISOString() };
  if (atomicWrite(STATE_PATH, STATE_TMP, STATE_BAK, updated)) {
    cache = updated;
    return updated;
  }
  return null;
}

export function updateConfig(config: GrowthConfig): GrowthState | null {
  return updateState({ config });
}

export function addSnapshot(snapshot: ValuationSnapshot): GrowthState | null {
  const state = getState();
  const snapshots = [...state.snapshots, snapshot].slice(-365);
  return updateState({ snapshots });
}

export function addStrategy(strategy: GrowthStrategy): GrowthState | null {
  const state = getState();
  const strategies = [...state.strategies, strategy];
  return updateState({ strategies });
}

export function updateStrategy(id: string, updates: Partial<GrowthStrategy>): GrowthState | null {
  const state = getState();
  const strategies = state.strategies.map(s => s.id === id ? { ...s, ...updates } : s);
  return updateState({ strategies });
}

export function updateMilestone(id: string, updates: Partial<Milestone>): GrowthState | null {
  const state = getState();
  const milestones = state.milestones.map(m => m.id === id ? { ...m, ...updates } : m);
  return updateState({ milestones });
}
