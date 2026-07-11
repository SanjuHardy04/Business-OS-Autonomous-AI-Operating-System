import { logger } from '../observability/logger';
import type { OverrideEntry } from './types';
import { createFileStore, safeParseDateMs } from './store';
import type { FileStore } from './store';

const OVERRIDE_MAX = 200;
const UNDO_WINDOW_MS = 30000;
const STALE_OVERRIDE_AGE_MS = 90 * 24 * 60 * 60 * 1000;

const store: FileStore<OverrideEntry> = createFileStore<OverrideEntry>({
  fileName: 'priority-overrides.json',
  maxRecords: OVERRIDE_MAX,
  label: 'overrides',
});

function log(level: string, msg: string, extra?: unknown) {
  logger.error('priority', `${msg}${extra ? ` ${JSON.stringify(extra)}` : ''}`);
}

function generateId(): string {
  return `ovr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function expireStaleOverrides(): void {
  const now = Date.now();
  let changed = false;
  const overrides = store.read();
  for (let i = overrides.length - 1; i >= 0; i--) {
    const o = overrides[i];
    const createdAt = safeParseDateMs(o.createdAt);
    if (createdAt === 0) {
      overrides.splice(i, 1);
      changed = true;
      continue;
    }
    if (!o.undone && now - createdAt > STALE_OVERRIDE_AGE_MS) {
      overrides.splice(i, 1);
      changed = true;
    }
  }
  if (changed) {
    store.write(overrides);
  }
}

let _sweepTimer: ReturnType<typeof setInterval> | null = null;

function scheduleSweep(): void {
  _sweepTimer = setInterval(() => {
    try { expireStaleOverrides(); } catch (err) {
      log('ERROR', 'Override expiry sweep failed', { error: String(err) });
    }
  }, 60_000 * 5);
}

export function stopOverrideSweep(): void {
  if (_sweepTimer !== null) {
    clearInterval(_sweepTimer);
    _sweepTimer = null;
  }
}

scheduleSweep();

export function createOverride(
  conflictId: string,
  overriddenBy: string,
  chosenAction: string,
  reason: string,
): OverrideEntry {
  const entry: OverrideEntry = {
    id: generateId(),
    conflictId,
    overriddenBy,
    chosenAction,
    reason,
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + UNDO_WINDOW_MS).toISOString(),
    undone: false,
  };
  store.write([entry, ...store.read()]);
  log('INFO', `Override created`, {
    id: entry.id,
    conflictId,
    action: chosenAction,
    by: overriddenBy,
  });
  return entry;
}

export function undoOverride(overrideId: string): { success: boolean; reason: string } {
  const overrides = store.read();
  const idx = overrides.findIndex(o => o.id === overrideId);
  if (idx === -1) {
    log('WARN', `Undo attempted on nonexistent override ${overrideId}`);
    return { success: false, reason: 'Override not found' };
  }

  const entry = overrides[idx];
  if (entry.undone) {
    return { success: false, reason: 'Override already undone' };
  }

  const expiresAt = safeParseDateMs(entry.expiresAt);
  if (expiresAt === 0 || Date.now() > expiresAt) {
    log('WARN', `Undo window expired for override ${overrideId}`);
    return { success: false, reason: 'Undo window expired (30 seconds). Manual reversal required.' };
  }

  overrides[idx] = { ...entry, undone: true };
  store.write(overrides);
  log('INFO', `Override undone`, { id: overrideId, conflictId: entry.conflictId });
  return { success: true, reason: 'Override undone successfully' };
}

export function getOverrides(limit = 50): OverrideEntry[] {
  expireStaleOverrides();
  return store.read().slice(0, limit);
}

export function getHealth() {
  return store.health();
}
