import { existsSync, readFileSync, appendFileSync, mkdirSync, renameSync, writeFileSync, copyFileSync, unlinkSync } from 'fs';
import { join } from 'path';
import {
  EpisodicEntry, EPISODIC_ENTRY_SCHEMA, EPISODIC_STORE_CAP,
  EPISODIC_ARCHIVE_DAYS, MAX_EPISODES_PER_HOUR, generateEpisodeId, nowISO,
  MAX_CACHED_EPISODES,
} from './types';
import { trackRead, trackWrite } from './metrics';
import { acquireLock, releaseLock } from './lock';
import { withFileLock } from '../lib/FileLock';
import { HOUR_MS } from '../constants';
import { logger } from '../observability/logger';
import { getSubDir } from '../config';

const DATA_DIR = getSubDir('memory');
const EPISODIC_PATH = join(DATA_DIR, 'memory-episodic.jsonl');
const EPISODIC_ARCHIVE_DIR = join(DATA_DIR, 'episodic-archive');
const EPISODIC_INDEX_PATH = join(DATA_DIR, 'memory-episodic-index.json');
const EPISODIC_INDEX_TMP = EPISODIC_INDEX_PATH + '.tmp';
const EPISODIC_INDEX_BAK = EPISODIC_INDEX_PATH + '.bak';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('memory-episodic', `[${ts}] [${level}] ${msg}${extraStr}`);
}

function ensureDataDir(): void {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
  if (!existsSync(EPISODIC_ARCHIVE_DIR)) mkdirSync(EPISODIC_ARCHIVE_DIR, { recursive: true });
}

interface EpisodicIndex {
  episodes: EpisodicEntry[];
}

let index: EpisodicIndex | null = null;
let rateCounter: { agentId: string; time: number }[] = [];

export function invalidateCache(): void {
  index = null;
}

function loadIndex(): EpisodicIndex {
  if (index) return index;
  if (!existsSync(EPISODIC_INDEX_PATH)) {
    index = { episodes: [] };
    return index;
  }
  try {
    const raw = readFileSync(EPISODIC_INDEX_PATH, 'utf-8').trim();
    if (!raw) { index = { episodes: [] }; return index; }
    trackRead(0);
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.episodes)) {
      log('ERROR', 'Episodic index is malformed, resetting');
      index = { episodes: [] };
      return index;
    }
    index = parsed as EpisodicIndex;
    if (index.episodes.length > MAX_CACHED_EPISODES) {
      index.episodes.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
      index.episodes = index.episodes.slice(0, MAX_CACHED_EPISODES);
      log('WARN', `Episodic cache trimmed to ${MAX_CACHED_EPISODES} entries`);
    }
    return index;
  } catch (err) {
    log('ERROR', 'Failed to parse episodic index', { error: err instanceof Error ? err.message : 'Unknown' });
    if (existsSync(EPISODIC_INDEX_BAK)) {
      try {
        const raw = readFileSync(EPISODIC_INDEX_BAK, 'utf-8').trim();
        if (!raw) { index = { episodes: [] }; return index; }
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.episodes)) {
          log('WARN', 'Recovered episodic index from backup');
          index = parsed as EpisodicIndex;
          if (index.episodes.length > MAX_CACHED_EPISODES) {
            index.episodes.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
            index.episodes = index.episodes.slice(0, MAX_CACHED_EPISODES);
          }
          return index;
        }
      } catch { log('ERROR', 'Backup also corrupt for episodic index'); }
    }
    index = { episodes: [] };
    return index;
  }
}

function saveIndex(idx: EpisodicIndex): boolean {
  try {
    if (!acquireLock()) {
      log('WARN', 'Could not acquire file lock, proceeding anyway');
    }
    ensureDataDir();
    const str = JSON.stringify(idx);
    if (existsSync(EPISODIC_INDEX_PATH)) copyFileSync(EPISODIC_INDEX_PATH, EPISODIC_INDEX_BAK);
    writeFileSync(EPISODIC_INDEX_TMP, str, 'utf-8');
    if (existsSync(EPISODIC_INDEX_PATH)) unlinkSync(EPISODIC_INDEX_PATH);
    renameSync(EPISODIC_INDEX_TMP, EPISODIC_INDEX_PATH);
    trackWrite();
    return true;
  } catch (err) {
    log('ERROR', 'Failed to write episodic index', { error: err instanceof Error ? err.message : 'Unknown' });
    return false;
  } finally {
    releaseLock();
  }
}

async function appendToJournal(entry: EpisodicEntry): Promise<boolean> {
  return withFileLock(EPISODIC_PATH, () => {
    try {
      ensureDataDir();
      appendFileSync(EPISODIC_PATH, JSON.stringify(entry) + '\n', 'utf-8');
      return true;
    } catch (err) {
      log('ERROR', 'Failed to append to episodic journal', { error: err instanceof Error ? err.message : 'Unknown' });
      return false;
    }
  });
}

function checkStoreCap(): boolean {
  try {
    if (!existsSync(EPISODIC_PATH)) return true;
    const size = readFileSync(EPISODIC_PATH).length;
    if (size >= EPISODIC_STORE_CAP) {
      log('WARN', 'Episodic store at capacity', { size, cap: EPISODIC_STORE_CAP });
      return false;
    }
    return true;
  } catch { return true; }
}

function checkAgentRate(agentId: string): boolean {
  const now = Date.now();
  rateCounter = rateCounter.filter(r => now - r.time < HOUR_MS);
  const agentCount = rateCounter.filter(r => r.agentId === agentId).length;
  if (agentCount >= MAX_EPISODES_PER_HOUR) {
    return false;
  }
  rateCounter.push({ agentId, time: now });
  return true;
}

