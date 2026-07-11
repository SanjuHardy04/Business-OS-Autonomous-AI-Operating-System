import { existsSync, readFileSync, writeFileSync, copyFileSync, renameSync, mkdirSync, unlinkSync } from 'fs';
import { join } from 'path';
import {
  SemanticFact, SEMANTIC_FACT_SCHEMA, SEMANTIC_CONFIDENCE_MIN,
  CONTRADICTION_GAP, nowISO, generateFactId, AgentDepartment,
  MAX_CACHED_FACTS,
} from './types';
import { trackRead, trackWrite } from './metrics';
import { acquireLock, releaseLock } from './lock';
import { logger } from '../observability/logger';
import { getSubDir } from '../config';

const DATA_DIR = getSubDir('memory');
const SEMANTIC_PATH = join(DATA_DIR, 'memory-semantic.json');
const SEMANTIC_TMP = SEMANTIC_PATH + '.tmp';
const SEMANTIC_BAK = SEMANTIC_PATH + '.bak';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('memory-semantic', `[${ts}] [${level}] ${msg}${extraStr}`);
}

function ensureDataDir(): void {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
}

let cache: SemanticFact[] | null = null;

export function invalidateCache(): void {
  cache = null;
}

function loadFromDisk(): SemanticFact[] {
  if (!existsSync(SEMANTIC_PATH)) return [];
  try {
    const raw = readFileSync(SEMANTIC_PATH, 'utf-8').trim();
    if (!raw) return [];
    trackRead(0);
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      log('ERROR', 'Semantic store is not an array, resetting');
      return [];
    }
    return parsed as SemanticFact[];
  } catch (err) {
    log('ERROR', 'Failed to parse semantic store', { error: err instanceof Error ? err.message : 'Unknown' });
    if (existsSync(SEMANTIC_BAK)) {
      try {
        const raw = readFileSync(SEMANTIC_BAK, 'utf-8').trim();
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          log('WARN', 'Recovered semantic store from backup');
          return parsed as SemanticFact[];
        }
      } catch { log('ERROR', 'Backup also corrupt for semantic store'); }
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
    if (existsSync(SEMANTIC_PATH)) copyFileSync(SEMANTIC_PATH, SEMANTIC_BAK);
    writeFileSync(SEMANTIC_TMP, str, 'utf-8');
    if (existsSync(SEMANTIC_PATH)) unlinkSync(SEMANTIC_PATH);
    renameSync(SEMANTIC_TMP, SEMANTIC_PATH);
    trackWrite();
    return true;
  } catch (err) {
    log('ERROR', 'Failed to write semantic store', { error: err instanceof Error ? err.message : 'Unknown' });
    return false;
  } finally {
    if (!skipLock) releaseLock();
  }
}

function getCache(): SemanticFact[] {
  if (cache) return cache;
  cache = loadFromDisk();
  if (cache.length > MAX_CACHED_FACTS) {
    const active = cache.filter(f => !f.supersededAt);
    if (active.length > MAX_CACHED_FACTS) {
      active.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      cache = active.slice(0, MAX_CACHED_FACTS);
    } else {
      cache = active;
    }
    log('WARN', `Semantic cache trimmed to ${cache.length} active facts`);
  }
  return cache;
}

export function getAllFacts(): SemanticFact[] {
  return getCache().map(f => structuredClone(f));
}

export function getActiveFacts(): SemanticFact[] {
  return getCache().filter(f => !f.supersededAt && !f.isContested).map(f => structuredClone(f));
}

export function getFactById(factId: string): SemanticFact | undefined {
  const found = getCache().find(f => f.factId === factId);
  return found ? structuredClone(found) : undefined;
}

export function getFactsBySubject(subject: string): SemanticFact[] {
  return getCache().filter(f => f.subject.toLowerCase() === subject.toLowerCase()).map(f => structuredClone(f));
}

export function getFactsByAgent(agentId: string): SemanticFact[] {
  return getCache().filter(f => f.sourceAgentId === agentId).map(f => structuredClone(f));
}

export function getFactsByDepartment(department: AgentDepartment): SemanticFact[] {
  return getCache().filter(f => f.sourceDepartment === department).map(f => structuredClone(f));
}

export function getContestedFacts(): SemanticFact[] {
  return getCache().filter(f => f.isContested).map(f => structuredClone(f));
}

export function searchFacts(query: string, department?: AgentDepartment, limit = 20): SemanticFact[] {
  const q = query.toLowerCase();
  let results = getCache().filter(f => !f.supersededAt);

  if (department) results = results.filter(f => f.sourceDepartment === department || f.visibility === 'global');

  results = results.filter(f =>
    f.subject.toLowerCase().includes(q) ||
    f.predicate.toLowerCase().includes(q) ||
    f.object.toLowerCase().includes(q)
  );

  results.sort((a, b) => {
    const aScore = subjectMatchScore(a, q) + (a.confidence * 10);
    const bScore = subjectMatchScore(b, q) + (b.confidence * 10);
    return bScore - aScore;
  });

  return results.slice(0, limit).map(f => structuredClone(f));
}

