import { describe, test, expect, beforeAll, vi } from 'bun:test';
import type { ClassificationRequest, ApprovalRequest } from '../types';

let recordedApprovals: ApprovalRequest[] = [];

vi.mock('../store', () => ({
  addApproval: async (a: ApprovalRequest) => { recordedApprovals.push(a); return a; },
  updateApprovalStatus: async (id: string, status: string) => {
    const a = recordedApprovals.find(a => a.id === id);
    if (a) {
      a.status = status as any;
      if (status === 'approved' || status === 'rejected') a.decidedAt = new Date().toISOString();
    }
    return a || null;
  },
  getApproval: (id: string) => recordedApprovals.find(a => a.id === id),
  getPendingApprovals: () => recordedApprovals.filter(a => a.status === 'pending'),
  cancelApproval: async (id: string) => { recordedApprovals = recordedApprovals.filter(a => a.id !== id); return true; },
  getRateCount: () => 0,
  getStats: () => ({}),
  getRecordCount: () => ({ pending: 0, total: 0 }),
  getActivityFeed: () => [],
  getRecentHistory: () => [],
  getApprovalsByAgent: () => [],
  getApprovalsByStatus: () => [],
  getApprovalsByLevel: () => [],
  storeEscalation: async () => true,
  recordTraining: async () => true,
  getAllApprovals: () => recordedApprovals,
}));

function classReq(overrides: Partial<ClassificationRequest> = {}): ClassificationRequest {
  return {
    agentId: 'a1', agentName: 'Agent-1', agentRole: 'worker', department: 'eng',
    action: 'say hello', description: '', category: undefined,
    amount: 0, resourceIds: [], contextFlags: {},
    isReversible: true, hasPreApprovedSOP: false, isDuringBusinessHours: true,
    ...overrides,
  };
}

describe('Approval — Classifier', () => {
  let C: typeof import('../classifier');

  beforeAll(async () => { C = await import('../classifier'); });

  test('L1 for read-only actions', () => {
    const r = C.classifyDecision(classReq({ action: 'read user data' }));
    expect(r.level).toBe('L1');
    expect(r.requiresApproval).toBe(false);
    expect(r.riskLevel).toBe('low');
  });

  test('L1 for SOP-backed actions', () => {
    const r = C.classifyDecision(classReq({ action: 'run template backup', hasPreApprovedSOP: true }));
    expect(r.level).toBe('L1');
    expect(r.requiresApproval).toBe(false);
  });

  test('L1 for L1 auto-pattern + reversible + no amount', () => {
    const r = C.classifyDecision(classReq({ action: 'generate draft report' }));
    expect(r.level).toBe('L1');
  });

  test('L1 for no risk patterns, no amount', () => {
    const r = C.classifyDecision(classReq({ action: 'say hello' }));
    expect(r.level).toBe('L1');
  });

  test('L2 for high-risk patterns (delete)', () => {
    const r = C.classifyDecision(classReq({ action: 'delete old logs' }));
    expect(r.level).toBe('L2');
    expect(r.requiresApproval).toBe(true);
  });

  test('L2 for amount >= 100', () => {
    const r = C.classifyDecision(classReq({ action: 'purchase credits', amount: 150 }));
    expect(r.level).toBe('L2');
  });

  test('L2 for customer-facing without SOP', () => {
    const r = C.classifyDecision(classReq({
      action: 'reply to customer complaint', contextFlags: { customerFacing: true },
    }));
    expect(r.level).toBe('L2');
  });

  test('L3 for critical patterns (drop table)', () => {
    const r = C.classifyDecision(classReq({ action: 'drop table users' }));
    expect(r.level).toBe('L3');
    expect(r.riskLevel).toBe('critical');
    expect(r.confidence).toBe(99);
  });

  test('L3 for amount >= 500', () => {
    const r = C.classifyDecision(classReq({ action: 'purchase enterprise license', amount: 500 }));
    expect(r.level).toBe('L3');
  });

  test('L3 for legal impact', () => {
    const r = C.classifyDecision(classReq({
      action: 'sign agreement', contextFlags: { legalImpact: true },
    }));
    expect(r.level).toBe('L3');
  });

  test('L3 for non-reversible security action', () => {
    const r = C.classifyDecision(classReq({
      action: 'block user', contextFlags: { securityAction: true }, isReversible: false,
    }));
    expect(r.level).toBe('L3');
  });

  test('after-hours escalation for L2', () => {
    const r = C.classifyDecision(classReq({
      action: 'delete old logs', isDuringBusinessHours: false,
    }));
    expect(r.level).toBe('L2');
    expect(r.reason).toContain('after-hours');
    expect(r.riskScore).toBeGreaterThan(45);
  });

  test('non-reversible escalation for L2', () => {
    const r = C.classifyDecision(classReq({
      action: 'delete old logs', isReversible: false,
    }));
    expect(r.level).toBe('L2');
    expect(r.reason).toContain('Non-reversible');
  });

  test('inferCategory returns spending for budget actions', () => {
    const r = C.classifyDecision(classReq({ action: 'increase budget by 200' }));
    expect(r.decisionCategory).toBe('spending');
  });

  test('inferCategory returns other for unknown', () => {
    const r = C.classifyDecision(classReq({ action: 'say hello' }));
    expect(r.decisionCategory).toBe('other');
  });
});

