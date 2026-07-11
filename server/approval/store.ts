import { logger } from '../observability/logger';
import { BaseFileStore } from '../lib/BaseFileStore';
import {
  ApprovalRequest, TrainingExample,
  APPROVAL_STORE_FILE, APPROVAL_TRAINING_FILE,
  MAX_HISTORY, DecisionLevel,
} from './types';
import { HOUR_MS, MINUTE_MS } from '../constants';

function storeLog(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('approval-store', `[${ts}] [${level}] ${msg}${extraStr}`);
}

class ApprovalsFileStore extends BaseFileStore<ApprovalRequest[]> {
  constructor() { super({ domain: 'APPROVAL-STORE', fileName: APPROVAL_STORE_FILE }); }
  protected createDefault(): ApprovalRequest[] { return []; }
  getAll(): ApprovalRequest[] { return this.getRaw() ?? []; }
}

class TrainingFileStore extends BaseFileStore<TrainingExample[]> {
  constructor() { super({ domain: 'APPROVAL-STORE', fileName: APPROVAL_TRAINING_FILE }); }
  protected createDefault(): TrainingExample[] { return []; }
  getAll(): TrainingExample[] { return this.getRaw() ?? []; }
}

const approvalsFile = new ApprovalsFileStore();
const trainingFile = new TrainingFileStore();

let rateCounter: { time: number }[] = [];

function getAllApprovals(): ApprovalRequest[] {
  return approvalsFile.getAll();
}

function getAllTraining(): TrainingExample[] {
  return trainingFile.getAll();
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
  rateCounter = rateCounter.filter(t => now - t.time < HOUR_MS);
  return rateCounter.length;
}

export async function addApproval(approval: ApprovalRequest): Promise<ApprovalRequest | null> {
  rateCounter.push({ time: Date.now() });
  const approvals = getAllApprovals();
  approvals.push(approval);
  while (approvals.length > MAX_HISTORY) approvals.shift();
  if (await approvalsFile.doWriteWithMutex(approvals)) {
    return approval;
  }
  return null;
}

export async function updateApprovalStatus(
  id: string,
  status: ApprovalRequest['status'],
  founderNote?: string
): Promise<ApprovalRequest | null> {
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

  if (await approvalsFile.doWriteWithMutex(approvals)) {
    return approvals[idx];
  }
  return null;
}

export async function storeEscalation(id: string): Promise<boolean> {
  const approvals = getAllApprovals();
  const idx = approvals.findIndex(a => a.id === id);
  if (idx === -1) return false;
  approvals[idx] = {
    ...approvals[idx],
    escalationCount: approvals[idx].escalationCount + 1,
    lastEscalatedAt: new Date().toISOString(),
  };
  if (await approvalsFile.doWriteWithMutex(approvals)) {
    return true;
  }
  return false;
}

export async function cancelApproval(id: string, reason?: string): Promise<boolean> {
  const approvals = getAllApprovals();
  const idx = approvals.findIndex(a => a.id === id);
  if (idx === -1) return false;
  approvals.splice(idx, 1);
  return approvalsFile.doWriteWithMutex(approvals);
}

export async function recordTraining(example: TrainingExample): Promise<boolean> {
  const training = getAllTraining();
  training.push(example);
  while (training.length > 500) training.shift();
  return trainingFile.doWriteWithMutex(training);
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
  return Math.round(totalMs / decided.length / MINUTE_MS);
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
