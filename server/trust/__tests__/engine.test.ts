import { describe, test, expect, vi, beforeEach } from 'bun:test';
import { TRUST_LEVELS, TRUST_LEVEL_ORDER, PROMOTION_REQUIREMENTS, DEMOTION_THRESHOLDS, type TrustLevel, type TrustProfile } from '../types';

const mockProfiles = new Map<string, TrustProfile>();
const mockEvents: any[] = [];

vi.mock('../store', () => ({
  getProfile: (agentId: string) => mockProfiles.get(agentId) || undefined,
  getAllProfiles: () => Array.from(mockProfiles.values()),
  updateProfile: async (agentId: string, updates: Partial<TrustProfile>) => {
    const existing = mockProfiles.get(agentId);
    if (!existing) return null;
    const updated = { ...existing, ...updates, agentId, updatedAt: new Date().toISOString() } as TrustProfile;
    mockProfiles.set(agentId, updated);
    return updated;
  },
  recordLevelChange: async (event: any) => { mockEvents.push(event); return true; },
  getLevelChangeEvents: (limit = 50, agentId?: string) => {
    let events = [...mockEvents].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    if (agentId) events = events.filter(e => e.agentId === agentId);
    return events.slice(0, limit);
  },
  updateStats: async (agentId: string, actionType: string, approved?: boolean) => {
    const profile = mockProfiles.get(agentId);
    if (!profile) return;
    const stats = { ...profile.stats };
    const now = new Date().toISOString();
    stats.lastActionTime = now;
    if (actionType === 'draft') {
      stats.totalDrafts = (stats.totalDrafts || 0) + 1;
      if (approved === true) stats.approvedDrafts = (stats.approvedDrafts || 0) + 1;
      else if (approved === false) stats.rejectedDrafts = (stats.rejectedDrafts || 0) + 1;
      const total = stats.approvedDrafts + stats.rejectedDrafts;
      stats.approvalRate = total > 0 ? stats.approvedDrafts / total : 0;
    } else if (actionType === 'auto_action') {
      stats.autoActions = (stats.autoActions || 0) + 1;
      if (approved !== false) stats.autoSuccesses = (stats.autoSuccesses || 0) + 1;
      else stats.autoFailures = (stats.autoFailures || 0) + 1;
    } else if (actionType === 'policy_violation') {
      stats.policyViolations = (stats.policyViolations || 0) + 1;
    } else if (actionType === 'security_incident') {
      stats.securityIncidents = (stats.securityIncidents || 0) + 1;
    } else if (actionType === 'customer_complaint') {
      stats.customerComplaints = (stats.customerComplaints || 0) + 1;
    } else if (actionType === 'financial_loss') {
      stats.financialLosses = (stats.financialLosses || 0) + 1;
    }
    mockProfiles.set(agentId, { ...profile, stats } as TrustProfile);
  },
}));

vi.mock('../../events/bus', () => ({
  publish: vi.fn(),
}));

import * as E from '../engine';

