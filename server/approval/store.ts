import { existsSync, readFileSync, writeFileSync, copyFileSync, renameSync, mkdirSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import {
  ApprovalRequest, TrainingExample, APPROVAL_STATUSES,
  APPROVAL_STORE_FILE, APPROVAL_STATS_FILE, APPROVAL_TRAINING_FILE,
  MAX_HISTORY, DecisionLevel,
} from './types';

const DATA_DIR = join(homedir(), '.business-os', 'config');
const STORE_PATH = join(DATA_DIR, APPROVAL_STORE_FILE);
const STATS_PATH = join(DATA_DIR, APPROVAL_STATS_FILE);
const TRAINING_PATH = join(DATA_DIR, APPROVAL_TRAINING_FILE);
const STORE_TMP = STORE_PATH + '.tmp';
const STATS_TMP = STATS_PATH + '.tmp';
const TRAINING_TMP = TRAINING_PATH + '.tmp';
const STORE_BAK = STORE_PATH + '.bak';
const STATS_BAK = STATS_PATH + '.bak';
const TRAINING_BAK = TRAINING_PATH + '.bak';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  console.error(`[${ts}] [APPROVAL-STORE] [${level}] ${msg}${extraStr}`);
}

class Mutex {
  private queue: (() => void)[] = [];
  private locked = false;
  async acquire(): Promise<void> {
    if (!this.locked) { this.locked = true; return; }
    return new Promise<void>((resolve) => {
      this.queue.push(() => { this.locked = true; resolve(); });
    });
  }
  release(): void {
    if (this.queue.length > 0) { const next = this.queue.shift()!; next(); }
    else { this.locked = false; }
  }
}

const storeMutex = new Mutex();
const statsMutex = new Mutex();
const trainingMutex = new Mutex();

let rateCounter: { time: number }[] = [];

function ensureDataDir(): void {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
}

function loadFromDisk<T>(filePath: string, backupPath: string, label: string): T[] {
  if (!existsSync(filePath)) return [];
  try {
    const raw = readFileSync(filePath, 'utf-8').trim();
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) { log('ERROR', `${label} file is not an array, resetting`); return []; }
    return parsed as T[];
  } catch (err) {
    log('ERROR', `Failed to parse ${label} file`, { error: err instanceof Error ? err.message : 'Unknown' });
    if (existsSync(backupPath)) {
      try {
        const raw = readFileSync(backupPath, 'utf-8').trim();
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) { log('WARN', `Recovered ${label} from backup`); return parsed as T[]; }
      } catch { log('ERROR', `Backup also corrupt for ${label}`); }
    }
    return [];
  }
}

function atomicWrite(filePath: string, tmpPath: string, backupPath: string, data: unknown): boolean {
  try {
    ensureDataDir();
    const str = JSON.stringify(data, null, 2);
    if (existsSync(filePath)) copyFileSync(filePath, backupPath);
    writeFileSync(tmpPath, str, 'utf-8');
    renameSync(tmpPath, filePath);
    return true;
  } catch (err) {
    log('ERROR', `Failed to write ${filePath}`, { error: err instanceof Error ? err.message : 'Unknown' });
    return false;
  }
}

let approvalsCache: ApprovalRequest[] | null = null;
let trainingCache: TrainingExample[] | null = null;

function getAllApprovals(): ApprovalRequest[] {
  if (approvalsCache) return approvalsCache;
  approvalsCache = loadFromDisk<ApprovalRequest>(STORE_PATH, STORE_BAK, 'approvals');
  return approvalsCache;
}

function getAllTraining(): TrainingExample[] {
  if (trainingCache) return trainingCache;
  trainingCache = loadFromDisk<TrainingExample>(TRAINING_PATH, TRAINING_BAK, 'training');
  return trainingCache;
}

export function getPendingApprovals(): ApprovalRequest[] {
  return getAllApprovals().filter(a => a.status === 'pending');
}

export function getRecentHistory(limit = 50): ApprovalRequest[] {
  return getAllApprovals()
    .filter(a => a.status !== 'pending')
    .sort((a, b) => (b.decidedAt || b.createdAt).localeCompare(a.decidedAt || a.createdAt))
    .slice(0, limit);
}

export function getApproval(id: string): ApprovalRequest | undefined {
  return getAllApprovals().find(a => a.id === id);
}