describe('Approval — Engine', () => {
  let E: typeof import('../engine');

  beforeAll(async () => {
    recordedApprovals = [];
    E = await import('../engine');
  });

  test('processDecision L1 returns requiresApproval false', async () => {
    const r = await E.processDecision(classReq({ action: 'read user data' }));
    expect(r.requiresApproval).toBe(false);
    expect(r.blocked).toBe(false);
    expect(r.approval).toBeNull();
  });

  test('processDecision L3 blocks', async () => {
    const r = await E.processDecision(classReq({ action: 'drop table users' }));
    expect(r.blocked).toBe(true);
    expect(r.requiresApproval).toBe(true);
  });

  test('processDecision L2 creates approval', async () => {
    const r = await E.processDecision(classReq({ action: 'delete old logs' }));
    expect(r.requiresApproval).toBe(true);
    expect(r.blocked).toBe(false);
    expect(r.approval).not.toBeNull();
    expect(r.approval!.status).toBe('pending');
  });

  test('handleFounderDecision approve', async () => {
    const r = await E.processDecision(classReq({ action: 'delete temp data' }));
    const result = await E.handleFounderDecision(r.approval!.id, 'approve');
    expect(result.success).toBe(true);
    const updated = recordedApprovals.find(a => a.id === r.approval!.id);
    expect(updated?.status).toBe('approved');
  });

  test('handleFounderDecision reject', async () => {
    const r = await E.processDecision(classReq({ action: 'archive old records' }));
    const result = await E.handleFounderDecision(r.approval!.id, 'reject');
    expect(result.success).toBe(true);
    const updated = recordedApprovals.find(a => a.id === r.approval!.id);
    expect(updated?.status).toBe('rejected');
  });

  test('handleUndo within window', async () => {
    const r = await E.processDecision(classReq({ action: 'delete temp cache', amount: 0 }));
    await E.handleFounderDecision(r.approval!.id, 'approve');
    const undo = await E.handleUndo(r.approval!.id);
    expect(undo.success).toBe(true);
  });

  test('handleUndo for nonexistent returns failure', async () => {
    const undo = await E.handleUndo('no-such-id');
    expect(undo.success).toBe(false);
  });
});

describe('Approval — Types', () => {
  let T: typeof import('../types');

  beforeAll(async () => { T = await import('../types'); });

  test('generateApprovalId has correct prefix', () => {
    expect(T.generateApprovalId()).toMatch(/^appr-/);
  });

  test('DECISION_CATEGORIES has 12 entries', () => {
    expect(T.DECISION_CATEGORIES.length).toBe(12);
  });
});
