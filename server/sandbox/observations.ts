import { existsSync, mkdirSync, writeFileSync, readFileSync, appendFileSync, statSync } from 'fs';
import { join } from 'path';
import { DAY_MS } from '../constants';
import { getSubDir } from '../config';
import { logger } from '../observability/logger';
import { withFileLock } from '../lib/FileLock';
import { HOUR_MS } from '../constants';
import {
  Observation, PublishObservationSchema, ObservationSchema,
  OBSERVATIONS_FILE, MAX_OBSERVATIONS, MAX_OBSERVATIONS_PER_HR, SANDBOX_DIR,
  generateId, nowISO,
} from './types';

let observations: Observation[] = [];
let loaded = false;
let writeLock = false;

function getDir(): string {
  const d = join(getSubDir(SANDBOX_DIR));
  if (!existsSync(d)) mkdirSync(d, { recursive: true });
  return d;
}

function getFilePath(): string {
  return join(getDir(), OBSERVATIONS_FILE);
}

export function loadObservations(): Observation[] {
  if (loaded) return observations;
  loaded = true;
  const fp = getFilePath();
  if (!existsSync(fp)) {
    observations = [];
    return observations;
  }
  const raw = readFileSync(fp, 'utf-8').trim();
  if (!raw) { observations = []; return observations; }
  function isValidObservation(obj: unknown): obj is Observation {
    if (!obj || typeof obj !== 'object') return false;
    const o = obj as Record<string, unknown>;
    return typeof o.id === 'string' && typeof o.agentId === 'string'
      && typeof o.action === 'string' && typeof o.timestamp === 'string';
  }
  const lines = raw.split('\n');
  const parsed: Observation[] = [];
  for (const line of lines) {
    try {
      const obj = JSON.parse(line);
      if (isValidObservation(obj)) parsed.push(obj as Observation);
    } catch { logger.warn('sandbox-observations', 'Failed to parse observation line'); }
  }
  observations = parsed.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  if (observations.length > MAX_OBSERVATIONS) {
    observations = observations.slice(-MAX_OBSERVATIONS);
    persistAll();
  }
  return observations;
}

function persistAll(): void {
  const fp = getFilePath();
  const lines = observations.map(o => JSON.stringify(o));
  withFileLock(fp, () => {
    writeFileSync(fp, lines.join('\n') + '\n', 'utf-8');
  }).catch(e => logger.warn('[OBS] Lock-based persistAll failed', (e as Error)?.message));
}

export function recordObservation(data: unknown): Observation | null {
  const parsed = PublishObservationSchema.safeParse(data);
  if (!parsed.success) return null;

  if (writeLock) return null;
  writeLock = true;
  try {
    const obs: Observation = {
      id: generateId(),
      agentId: parsed.data.agentId,
      action: parsed.data.action,
      context: parsed.data.context,
      outcome: parsed.data.outcome,
      cost: parsed.data.cost,
      kpiChanges: parsed.data.kpiChanges,
      timestamp: nowISO(),
    };

    const validated = ObservationSchema.parse(obs);
    observations.push(validated);

    if (observations.length > MAX_OBSERVATIONS) {
      observations = observations.slice(-MAX_OBSERVATIONS);
      persistAll();
    } else {
      withFileLock(getFilePath(), () => {
        appendFileSync(getFilePath(), JSON.stringify(validated) + '\n', 'utf-8');
  }).catch(e => logger.warn('[OBS] Lock-based persist failed', (e as Error)?.message));
    }

    return validated;
  } finally {
    writeLock = false;
  }
}

export function getObservations(agentId?: string, limit = 100): Observation[] {
  const all = loadObservations();
  if (agentId) return all.filter(o => o.agentId === agentId).slice(-limit);
  return all.slice(-limit);
}

export function getObservationsInRange(startISO: string, endISO: string): Observation[] {
  const all = loadObservations();
  if (all.length === 0 || endISO < all[0].timestamp || startISO > all[all.length - 1].timestamp) return [];
  let lo = 0, hi = all.length;
  while (lo < hi) { const mid = (lo + hi) >>> 1; if (all[mid].timestamp < startISO) lo = mid + 1; else hi = mid; }
  const start = lo;
  hi = all.length;
  while (lo < hi) { const mid = (lo + hi) >>> 1; if (all[mid].timestamp <= endISO) lo = mid + 1; else hi = mid; }
  return all.slice(start, lo);
}

export function getObservationCount(agentId?: string): number {
  const all = loadObservations();
  if (agentId) return all.filter(o => o.agentId === agentId).length;
  return all.length;
}

export function getObservationCountLastHour(agentId: string): number {
  const oneHourAgo = new Date(Date.now() - HOUR_MS).toISOString();
  return loadObservations().filter(o => o.agentId === agentId && o.timestamp >= oneHourAgo).length;
}

export function checkFlood(agentId: string, threshold: number): boolean {
  return getObservationCountLastHour(agentId) > threshold;
}

export function cleanupObservations(): number {
  loadObservations();
  const before = observations.length;
  const cutoff = new Date(Date.now() - 90 * DAY_MS).toISOString();
  observations = observations.filter(o => o.timestamp >= cutoff);
  if (observations.length > MAX_OBSERVATIONS) {
    observations = observations.slice(-MAX_OBSERVATIONS);
  }
  persistAll();
  return before - observations.length;
}

export function getObservationStats(): { total: number; byAgent: Record<string, number>; oldest: string; newest: string } {
  const all = loadObservations();
  const byAgent: Record<string, number> = {};
  for (const o of all) {
    byAgent[o.agentId] = (byAgent[o.agentId] || 0) + 1;
  }
  return {
    total: all.length,
    byAgent,
    oldest: all.length > 0 ? all[0].timestamp : '',
    newest: all.length > 0 ? all[all.length - 1].timestamp : '',
  };
}

export function health(): { status: string; observationCount: number; fileSize: number } {
  try {
    const fp = getFilePath();
    const size = existsSync(fp) ? statSync(fp).size : 0;
    return { status: 'healthy', observationCount: observations.length, fileSize: size };
  } catch {
    return { status: 'degraded', observationCount: observations.length, fileSize: 0 };
  }
}