function subjectMatchScore(fact: SemanticFact, query: string): number {
  let score = 0;
  if (fact.subject.toLowerCase() === query) score += 50;
  else if (fact.subject.toLowerCase().includes(query)) score += 25;
  if (fact.object.toLowerCase().includes(query)) score += 10;
  return score;
}

export function factExists(subject: string, predicate: string, object: string): boolean {
  return getCache().some(f =>
    !f.supersededAt &&
    f.subject.toLowerCase() === subject.toLowerCase() &&
    f.predicate.toLowerCase() === predicate.toLowerCase() &&
    f.object.toLowerCase() === object.toLowerCase()
  );
}

export function findContradictions(fact: {
  subject: string;
  predicate: string;
  object: string;
  confidence: number;
}): SemanticFact[] {
  const existing = getCache().filter(f =>
    !f.supersededAt &&
    f.subject.toLowerCase() === fact.subject.toLowerCase() &&
    f.predicate.toLowerCase() === fact.predicate.toLowerCase()
  );

  if (existing.length === 0) return [];

  return existing.filter(e => {
    const eNorm = e.object.toLowerCase();
    const fNorm = fact.object.toLowerCase();
    if (eNorm === fNorm) return false;
    const confGap = Math.abs(e.confidence - fact.confidence);
    return confGap <= CONTRADICTION_GAP;
  }).map(e => structuredClone(e));
}

export function addFact(data: {
  subject: string;
  predicate: string;
  object: string;
  confidence: number;
  source?: 'extracted' | 'manual' | 'inferred';
  sourceEpisodeId?: string;
  sourceAgentId: string;
  sourceDepartment: AgentDepartment;
  visibility?: 'private' | 'dept' | 'global';
  expiresAt?: string;
}): { fact: SemanticFact | null; contradictions: SemanticFact[] } {
  const parsed = SEMANTIC_FACT_SCHEMA.safeParse({
    factId: generateFactId(),
    subject: data.subject,
    predicate: data.predicate,
    object: data.object,
    confidence: data.confidence,
    source: data.source || 'extracted',
    sourceEpisodeId: data.sourceEpisodeId,
    sourceAgentId: data.sourceAgentId,
    sourceDepartment: data.sourceDepartment,
    visibility: data.visibility || 'dept',
    createdAt: nowISO(),
    expiresAt: data.expiresAt,
    isContested: false,
    contestedBy: [],
  });

  if (!parsed.success) {
    log('ERROR', 'Invalid semantic fact', { issues: parsed.error.issues });
    return { fact: null, contradictions: [] };
  }

  const fact = parsed.data;
  const contradictions = findContradictions(data);

  if (contradictions.length > 0) {
    fact.isContested = true;
    fact.contestedBy = contradictions.map(c => c.factId);
  }

  const all = getCache();
  all.push(fact);
  cache = all;
  atomicWrite(all);

  return { fact, contradictions };
}

export function supersedeFact(factId: string, newFactId: string): boolean {
  const all = getCache();
  const idx = all.findIndex(f => f.factId === factId);
  if (idx === -1) return false;
  all[idx] = {
    ...all[idx],
    supersededAt: nowISO(),
    supersededBy: newFactId,
  };
  cache = all;
  atomicWrite(all);
  return true;
}

export function markContested(factId: string, contestingFactId: string): boolean {
  const all = getCache();
  const idx = all.findIndex(f => f.factId === factId);
  if (idx === -1) return false;
  all[idx] = {
    ...all[idx],
    isContested: true,
    contestedBy: [...new Set([...all[idx].contestedBy, contestingFactId])],
  };
  cache = all;
  atomicWrite(all);
  return true;
}

export function resolveContest(winningFactId: string, losingFactId: string): boolean {
  const all = getCache();
  const winIdx = all.findIndex(f => f.factId === winningFactId);
  const loseIdx = all.findIndex(f => f.factId === losingFactId);
  if (winIdx === -1 || loseIdx === -1) return false;

  all[winIdx] = { ...all[winIdx], isContested: false, contestedBy: [] };
  all[loseIdx] = { ...all[loseIdx], supersededAt: nowISO(), supersededBy: winningFactId };
  cache = all;
  atomicWrite(all);
  return true;
}

export function pruneExpiredFacts(): number {
  const all = getCache();
  const now = nowISO();
  const expired = all.filter(f => f.expiresAt && f.expiresAt < now && !f.supersededAt);
  if (expired.length === 0) return 0;

  for (const fact of expired) {
    const idx = all.findIndex(f => f.factId === fact.factId);
    if (idx !== -1) all[idx] = { ...all[idx], supersededAt: nowISO() };
  }

  cache = all;
  atomicWrite(all);
  log('INFO', `Pruned ${expired.length} expired semantic facts`);
  return expired.length;
}

export function getConflictCount(): number {
  return getCache().filter(f => f.isContested).length;
}

export function getEntryCount(): number {
  return getCache().length;
}