export function getApprovalsByAgent(agentId: string, limit = 20): ApprovalRequest[] {
  return getAllApprovals()
    .filter(a => a.agentId === agentId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}

export function getApprovalsByStatus(status: string): ApprovalRequest[] {
  if (status === 'pending') return getPendingApprovals();
  return getAllApprovals().filter(a => a.status === status);
}

export function getApprovalsByLevel(level: DecisionLevel): ApprovalRequest[] {
  return getAllApprovals().filter(a => a.level === level);
}

export function getRateCount(): number {
  const now = Date.now();
  rateCounter = rateCounter.filter(t => now - t.time < 3600000);
  return rateCounter.length;
}

export async function addApproval(approval: ApprovalRequest): Promise<ApprovalRequest | null> {
  await storeMutex.acquire();
  try {
    rateCounter.push({ time: Date.now() });
    const approvals = getAllApprovals();
    approvals.push(approval);
    while (approvals.length > MAX_HISTORY) approvals.shift();
    if (atomicWrite(STORE_PATH, STORE_TMP, STORE_BAK, approvals)) {
      approvalsCache = approvals;
      return approval;
    }
    return null;
  } finally {
    storeMutex.release();
  }
}

export async function updateApprovalStatus(
  id: string,
  status: ApprovalRequest['status'],
  founderNote?: string
): Promise<ApprovalRequest | null> {
  await storeMutex.acquire();
  try {
    const approvals = getAllApprovals();
    const idx = approvals.findIndex(a => a.id === id);
    if (idx === -1) return null;
    if (approvals[idx].status !== 'pending' && status !== 'undone') return null;

    approvals[idx] = {
      ...approvals[idx],
      status,
      decidedAt: status === 'undone' ? approvals[idx].decidedAt : new Date().toISOString(),
      founderNote: founderNote ?? approvals[idx].founderNote,
      undidAt: status === 'undone' ? new Date().toISOString() : approvals[idx].undidAt,
    };

    if (atomicWrite(STORE_PATH, STORE_TMP, STORE_BAK, approvals)) {
      approvalsCache = approvals;
      return approvals[idx];
    }
    return null;
  } finally {
    storeMutex.release();
  }
}

export async function storeEscalation(id: string): Promise<boolean> {
  await storeMutex.acquire();
  try {
    const approvals = getAllApprovals();
    const idx = approvals.findIndex(a => a.id === id);
    if (idx === -1) return false;
    approvals[idx] = {
      ...approvals[idx],
      escalationCount: approvals[idx].escalationCount + 1,
      lastEscalatedAt: new Date().toISOString(),
    };
    if (atomicWrite(STORE_PATH, STORE_TMP, STORE_BAK, approvals)) {
      approvalsCache = approvals;
      return true;
    }
    return false;
  } finally {
    storeMutex.release();
  }
}

export async function cancelApproval(id: string, reason?: string): Promise<boolean> {
  await storeMutex.acquire();
  try {
    const approvals = getAllApprovals();
    const idx = approvals.findIndex(a => a.id === id);
    if (idx === -1) return false;
    approvals.splice(idx, 1);
    if (atomicWrite(STORE_PATH, STORE_TMP, STORE_BAK, approvals)) {
      approvalsCache = approvals;
      return true;
    }
    return false;
  } finally {
    storeMutex.release();
  }
}

export async function recordTraining(example: TrainingExample): Promise<boolean> {
  await trainingMutex.acquire();
  try {
    const training = getAllTraining();
    training.push(example);
    while (training.length > 500) training.shift();
    if (atomicWrite(TRAINING_PATH, TRAINING_TMP, TRAINING_BAK, training)) {
      trainingCache = training;
      return true;
    }
    return false;
  } finally {
    trainingMutex.release();
  }
}

export function getTrainingExamples(limit = 100): TrainingExample[] {
  return getAllTraining()
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, limit);
}

export function getStats(): Record<string, unknown> {
  const all = getAllApprovals();
  const pending = all.filter(a => a.status === 'pending');
  const approved = all.filter(a => a.status === 'approved');
  const rejected = all.filter(a => a.status === 'rejected');
  const expired = all.filter(a => a.status === 'expired');
  const undone = all.filter(a => a.status === 'undone');

  const byLevel = { L1: 0, L2: 0, L3: 0 } as Record<string, number>;
  const byRisk = { low: 0, medium: 0, high: 0, critical: 0 } as Record<string, number>;
  const byCategory: Record<string, number> = {};

  for (const a of all) {
    byLevel[a.level] = (byLevel[a.level] || 0) + 1;
    byRisk[a.riskLevel] = (byRisk[a.riskLevel] || 0) + 1;
    byCategory[a.category] = (byCategory[a.category] || 0) + 1;
  }

  const totalDecisions = approved.length + rejected.length;
  const approvalRate = totalDecisions > 0 ? Math.round((approved.length / totalDecisions) * 100) : 0;
  const avgResponseTime = calculateAvgResponseTime(all);

  return {
    total: all.length,
    pending: pending.length,
    approved: approved.length,
    rejected: rejected.length,
    expired: expired.length,
    undone: undone.length,
    byLevel,
    byRisk,
    byCategory,
    approvalRate,
    avgResponseTimeMinutes: avgResponseTime,
    trainingExamples: getAllTraining().length,
    rateLimitPerHour: 10,
    currentRate: getRateCount(),
    historyCap: MAX_HISTORY,
  };
}

function calculateAvgResponseTime(approvals: ApprovalRequest[]): number {
  const decided = approvals.filter(a => a.decidedAt && a.status !== 'pending');
  if (decided.length === 0) return 0;
  const totalMs = decided.reduce((sum, a) => {
    return sum + (new Date(a.decidedAt!).getTime() - new Date(a.createdAt).getTime());
  }, 0);
  return Math.round(totalMs / decided.length / 60000);
}

export function getRecordCount(): { pending: number; total: number } {
  const all = getAllApprovals();
  return {
    pending: all.filter(a => a.status === 'pending').length,
    total: all.length,
  };
}

export function getActivityFeed(limit = 20): ApprovalRequest[] {
  return getAllApprovals()
    .filter(a => a.status !== 'pending')
    .sort((a, b) => (b.decidedAt || b.createdAt).localeCompare(a.decidedAt || a.createdAt))
    .slice(0, limit);
}
