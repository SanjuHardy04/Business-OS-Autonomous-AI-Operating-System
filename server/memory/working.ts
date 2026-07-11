import { existsSync, readFileSync, writeFileSync, copyFileSync, renameSync, mkdirSync, unlinkSync } from 'fs';
import { join } from 'path';
import {
  WorkingMemory, WORKING_TTL_MS, WORKING_MAX_TURNS,
  WORKING_STORE_FILE, WORKING_SCHEMA, nowISO, generateSessionId,
  MEMORY_WRITE_CIRCUIT_BREAKER, MAX_CACHED_SESSIONS,
} from './types';
import { trackRead, trackWrite } from './metrics';
import { acquireLock, releaseLock } from './lock';
import { getSubDir } from '../config';
import { logger } from '../observability/logger';
import { MINUTE_MS } from '../constants';

const DATA_DIR = getSubDir('memory');
const WORKING_PATH = join(DATA_DIR, WORKING_STORE_FILE);
const WORKING_TMP = WORKING_PATH + '.tmp';
const WORKING_BAK = WORKING_PATH + '.bak';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('memory-working', `[${ts}] [${level}] ${msg}${extraStr}`);
}

function ensureDataDir(): void {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
}

let cache: WorkingMemory[] | null = null;
let rateTimestamps: number[] = [];
let rateLimitHits = 0;

export function invalidateCache(): void {
  cache = null;
}

function loadFromDisk(): WorkingMemory[] {
  if (!existsSync(WORKING_PATH)) return [];
  try {
    const raw = readFileSync(WORKING_PATH, 'utf-8').trim();
    if (!raw) return [];
    trackRead(0);
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      log('ERROR', 'Working store file is not an array, resetting');
      return [];
    }
    return parsed as WorkingMemory[];
  } catch (err) {
    log('ERROR', 'Failed to parse working store', { error: err instanceof Error ? err.message : 'Unknown' });
    if (existsSync(WORKING_BAK)) {
      try {
        const raw = readFileSync(WORKING_BAK, 'utf-8').trim();
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          log('WARN', 'Recovered working store from backup');
          return parsed as WorkingMemory[];
        }
      } catch { log('ERROR', 'Backup also corrupt for working store'); }
    }
    return [];
  }
}

function atomicWrite(data: unknown, skipLock = false): boolean {
  try {
    if (!skipLock && !acquireLock()) {
      log('WARN', 'Could not acquire file lock, proceeding anyway');
    }
    ensureDataDir();
    const str = JSON.stringify(data, null, 2);
    if (existsSync(WORKING_PATH)) copyFileSync(WORKING_PATH, WORKING_BAK);
    writeFileSync(WORKING_TMP, str, 'utf-8');
    if (existsSync(WORKING_PATH)) unlinkSync(WORKING_PATH);
    renameSync(WORKING_TMP, WORKING_PATH);
    trackWrite();
    return true;
  } catch (err) {
    log('ERROR', 'Failed to write working store', { error: err instanceof Error ? err.message : 'Unknown' });
    return false;
  } finally {
    if (!skipLock) releaseLock();
  }
}

function getCache(): WorkingMemory[] {
  if (cache) return cache;
  cache = loadFromDisk();
  if (cache.length > MAX_CACHED_SESSIONS) {
    cache.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    cache = cache.slice(0, MAX_CACHED_SESSIONS);
    log('WARN', `Working cache trimmed to ${MAX_CACHED_SESSIONS} sessions`);
  }
  return cache;
}

export function getWorkingMemory(agentId: string, sessionId?: string): WorkingMemory | undefined {
  const all = getCache();
  const now = Date.now();
  const found = all.find(m => {
    if (m.agentId !== agentId) return false;
    if (sessionId && m.sessionId !== sessionId) return false;
    const age = now - new Date(m.updatedAt).getTime();
    return age < WORKING_TTL_MS;
  });
  return found ? structuredClone(found) : undefined;
}