export function getAllEpisodes(agentId?: string): EpisodicEntry[] {
  const idx = loadIndex();
  if (agentId) return idx.episodes.filter(e => e.agentId === agentId);
  return idx.episodes;
}

export function getEpisodesByAgent(agentId: string, limit = 20): EpisodicEntry[] {
  const idx = loadIndex();
  return idx.episodes
    .filter(e => e.agentId === agentId)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, limit);
}

export function getEpisodesByDepartment(department: string, limit = 50): EpisodicEntry[] {
  const idx = loadIndex();
  return idx.episodes
    .filter(e => e.department === department)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, limit);
}

export function getEpisodesByCustomer(customerId: string, limit = 20): EpisodicEntry[] {
  const idx = loadIndex();
  return idx.episodes
    .filter(e => e.customerId === customerId)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, limit);
}

export function getEpisodesByTask(taskId: string): EpisodicEntry[] {
  const idx = loadIndex();
  return idx.episodes
    .filter(e => e.taskId === taskId)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

export function getRecentEpisodes(limit = 50): EpisodicEntry[] {
  const idx = loadIndex();
  return idx.episodes
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, limit);
}

export async function addEpisode(data: {
  agentId: string;
  department: string;
  trigger: string;
  action: string;
  outcome: string;
  outcomeDescription?: string;
  customerId?: string;
  taskId?: string;
  trustLevel?: string;
  tokens?: number;
  hallucinationRisk?: number;
}): Promise<EpisodicEntry | null> {
  if (!checkStoreCap()) {
    log('WARN', 'Episode rejected — store at capacity');
    return null;
  }

  if (!checkAgentRate(data.agentId)) {
    log('WARN', `Episode rejected — rate limit for agent ${data.agentId}`);
    return null;
  }

  const parsed = EPISODIC_ENTRY_SCHEMA.safeParse({
    episodeId: generateEpisodeId(),
    agentId: data.agentId,
    department: data.department,
    timestamp: nowISO(),
    trigger: data.trigger,
    action: data.action,
    outcome: data.outcome,
    outcomeDescription: data.outcomeDescription || '',
    customerId: data.customerId,
    taskId: data.taskId,
    sourceTrustLevel: (data.trustLevel as any) || 'L3',
    tokens: data.tokens || 0,
    hallucinationRisk: data.hallucinationRisk || 0,
  });

  if (!parsed.success) {
    log('ERROR', 'Invalid episode data', { issues: parsed.error.issues });
    return null;
  }

  const entry = parsed.data;

  if (!await appendToJournal(entry)) return null;

  const idx = loadIndex();
  idx.episodes.push(entry);
  saveIndex(idx);

  return entry;
}

export function searchEpisodes(options: {
  query?: string;
  agentId?: string;
  department?: string;
  customerId?: string;
  taskId?: string;
  dateFrom?: string;
  dateTo?: string;
  maxResults?: number;
}): EpisodicEntry[] {
  const idx = loadIndex();
  let results = idx.episodes;

  if (options.agentId) results = results.filter(e => e.agentId === options.agentId);
  if (options.department) results = results.filter(e => e.department === options.department);
  if (options.customerId) results = results.filter(e => e.customerId === options.customerId);
  if (options.taskId) results = results.filter(e => e.taskId === options.taskId);
  if (options.dateFrom) results = results.filter(e => e.timestamp >= options.dateFrom!);
  if (options.dateTo) results = results.filter(e => e.timestamp <= options.dateTo!);

  if (options.query) {
    const q = options.query.toLowerCase();
    results = results.filter(e =>
      e.trigger.toLowerCase().includes(q) ||
      e.action.toLowerCase().includes(q) ||
      (e.outcomeDescription && e.outcomeDescription.toLowerCase().includes(q))
    );
  }

  results.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  return results.slice(0, options.maxResults || 50);
}

export function getEpisodesSince(timestamp: string): EpisodicEntry[] {
  const idx = loadIndex();
  return idx.episodes.filter(e => e.timestamp > timestamp);
}

export function getArchiveCandidates(olderThanDays: number = EPISODIC_ARCHIVE_DAYS): EpisodicEntry[] {
  const idx = loadIndex();
  const cutoff = new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000).toISOString();
  return idx.episodes.filter(e => e.timestamp < cutoff && !e.archivedAt);
}

export async function archiveEpisodes(episodes: EpisodicEntry[]): Promise<boolean> {
  if (episodes.length === 0) return true;
  try {
    ensureDataDir();
    const archiveFile = join(EPISODIC_ARCHIVE_DIR, `archive-${Date.now()}.jsonl`);
    await withFileLock(archiveFile, () => {
      for (const ep of episodes) {
        appendFileSync(archiveFile, JSON.stringify({ ...ep, archivedAt: nowISO() }) + '\n', 'utf-8');
      }
    });
    const idx = loadIndex();
    const archivedIds = new Set(episodes.map(e => e.episodeId));
    idx.episodes = idx.episodes.filter(e => !archivedIds.has(e.episodeId));
    saveIndex(idx);
    log('INFO', `Archived ${episodes.length} episodes to ${archiveFile}`);
    return true;
  } catch (err) {
    log('ERROR', 'Failed to archive episodes', { error: err instanceof Error ? err.message : 'Unknown' });
    return false;
  }
}

export function getEntryCount(): number {
  return loadIndex().episodes.length;
}

export function getOldestTimestamp(): string | null {
  const idx = loadIndex();
  if (idx.episodes.length === 0) return null;
  return idx.episodes.reduce((oldest, e) => e.timestamp < oldest ? e.timestamp : oldest, idx.episodes[0].timestamp);
}

export function getStoreSizeBytes(): number {
  try {
    if (!existsSync(EPISODIC_PATH)) return 0;
    return readFileSync(EPISODIC_PATH).length;
  } catch { return 0; }
}
