import { existsSync, mkdirSync, writeFileSync, readFileSync, appendFileSync, statSync } from 'fs';
import { join } from 'path';
import { getSubDir } from '../config';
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
  const lines = raw.split('\n');
  const parsed: Observation[] = [];
  for (const line of lines) {
    try {
      const obj = JSON.parse(line);
      const result = ObservationSchema.safeParse(obj);
      if (result.success) parsed.push(result.data);
    } catch {}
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
  writeFileSync(fp, lines.join('\n') + '\n', 'utf-8');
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
      appendFileSync(getFilePath(), JSON.stringify(validated) + '\n', 'utf-8');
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
  return loadObservations().filter(o => o.timestamp >= startISO && o.timestamp <= endISO);
}

export function getObservationCount(agentId?: string): number {
  const all = loadObservations();
  if (agentId) return all.filter(o => o.agentId === agentId).length;
  return all.length;
}

export function getObservationCountLastHour(agentId: string): number {
  const oneHourAgo = new Date(Date.now() - 3600000).toISOString();
  return loadObservations().filter(o => o.agentId === agentId && o.timestamp >= oneHourAgo).length;
}

export function checkFlood(agentId: string, threshold: number): boolean {
  return getObservationCountLastHour(agentId) > threshold;
}

export function cleanupObservations(): number {
  loadObservations();
  const before = observations.length;
  const cutoff = new Date(Date.now() - 90 * 86400000).toISOString();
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