export function getActiveSessionIds(agentId: string): string[] {
  const all = getCache();
  const now = Date.now();
  return all
    .filter(m => {
      if (m.agentId !== agentId) return false;
      return (now - new Date(m.updatedAt).getTime()) < WORKING_TTL_MS;
    })
    .map(m => m.sessionId);
}

export function createOrUpdateWorkingMemory(agentId: string): WorkingMemory {
  const all = getCache();
  let existing = all.find(m => m.agentId === agentId && (Date.now() - new Date(m.updatedAt).getTime()) < WORKING_TTL_MS);

  if (existing) {
    const updated: WorkingMemory = { ...structuredClone(existing), updatedAt: nowISO() };
    const idx = all.findIndex(m => m.sessionId === updated.sessionId);
    if (idx !== -1) {
      all[idx] = updated;
      cache = all;
    }
    return structuredClone(updated);
  }

  const session: WorkingMemory = {
    agentId,
    sessionId: generateSessionId(),
    turns: [],
    currentTask: '',
    activeTools: [],
    recentResults: [],
    createdAt: nowISO(),
    updatedAt: nowISO(),
  };

  all.push(session);
  cache = all;
  atomicWrite(all);
  return session;
}

export function appendTurn(
  agentId: string,
  role: 'user' | 'assistant' | 'system',
  content: string,
): WorkingMemory | null {
  const all = getCache();
  const mem = all.find(m => m.agentId === agentId && (Date.now() - new Date(m.updatedAt).getTime()) < WORKING_TTL_MS);

  if (!mem) {
    const created = createOrUpdateWorkingMemory(agentId);
    return appendTurnToSession(created, role, content);
  }

  return appendTurnToSession(mem, role, content);
}

function appendTurnToSession(mem: WorkingMemory, role: 'user' | 'assistant' | 'system', content: string): WorkingMemory {
  const all = getCache();
  mem.turns.push({ role, content, timestamp: nowISO() });

  if (mem.turns.length > WORKING_MAX_TURNS) {
    mem.turns = mem.turns.slice(-WORKING_MAX_TURNS);
  }

  mem.updatedAt = nowISO();

  const idx = all.findIndex(m => m.sessionId === mem.sessionId);
  if (idx !== -1) all[idx] = mem;
  cache = all;
  atomicWrite(all);
  return mem;
}

export function getStaleWorkingMemories(ageMs: number = WORKING_TTL_MS): WorkingMemory[] {
  const all = getCache();
  const cutoff = Date.now() - ageMs;
  return all.filter(m => new Date(m.updatedAt).getTime() <= cutoff).map(m => structuredClone(m));
}

export function pruneStaleWorkingMemories(): number {
  const stale = getStaleWorkingMemories();
  if (stale.length === 0) return 0;

  const valid = getCache().filter(m => (Date.now() - new Date(m.updatedAt).getTime()) < WORKING_TTL_MS);
  cache = valid;
  atomicWrite(valid);
  log('INFO', `Pruned ${stale.length} stale working memories`);
  return stale.length;
}

export function getGlobalWriteRate(): number {
  const now = Date.now();
  rateTimestamps = rateTimestamps.filter(t => now - t < MINUTE_MS);
  return rateTimestamps.length;
}

export function checkWriteRate(): boolean {
  const now = Date.now();
  rateTimestamps = rateTimestamps.filter(t => now - t < MINUTE_MS);
  if (rateTimestamps.length >= MEMORY_WRITE_CIRCUIT_BREAKER) {
    rateLimitHits++;
    return false;
  }
  rateTimestamps.push(now);
  return true;
}

export function getRateLimitHits(): number {
  return rateLimitHits;
}

export function resetWriteRate(): void {
  rateTimestamps = [];
  rateLimitHits = 0;
}

export function getEntryCount(): number {
  return getCache().length;
}

export function getOldestTimestamp(): string | null {
  const all = getCache();
  if (all.length === 0) return null;
  return all.reduce((oldest, m) => m.createdAt < oldest ? m.createdAt : oldest, all[0].createdAt);
}

export function getStoreSizeBytes(): number {
  try {
    if (!existsSync(WORKING_PATH)) return 0;
    return readFileSync(WORKING_PATH).length;
  } catch { return 0; }
}
