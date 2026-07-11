import { logger } from '../observability/logger';
import { existsSync, readFileSync, writeFileSync, copyFileSync, renameSync, mkdirSync } from 'fs';
import { join } from 'path';
import type { PsycheState, PsycheConfig, ContentBrief } from './types';
import { getSubDir } from '../config';
import { createDefaultPsycheConfig } from './seeds';

const DATA_DIR = getSubDir('config');
const STATE_PATH = join(DATA_DIR, 'psyche-state.json');
const STATE_TMP = STATE_PATH + '.tmp';
const STATE_BAK = STATE_PATH + '.bak';

let cache: PsycheState | null = null;

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('psyche', `[${ts}] [${level}] ${msg}${extraStr}`);
}

function ensureDir(): void {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
}

function loadFromDisk(): PsycheState | null {
  if (!existsSync(STATE_PATH)) return null;
  try {
    const raw = readFileSync(STATE_PATH, 'utf-8').trim();
    if (!raw) return null;
    return JSON.parse(raw) as PsycheState;
  } catch (err) {
    log('ERROR', 'Failed to parse psyche state', { error: err instanceof Error ? err.message : 'Unknown' });
    if (existsSync(STATE_BAK)) {
      try {
        const raw = readFileSync(STATE_BAK, 'utf-8').trim();
        if (!raw) return null;
        log('WARN', 'Recovered psyche state from backup');
        return JSON.parse(raw) as PsycheState;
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

export function getState(): PsycheState {
  if (cache) return cache;
  const loaded = loadFromDisk();
  if (loaded) { cache = loaded; return loaded; }
  const defaultState: PsycheState = {
    config: createDefaultPsycheConfig(),
    contentHistory: [],
    updatedAt: new Date().toISOString(),
  };
  if (atomicWrite(STATE_PATH, STATE_TMP, STATE_BAK, defaultState)) cache = defaultState;
  return defaultState;
}

export function updateState(updates: Partial<PsycheState>): PsycheState | null {
  const state = getState();
  const updated: PsycheState = { ...state, ...updates, updatedAt: new Date().toISOString() };
  if (atomicWrite(STATE_PATH, STATE_TMP, STATE_BAK, updated)) { cache = updated; return updated; }
  return null;
}

export function updateConfig(config: PsycheConfig): PsycheState | null {
  return updateState({ config });
}

export function addContentBrief(brief: ContentBrief): PsycheState | null {
  const state = getState();
  const contentHistory = [brief, ...state.contentHistory].slice(0, 500);
  return updateState({ contentHistory });
}
