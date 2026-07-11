import { logger } from '../observability/logger';
import type { Conflict, ConflictProposal, ConflictStatus, PriorityLevel } from './types';
import { PRIORITY_RANK, PRIORITY_LEVELS } from './types';
import { createFileStore, safeParseDateMs } from './store';
import type { FileStore } from './store';

const CONFLICT_MAX = 500;
const STALE_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const store: FileStore<Conflict> = createFileStore<Conflict>({
  fileName: 'priority-conflicts.json',
  maxRecords: CONFLICT_MAX,
  label: 'conflicts',
});

function log(level: string, msg: string, extra?: unknown) {
  logger.error('priority', `${msg}${extra ? ` ${JSON.stringify(extra)}` : ''}`);
}

function generateId(): string {
  return `conf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function hasEscalationTrigger(proposals: ConflictProposal[]): boolean {
  const maxCost = Math.max(...proposals.map(p => p.costImpact));
  if (maxCost > 10000) return true;

  const hasSecurity = proposals.some(p => p.priorityLevel === 'security');
  const hasGrowth = proposals.some(p => p.priorityLevel === 'growth');
  if (hasSecurity && hasGrowth) return true;

  const lowConfidence = proposals.filter(p => p.confidence < 40);
  if (lowConfidence.length >= 2) return true;

  return false;
}

function expireStaleConflicts(): void {
  const now = Date.now();
  let changed = false;
  const conflicts = store.read();
  for (let i = conflicts.length - 1; i >= 0; i--) {
    const c = conflicts[i];
    if (c.status !== 'open') continue;
    const createdAt = safeParseDateMs(c.createdAt);
    if (createdAt === 0) {
      log('WARN', `Conflict ${c.id} has invalid createdAt, marking as expired`);
      conflicts[i] = { ...c, status: 'expired' as ConflictStatus, resolution: 'Invalid timestamp — auto-expired' };
      changed = true;
      continue;
    }
    if (now - createdAt > STALE_AGE_MS) {
      conflicts[i] = { ...c, status: 'expired' as ConflictStatus, resolution: 'Auto-expired after 7 days without resolution' };
      changed = true;
    }
  }
  if (changed) {
    store.write(conflicts);
  }
}

let _expiryTimer: ReturnType<typeof setInterval> | null = null;

function scheduleExpiry(): void {
  _expiryTimer = setInterval(() => {
    try { expireStaleConflicts(); } catch (err) {
      log('ERROR', 'Expiry sweep failed', { error: String(err) });
    }
  }, 60_000 * 5);
}

export function stopPriorityExpiry(): void {
  if (_expiryTimer !== null) {
    clearInterval(_expiryTimer);
    _expiryTimer = null;
  }
}

scheduleExpiry();

export function resolveConflict(
  title: string,
  description: string,
  resource: string,
  proposals: ConflictProposal[],
): Conflict {
  if (!Array.isArray(proposals) || proposals.length < 2) {
    throw new Error('At least 2 proposals required to resolve a conflict');
  }
  for (const p of proposals) {
    if (!PRIORITY_LEVELS.includes(p.priorityLevel as PriorityLevel)) {
      throw new Error(`Invalid priority level: ${p.priorityLevel}`);
    }
  }

  expireStaleConflicts();

  const sorted = [...proposals].sort((a, b) => {
    const rankDiff = PRIORITY_RANK[a.priorityLevel] - PRIORITY_RANK[b.priorityLevel];
    if (rankDiff !== 0) return rankDiff;
    const confDiff = b.confidence - a.confidence;
    if (confDiff !== 0) return confDiff;
    const costDiff = a.costImpact - b.costImpact;
    if (costDiff !== 0) return costDiff;
    return a.agentId.localeCompare(b.agentId);
  });

  const winner = sorted[0];
  let status: ConflictStatus = 'resolved';
  let resolution = `${winner.agentName} (${winner.priorityLevel}, priority rank ${PRIORITY_RANK[winner.priorityLevel]}, confidence ${winner.confidence}%) — ${winner.suggestedAction}`;

  if (winner.confidence < 50) {
    status = 'open';
    resolution = `Low confidence (${winner.confidence}%) on winner. Founder review required.`;
  }

  if (hasEscalationTrigger(proposals)) {
    status = 'open';
    resolution = 'High-impact conflict detected — escalated for founder review';
  }

  const conflict: Conflict = {
    id: generateId(),
    title,
    description,
    resource,
    proposals,
    status,
    winner: winner.agentId,
    resolution,
    createdAt: new Date().toISOString(),
  };

  store.write([conflict, ...store.read()]);
  log('INFO', `Conflict resolved: ${title}`, {
    id: conflict.id,
    status,
    winner: winner.agentId,
    priority: winner.priorityLevel,
  });
  return conflict;
}

export function manualOverride(conflictId: string, chosenAction: string, reason: string): Conflict | null {
  const conflicts = store.read();
  const idx = conflicts.findIndex(c => c.id === conflictId);
  if (idx === -1) {
    log('WARN', `Override attempted on nonexistent conflict ${conflictId}`);
    return null;
  }

  conflicts[idx] = {
    ...conflicts[idx],
    status: 'overridden',
    winner: 'founder',
    resolution: `Founder override: ${chosenAction}. Reason: ${reason}`,
    resolvedAt: new Date().toISOString(),
  };

  store.write(conflicts);
  log('INFO', `Conflict overridden: ${conflicts[idx].title}`, {
    id: conflictId,
    action: chosenAction,
  });
  return conflicts[idx];
}

export function getConflicts(status?: string): Conflict[] {
  expireStaleConflicts();
  const all = store.read();
  if (status) return all.filter(c => c.status === status);
  return [...all];
}

export function getConflict(id: string): Conflict | undefined {
  return store.read().find(c => c.id === id);
}

export function getPriorityRank(level: PriorityLevel): number {
  return PRIORITY_RANK[level];
}

export function isValidPriorityLevel(level: string): level is PriorityLevel {
  return PRIORITY_LEVELS.includes(level as PriorityLevel);
}

export function getStatistics(): { total: number; open: number; resolved: number; overridden: number; expired: number } {
  expireStaleConflicts();
  const all = store.read();
  return {
    total: all.length,
    open: all.filter(c => c.status === 'open').length,
    resolved: all.filter(c => c.status === 'resolved').length,
    overridden: all.filter(c => c.status === 'overridden').length,
    expired: all.filter(c => c.status === 'expired').length,
  };
}

export function getHealth() {
  return store.health();
}