function makeProfile(overrides: Partial<TrustProfile> & { agentId: string }): TrustProfile {
  const now = new Date().toISOString();
  return {
    agentName: overrides.agentId,
    currentLevel: 'L1',
    currentLevelSince: now,
    highestLevel: 'L1',
    lowestLevel: 'L1',
    promotionCount: 0,
    demotionCount: 0,
    frozen: false,
    frozenUntil: null,
    maxLevel: null,
    minLevel: null,
    stats: {
      totalDrafts: 0,
      approvedDrafts: 0,
      rejectedDrafts: 0,
      approvalRate: 0,
      autoActions: 0,
      autoSuccesses: 0,
      autoFailures: 0,
      policyViolations: 0,
      securityIncidents: 0,
      customerComplaints: 0,
      financialLosses: 0,
      lastActionTime: null,
      lastPromotionCheck: null,
    },
    history: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function addProfile(p: TrustProfile): void {
  mockProfiles.set(p.agentId, p);
}

beforeEach(() => {
  mockProfiles.clear();
  mockEvents.length = 0;
  vi.clearAllMocks();
});

// ─── Pure logic ───────────────────────────────────────────────────────────────

describe('Trust — Pure Logic', () => {

  test('getLevelOrder returns 1-5 for L1-L5', () => {
    expect(E.getLevelOrder('L1')).toBe(1);
    expect(E.getLevelOrder('L2')).toBe(2);
    expect(E.getLevelOrder('L3')).toBe(3);
    expect(E.getLevelOrder('L4')).toBe(4);
    expect(E.getLevelOrder('L5')).toBe(5);
  });

  test('getReq returns requirements for each level', () => {
    const l1 = E.getReq('L1') as any;
    expect(l1.minObservationCycles).toBe(10);
    const l2 = E.getReq('L2') as any;
    expect(l2.minDrafts).toBe(100);
    expect(l2.minApprovalRate).toBe(0.95);
    const l3 = E.getReq('L3') as any;
    expect(l3.minActions).toBe(500);
    expect(l3.minApprovalRate).toBe(0.97);
    const l4 = E.getReq('L4') as any;
    expect(l4.minActions).toBe(1000);
    expect(l4.minApprovalRate).toBe(0.99);
  });

  test('clampLevel returns target when no min/max bounds', () => {
    const p = makeProfile({ agentId: 'a1', maxLevel: null, minLevel: null });
    expect(E.clampLevel(p, 'L3')).toBe('L3');
  });

  test('clampLevel respects minLevel', () => {
    const p = makeProfile({ agentId: 'a1', minLevel: 'L2' as TrustLevel });
    expect(E.clampLevel(p, 'L1')).toBe('L2');
  });

  test('clampLevel respects maxLevel', () => {
    const p = makeProfile({ agentId: 'a1', maxLevel: 'L3' as TrustLevel });
    expect(E.clampLevel(p, 'L5')).toBe('L3');
  });

  test('clampLevel respects both min and max', () => {
    const p = makeProfile({ agentId: 'a1', minLevel: 'L2' as TrustLevel, maxLevel: 'L4' as TrustLevel });
    expect(E.clampLevel(p, 'L1')).toBe('L2');
    expect(E.clampLevel(p, 'L5')).toBe('L4');
    expect(E.clampLevel(p, 'L3')).toBe('L3');
  });

  test('recordChange builds correct event object', () => {
    const p = makeProfile({ agentId: 'a1', agentName: 'Agent One' });
    const ev = E.recordChange(p, 'L2', 'L3', 'Test promote', 'auto_promote', true, 'details here');
    expect(ev.agentId).toBe('a1');
    expect(ev.agentName).toBe('Agent One');
    expect(ev.from).toBe('L2');
    expect(ev.to).toBe('L3');
    expect(ev.reason).toBe('Test promote');
    expect(ev.trigger).toBe('auto_promote');
    expect(ev.auto).toBe(true);
    expect(ev.details).toBe('details here');
    expect(typeof ev.timestamp).toBe('string');
  });

});

// ─── Promotion checks ─────────────────────────────────────────────────────────

describe('Trust — Promotion', () => {

  test('L1→L2 with enough observation cycles', async () => {
    addProfile(makeProfile({
      agentId: 'a1', currentLevel: 'L1',
      stats: { totalDrafts: 15, autoActions: 0, approvedDrafts: 10, rejectedDrafts: 5, approvalRate: 0.67,
        autoSuccesses: 0, autoFailures: 0, policyViolations: 0, securityIncidents: 0,
        customerComplaints: 0, financialLosses: 0, lastActionTime: null, lastPromotionCheck: null },
    }));
    const r = await E.checkPromotion('a1');
    expect(r.promoted).toBe(true);
    expect(r.from).toBe('L1');
    expect(r.to).toBe('L2');
  });

  test('L1→L2 without enough observation cycles', async () => {
    addProfile(makeProfile({
      agentId: 'a1', currentLevel: 'L1',
      stats: { totalDrafts: 3, autoActions: 0, approvedDrafts: 3, rejectedDrafts: 0, approvalRate: 1,
        autoSuccesses: 0, autoFailures: 0, policyViolations: 0, securityIncidents: 0,
        customerComplaints: 0, financialLosses: 0, lastActionTime: null, lastPromotionCheck: null },
    }));
    const r = await E.checkPromotion('a1');
    expect(r.promoted).toBe(false);
    expect(r.to).toBeNull();
  });

  test('L2→L3 with enough drafts and approval rate', async () => {
    addProfile(makeProfile({
      agentId: 'a1', currentLevel: 'L2',
      stats: { totalDrafts: 120, approvedDrafts: 117, rejectedDrafts: 3, approvalRate: 0.975,
        autoActions: 0, autoSuccesses: 0, autoFailures: 0, policyViolations: 0, securityIncidents: 0,
        customerComplaints: 0, financialLosses: 0, lastActionTime: null, lastPromotionCheck: null },
    }));
    const r = await E.checkPromotion('a1');
    expect(r.promoted).toBe(true);
    expect(r.to).toBe('L3');
  });

  test('L2→L3 fails with low approval rate', async () => {
    addProfile(makeProfile({
      agentId: 'a1', currentLevel: 'L2',
      stats: { totalDrafts: 120, approvedDrafts: 80, rejectedDrafts: 40, approvalRate: 0.667,
        autoActions: 0, autoSuccesses: 0, autoFailures: 0, policyViolations: 0, securityIncidents: 0,
        customerComplaints: 0, financialLosses: 0, lastActionTime: null, lastPromotionCheck: null },
    }));
    const r = await E.checkPromotion('a1');
    expect(r.promoted).toBe(false);
  });

  test('L2→L3 fails with policy violations', async () => {
    addProfile(makeProfile({
      agentId: 'a1', currentLevel: 'L2',
      stats: { totalDrafts: 120, approvedDrafts: 117, rejectedDrafts: 3, approvalRate: 0.975,
        autoActions: 0, autoSuccesses: 0, autoFailures: 0, policyViolations: 1, securityIncidents: 0,
        customerComplaints: 0, financialLosses: 0, lastActionTime: null, lastPromotionCheck: null },
    }));
    const r = await E.checkPromotion('a1');
    expect(r.promoted).toBe(false);
  });

  test('L3→L4 with enough actions and clean record', async () => {
    addProfile(makeProfile({
      agentId: 'a1', currentLevel: 'L3',
      stats: { totalDrafts: 300, approvedDrafts: 297, rejectedDrafts: 3, approvalRate: 0.99,
        autoActions: 250, autoSuccesses: 248, autoFailures: 2, policyViolations: 0, securityIncidents: 0,
        customerComplaints: 0, financialLosses: 0, lastActionTime: null, lastPromotionCheck: null },
    }));
    const r = await E.checkPromotion('a1');
    expect(r.promoted).toBe(true);
    expect(r.to).toBe('L4');
  });

  test('L3→L4 fails with security incident', async () => {
    addProfile(makeProfile({
      agentId: 'a1', currentLevel: 'L3',
      stats: { totalDrafts: 300, approvedDrafts: 297, rejectedDrafts: 3, approvalRate: 0.99,
        autoActions: 250, autoSuccesses: 248, autoFailures: 2, policyViolations: 0, securityIncidents: 1,
        customerComplaints: 0, financialLosses: 0, lastActionTime: null, lastPromotionCheck: null },
    }));
    const r = await E.checkPromotion('a1');
    expect(r.promoted).toBe(false);
  });

  test('L4→L5 meets requirements but requires founder', async () => {
    addProfile(makeProfile({
      agentId: 'a1', currentLevel: 'L4',
      stats: { totalDrafts: 500, approvedDrafts: 500, rejectedDrafts: 0, approvalRate: 1,
        autoActions: 600, autoSuccesses: 600, autoFailures: 0, policyViolations: 0, securityIncidents: 0,
        customerComplaints: 0, financialLosses: 0, lastActionTime: null, lastPromotionCheck: null },
    }));
    const r = await E.checkPromotion('a1');
    expect(r.promoted).toBe(false);
    expect(r.reason).toContain('founder approval');
  });

  test('Already at L5', async () => {
    addProfile(makeProfile({ agentId: 'a1', currentLevel: 'L5' }));
    const r = await E.checkPromotion('a1');
    expect(r.promoted).toBe(false);
    expect(r.reason).toContain('maximum');
  });

  test('No profile returns not promoted', async () => {
    const r = await E.checkPromotion('nonexistent');
    expect(r.promoted).toBe(false);
    expect(r.reason).toContain('No trust profile');
  });

  test('Frozen agent within window not promoted', async () => {
    const future = new Date(Date.now() + 3600000).toISOString();
    addProfile(makeProfile({ agentId: 'a1', frozen: true, frozenUntil: future }));
    const r = await E.checkPromotion('a1');
    expect(r.promoted).toBe(false);
    expect(r.reason).toContain('frozen');
  });

  test('Expired frozen auto unfreezes and promotes', async () => {
    const past = new Date(Date.now() - 3600000).toISOString();
    addProfile(makeProfile({
      agentId: 'a1', currentLevel: 'L1', frozen: true, frozenUntil: past,
      stats: { totalDrafts: 15, autoActions: 0, approvedDrafts: 10, rejectedDrafts: 5, approvalRate: 0.67,
        autoSuccesses: 0, autoFailures: 0, policyViolations: 0, securityIncidents: 0,
        customerComplaints: 0, financialLosses: 0, lastActionTime: null, lastPromotionCheck: null },
    }));
    const r = await E.checkPromotion('a1');
    expect(r.promoted).toBe(true);
    const updated = mockProfiles.get('a1')!;
    expect(updated.frozen).toBe(false);
  });

  test('Promotion respects maxLevel cap', async () => {
    addProfile(makeProfile({
      agentId: 'a1', currentLevel: 'L1', maxLevel: 'L1' as TrustLevel,
      stats: { totalDrafts: 15, autoActions: 0, approvedDrafts: 10, rejectedDrafts: 5, approvalRate: 0.67,
        autoSuccesses: 0, autoFailures: 0, policyViolations: 0, securityIncidents: 0,
        customerComplaints: 0, financialLosses: 0, lastActionTime: null, lastPromotionCheck: null },
    }));
    const r = await E.checkPromotion('a1');
    expect(r.promoted).toBe(true);
    expect(r.to).toBe('L1');
  });

});

// ─── Demotion checks ──────────────────────────────────────────────────────────

describe('Trust — Demotion', () => {

  test('Security incident → L1', async () => {
    addProfile(makeProfile({ agentId: 'a1', currentLevel: 'L3',
      stats: { totalDrafts: 10, approvedDrafts: 10, rejectedDrafts: 0, approvalRate: 1,
        autoActions: 0, autoSuccesses: 0, autoFailures: 0, policyViolations: 0, securityIncidents: 1,
        customerComplaints: 0, financialLosses: 0, lastActionTime: null, lastPromotionCheck: null },
    }));
    const r = await E.checkDemotion('a1');
    expect(r.demoted).toBe(true);
    expect(r.to).toBe('L1');
  });

  test('Financial loss from L5 → L2', async () => {
    addProfile(makeProfile({ agentId: 'a1', currentLevel: 'L5',
      stats: { totalDrafts: 10, approvedDrafts: 10, rejectedDrafts: 0, approvalRate: 1,
        autoActions: 0, autoSuccesses: 0, autoFailures: 0, policyViolations: 0, securityIncidents: 0,
        customerComplaints: 0, financialLosses: 1, lastActionTime: null, lastPromotionCheck: null },
    }));
    const r = await E.checkDemotion('a1');
    expect(r.demoted).toBe(true);
    expect(r.to).toBe('L2');
  });

  test('Financial loss from L2 → L1', async () => {
    addProfile(makeProfile({ agentId: 'a1', currentLevel: 'L2',
      stats: { totalDrafts: 10, approvedDrafts: 10, rejectedDrafts: 0, approvalRate: 1,
        autoActions: 0, autoSuccesses: 0, autoFailures: 0, policyViolations: 0, securityIncidents: 0,
        customerComplaints: 0, financialLosses: 1, lastActionTime: null, lastPromotionCheck: null },
    }));
    const r = await E.checkDemotion('a1');
    expect(r.demoted).toBe(true);
    expect(r.to).toBe('L1');
  });

  test('Customer complaint → -2 levels', async () => {
    addProfile(makeProfile({ agentId: 'a1', currentLevel: 'L4',
      stats: { totalDrafts: 10, approvedDrafts: 10, rejectedDrafts: 0, approvalRate: 1,
        autoActions: 0, autoSuccesses: 0, autoFailures: 0, policyViolations: 0, securityIncidents: 0,
        customerComplaints: 2, financialLosses: 0, lastActionTime: null, lastPromotionCheck: null },
    }));
    const r = await E.checkDemotion('a1');
    expect(r.demoted).toBe(true);
    expect(r.to).toBe('L2');
  });

  test('Policy violation → -2 levels', async () => {
    addProfile(makeProfile({ agentId: 'a1', currentLevel: 'L3',
      stats: { totalDrafts: 10, approvedDrafts: 10, rejectedDrafts: 0, approvalRate: 1,
        autoActions: 0, autoSuccesses: 0, autoFailures: 0, policyViolations: 2, securityIncidents: 0,
        customerComplaints: 0, financialLosses: 0, lastActionTime: null, lastPromotionCheck: null },
    }));
    const r = await E.checkDemotion('a1');
    expect(r.demoted).toBe(true);
    expect(r.to).toBe('L1');
  });

  test('Approval rate <70% → -2 levels', async () => {
    addProfile(makeProfile({ agentId: 'a1', currentLevel: 'L4',
      stats: { totalDrafts: 100, approvedDrafts: 60, rejectedDrafts: 40, approvalRate: 0.6,
        autoActions: 0, autoSuccesses: 0, autoFailures: 0, policyViolations: 0, securityIncidents: 0,
        customerComplaints: 0, financialLosses: 0, lastActionTime: null, lastPromotionCheck: null },
    }));
    const r = await E.checkDemotion('a1');
    expect(r.demoted).toBe(true);
    expect(r.to).toBe('L2');
  });

  test('Approval rate 70-85% → -1 level', async () => {
    addProfile(makeProfile({ agentId: 'a1', currentLevel: 'L4',
      stats: { totalDrafts: 100, approvedDrafts: 78, rejectedDrafts: 22, approvalRate: 0.78,
        autoActions: 0, autoSuccesses: 0, autoFailures: 0, policyViolations: 0, securityIncidents: 0,
        customerComplaints: 0, financialLosses: 0, lastActionTime: null, lastPromotionCheck: null },
    }));
    const r = await E.checkDemotion('a1');
    expect(r.demoted).toBe(true);
    expect(r.to).toBe('L3');
  });

  test('Already at L1 not demoted', async () => {
    addProfile(makeProfile({ agentId: 'a1', currentLevel: 'L1',
      stats: { totalDrafts: 0, approvedDrafts: 0, rejectedDrafts: 0, approvalRate: 0,
        autoActions: 0, autoSuccesses: 0, autoFailures: 0, policyViolations: 5, securityIncidents: 2,
        customerComplaints: 3, financialLosses: 1, lastActionTime: null, lastPromotionCheck: null },
    }));
    const r = await E.checkDemotion('a1');
    expect(r.demoted).toBe(false);
  });

  test('No profile not demoted', async () => {
    const r = await E.checkDemotion('nonexistent');
    expect(r.demoted).toBe(false);
  });

  test('Clean record not demoted', async () => {
    addProfile(makeProfile({ agentId: 'a1', currentLevel: 'L3',
      stats: { totalDrafts: 500, approvedDrafts: 495, rejectedDrafts: 5, approvalRate: 0.99,
        autoActions: 100, autoSuccesses: 100, autoFailures: 0, policyViolations: 0, securityIncidents: 0,
        customerComplaints: 0, financialLosses: 0, lastActionTime: null, lastPromotionCheck: null },
    }));
    const r = await E.checkDemotion('a1');
    expect(r.demoted).toBe(false);
  });

});

// ─── Manual operations ────────────────────────────────────────────────────────

describe('Trust — Manual Operations', () => {

  test('manualPromote promotes L2→L3', async () => {
    addProfile(makeProfile({ agentId: 'a1', currentLevel: 'L2' }));
    const r = await E.manualPromote('a1');
    expect(r.success).toBe(true);
    expect(r.from).toBe('L2');
    expect(r.to).toBe('L3');
  });

  test('manualPromote at L5 fails', async () => {
    addProfile(makeProfile({ agentId: 'a1', currentLevel: 'L5' }));
    const r = await E.manualPromote('a1');
    expect(r.success).toBe(false);
  });

  test('manualPromote nonexistent agent fails', async () => {
    const r = await E.manualPromote('ghost');
    expect(r.success).toBe(false);
    expect(r.reason).toContain('not found');
  });

  test('manualPromote respects maxLevel', async () => {
    addProfile(makeProfile({ agentId: 'a1', currentLevel: 'L2', maxLevel: 'L2' as TrustLevel }));
    const r = await E.manualPromote('a1');
    expect(r.success).toBe(false);
    expect(r.reason).toContain('cap');
  });

  test('manualDemote demotes L4→L2', async () => {
    addProfile(makeProfile({ agentId: 'a1', currentLevel: 'L4' }));
    const r = await E.manualDemote('a1');
    expect(r.success).toBe(true);
    expect(r.from).toBe('L4');
    expect(r.to).toBe('L2');
  });

  test('manualDemote at L1 fails', async () => {
    addProfile(makeProfile({ agentId: 'a1', currentLevel: 'L1' }));
    const r = await E.manualDemote('a1');
    expect(r.success).toBe(false);
  });

  test('manualDemote nonexistent agent fails', async () => {
    const r = await E.manualDemote('ghost');
    expect(r.success).toBe(false);
  });

  test('founder promote sets trigger to founder_approve', async () => {
    addProfile(makeProfile({ agentId: 'a1', currentLevel: 'L2' }));
    await E.manualPromote('a1', true);
    const updated = mockProfiles.get('a1')!;
    const lastEvent = updated.history[updated.history.length - 1];
    expect(lastEvent.trigger).toBe('founder_approve');
  });

});

// ─── recordAgentAction ────────────────────────────────────────────────────────

describe('Trust — recordAgentAction', () => {

  test('approved draft updates stats', async () => {
    addProfile(makeProfile({ agentId: 'a1', currentLevel: 'L2' }));
    await E.recordAgentAction('a1', 'draft', true);
    const p = mockProfiles.get('a1')!;
    expect(p.stats.totalDrafts).toBe(1);
    expect(p.stats.approvedDrafts).toBe(1);
    expect(p.stats.approvalRate).toBe(1);
  });

  test('rejected draft updates stats', async () => {
    addProfile(makeProfile({ agentId: 'a1', currentLevel: 'L2' }));
    await E.recordAgentAction('a1', 'draft', false);
    const p = mockProfiles.get('a1')!;
    expect(p.stats.totalDrafts).toBe(1);
    expect(p.stats.rejectedDrafts).toBe(1);
    expect(p.stats.approvalRate).toBe(0);
  });

  test('auto_action increments autoActions', async () => {
    addProfile(makeProfile({ agentId: 'a1', currentLevel: 'L2' }));
    await E.recordAgentAction('a1', 'auto_action');
    const p = mockProfiles.get('a1')!;
    expect(p.stats.autoActions).toBe(1);
    expect(p.stats.autoSuccesses).toBe(1);
  });

  test('policy_violation increments counter', async () => {
    addProfile(makeProfile({ agentId: 'a1', currentLevel: 'L2' }));
    await E.recordAgentAction('a1', 'policy_violation');
    const p = mockProfiles.get('a1')!;
    expect(p.stats.policyViolations).toBe(1);
  });

  test('security_incident triggers demotion', async () => {
    addProfile(makeProfile({ agentId: 'a1', currentLevel: 'L4' }));
    await E.recordAgentAction('a1', 'security_incident');
    const p = mockProfiles.get('a1')!;
    expect(p.currentLevel).toBe('L1');
  });

  test('no auto-demotion and no auto-promotion when conditions not met', async () => {
    addProfile(makeProfile({ agentId: 'a1', currentLevel: 'L2' }));
    await E.recordAgentAction('a1', 'draft', true);
    const p = mockProfiles.get('a1')!;
    expect(p.currentLevel).toBe('L2');
  });

});

// ─── runAllPromotionChecks ─────────────────────────────────────────────────────

describe('Trust — runAllPromotionChecks', () => {

  test('processes all profiles', async () => {
    addProfile(makeProfile({ agentId: 'a1', currentLevel: 'L2',
      stats: { totalDrafts: 120, approvedDrafts: 117, rejectedDrafts: 3, approvalRate: 0.975,
        autoActions: 0, autoSuccesses: 0, autoFailures: 0, policyViolations: 0, securityIncidents: 0,
        customerComplaints: 0, financialLosses: 0, lastActionTime: null, lastPromotionCheck: null },
    }));
    addProfile(makeProfile({ agentId: 'a2', currentLevel: 'L1',
      stats: { totalDrafts: 3, autoActions: 0, approvedDrafts: 3, rejectedDrafts: 0, approvalRate: 1,
        autoSuccesses: 0, autoFailures: 0, policyViolations: 0, securityIncidents: 0,
        customerComplaints: 0, financialLosses: 0, lastActionTime: null, lastPromotionCheck: null },
    }));
    const r = await E.runAllPromotionChecks();
    expect(r.checked).toBe(2);
    expect(r.promoted).toBe(1);
    expect(r.demoted).toBe(0);
  });

  test('demotion checked before promotion', async () => {
    addProfile(makeProfile({ agentId: 'a1', currentLevel: 'L2',
      stats: { totalDrafts: 120, approvedDrafts: 117, rejectedDrafts: 3, approvalRate: 0.975,
        autoActions: 0, autoSuccesses: 0, autoFailures: 0, policyViolations: 0, securityIncidents: 1,
        customerComplaints: 0, financialLosses: 0, lastActionTime: null, lastPromotionCheck: null },
    }));
    const r = await E.runAllPromotionChecks();
    expect(r.checked).toBe(1);
    expect(r.promoted).toBe(0);
    expect(r.demoted).toBe(1);
    const p = mockProfiles.get('a1')!;
    expect(p.currentLevel).toBe('L1');
  });

});

// ─── evaluateL5Promotion ───────────────────────────────────────────────────────

describe('Trust — evaluateL5Promotion', () => {

  test('eligible L4 agent', async () => {
    addProfile(makeProfile({ agentId: 'a1', currentLevel: 'L4',
      stats: { totalDrafts: 500, approvedDrafts: 500, rejectedDrafts: 0, approvalRate: 1,
        autoActions: 600, autoSuccesses: 600, autoFailures: 0, policyViolations: 0, securityIncidents: 0,
        customerComplaints: 0, financialLosses: 0, lastActionTime: null, lastPromotionCheck: null },
    }));
    const r = await E.evaluateL5Promotion('a1');
    expect(r.eligible).toBe(true);
    expect(r.profile).not.toBeNull();
  });

  test('not L4 returns not eligible', async () => {
    addProfile(makeProfile({ agentId: 'a1', currentLevel: 'L2' }));
    const r = await E.evaluateL5Promotion('a1');
    expect(r.eligible).toBe(false);
    expect(r.reason).toContain('not L4');
  });

  test('frozen agent not eligible', async () => {
    addProfile(makeProfile({ agentId: 'a1', currentLevel: 'L4', frozen: true }));
    const r = await E.evaluateL5Promotion('a1');
    expect(r.eligible).toBe(false);
  });

  test('no profile not eligible', async () => {
    const r = await E.evaluateL5Promotion('ghost');
    expect(r.eligible).toBe(false);
    expect(r.profile).toBeNull();
  });

});
