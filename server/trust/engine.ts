import { logger } from '../observability/logger';
import {
  type TrustProfile, type TrustLevel, type LevelChangeEvent,
  TRUST_LEVELS, TRUST_LEVEL_ORDER, DEMOTION_THRESHOLDS, PROMOTION_REQUIREMENTS,
} from './types';
import {
  getProfile, getAllProfiles, updateProfile, recordLevelChange,
  getLevelChangeEvents, updateStats,
} from './store';
import { HOUR_MS } from '../constants';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('trust-engine', `[${ts}] [${level}] ${msg}${extraStr}`);
}

export function getLevelOrder(level: TrustLevel): number {
  return TRUST_LEVEL_ORDER[level];
}

export function getReq(level: TrustLevel): typeof PROMOTION_REQUIREMENTS[TrustLevel] {
  return PROMOTION_REQUIREMENTS[level];
}

export function clampLevel(profile: TrustProfile, target: TrustLevel): TrustLevel {
  const order = getLevelOrder(target);
  if (profile.minLevel && order < getLevelOrder(profile.minLevel)) return profile.minLevel;
  if (profile.maxLevel && order > getLevelOrder(profile.maxLevel)) return profile.maxLevel;
  return target;
}

export function recordChange(
  profile: TrustProfile, from: TrustLevel, to: TrustLevel,
  reason: string, trigger: LevelChangeEvent['trigger'], auto: boolean, details = ''
): LevelChangeEvent {
  return {
    agentId: profile.agentId,
    agentName: profile.agentName,
    from,
    to,
    reason,
    trigger,
    auto,
    details,
    timestamp: new Date().toISOString(),
  };
}

export async function checkPromotion(agentId: string): Promise<{ promoted: boolean; from: TrustLevel; to: TrustLevel | null; reason: string }> {
  const profile = getProfile(agentId);
  if (!profile) return { promoted: false, from: 'L1', to: null, reason: 'No trust profile found' };
  if (profile.frozen) {
    const frozenUntil = profile.frozenUntil ? new Date(profile.frozenUntil) : null;
    if (frozenUntil && frozenUntil > new Date()) return { promoted: false, from: profile.currentLevel, to: null, reason: 'Agent is frozen' };
    await updateProfile(agentId, { frozen: false, frozenUntil: null });
  }

  const current = profile.currentLevel;
  const currentOrder = getLevelOrder(current);
  if (currentOrder >= 5) return { promoted: false, from: current, to: null, reason: 'Already at maximum level' };

  const req = PROMOTION_REQUIREMENTS[current];
  const stats = profile.stats;

  if (current === 'L1') {
    const r = req as typeof PROMOTION_REQUIREMENTS['L1'];
    if (stats.totalDrafts + stats.autoActions >= r.minObservationCycles) {
      const target = clampLevel(profile, 'L2');
      await executePromotion(profile, current, target, 'auto_promote', `Completed ${r.minObservationCycles}+ observation cycles`);
      return { promoted: true, from: current, to: target, reason: 'Completed observation cycles' };
    }
    return { promoted: false, from: current, to: null, reason: `Need ${r.minObservationCycles} observation cycles` };
  }

  if (current === 'L2') {
    const r = req as typeof PROMOTION_REQUIREMENTS['L2'];
    if (stats.totalDrafts >= r.minDrafts && stats.approvalRate >= r.minApprovalRate && stats.policyViolations === 0) {
      const target = clampLevel(profile, 'L3');
      await executePromotion(profile, current, target, 'auto_promote', `${stats.totalDrafts} drafts with ${(stats.approvalRate * 100).toFixed(0)}% approval rate`);
      return { promoted: true, from: current, to: target, reason: 'Met draft quality requirements' };
    }
    return { promoted: false, from: current, to: null, reason: `Need ${r.minDrafts} drafts with ≥${(r.minApprovalRate * 100).toFixed(0)}% approval` };
  }

  if (current === 'L3') {
    const r = req as typeof PROMOTION_REQUIREMENTS['L3'];
    const totalActions = stats.autoActions + stats.totalDrafts;
    if (totalActions >= r.minActions && stats.approvalRate >= r.minApprovalRate && stats.policyViolations === 0 && stats.securityIncidents === 0 && stats.customerComplaints === 0) {
      const target = clampLevel(profile, 'L4');
      await executePromotion(profile, current, target, 'auto_promote', `${totalActions} actions with ${(stats.approvalRate * 100).toFixed(0)}% approval rate`);
      return { promoted: true, from: current, to: target, reason: 'Met low-risk autonomy requirements' };
    }
    return { promoted: false, from: current, to: null, reason: `Need ${r.minActions} actions with ≥${(r.minApprovalRate * 100).toFixed(0)}% approval` };
  }

  if (current === 'L4') {
    const r = req as typeof PROMOTION_REQUIREMENTS['L4'];
    const totalActions = stats.autoActions + stats.totalDrafts;
    if (totalActions >= r.minActions && stats.approvalRate >= r.minApprovalRate && stats.policyViolations === 0 && stats.securityIncidents === 0 && stats.customerComplaints === 0 && stats.financialLosses === 0) {
      return { promoted: false, from: current, to: null, reason: 'L4→L5 requires founder approval. Submitting to approval system...' };
    }
    return { promoted: false, from: current, to: null, reason: `Need ${r.minActions} actions with ≥${(r.minApprovalRate * 100).toFixed(0)}% approval, zero incidents` };
  }

  return { promoted: false, from: current, to: null, reason: 'Unknown level' };
}

async function executePromotion(profile: TrustProfile, from: TrustLevel, to: TrustLevel, trigger: LevelChangeEvent['trigger'], details: string): Promise<void> {
  const now = new Date().toISOString();
  const event = recordChange(profile, from, to, `Promoted ${from}→${to}`, trigger, true, details);
  await Promise.all([
    updateProfile(profile.agentId, {
      currentLevel: to,
      currentLevelSince: now,
      highestLevel: (getLevelOrder(to) > getLevelOrder(profile.highestLevel)) ? to : profile.highestLevel,
      promotionCount: profile.promotionCount + 1,
      stats: { ...profile.stats, lastActionTime: now, lastPromotionCheck: now },
      history: [...profile.history.slice(-99), event],
      updatedAt: now,
    } as any),
    recordLevelChange(event),
    publishLevelChangeEvent(event),
  ]);
  log('INFO', `${profile.agentName} promoted ${from}→${to}`, { trigger, details });
}

async function executeDemotion(profile: TrustProfile, from: TrustLevel, to: TrustLevel, trigger: LevelChangeEvent['trigger'], details: string): Promise<void> {
  const now = new Date().toISOString();
  const event = recordChange(profile, from, to, `Demoted ${from}→${to}`, trigger, true, details);
  await Promise.all([
    updateProfile(profile.agentId, {
      currentLevel: to,
      currentLevelSince: now,
      lowestLevel: (getLevelOrder(to) < getLevelOrder(profile.lowestLevel)) ? to : profile.lowestLevel,
      demotionCount: profile.demotionCount + 1,
      stats: { ...profile.stats, lastActionTime: now, lastPromotionCheck: now },
      history: [...profile.history.slice(-99), event],
      updatedAt: now,
    } as any),
    recordLevelChange(event),
    publishLevelChangeEvent(event),
  ]);
  log('WARN', `${profile.agentName} demoted ${from}→${to}`, { trigger, details });
}

export async function checkDemotion(agentId: string): Promise<{ demoted: boolean; from: TrustLevel; to: TrustLevel | null; reason: string }> {
  const profile = getProfile(agentId);
  if (!profile) return { demoted: false, from: 'L1', to: null, reason: 'No trust profile' };
  if (profile.frozen) return { demoted: false, from: profile.currentLevel, to: null, reason: 'Frozen' };

  const current = profile.currentLevel;
  const currentOrder = getLevelOrder(current);
  const currentIdx = TRUST_LEVELS.indexOf(current);
  if (currentOrder <= 1) return { demoted: false, from: current, to: null, reason: 'Already at minimum level' };
  const stats = profile.stats;
  let demoteTo: TrustLevel | null = null;
  let reason = '';
  let trigger: LevelChangeEvent['trigger'] = 'auto_demote';

  const D = DEMOTION_THRESHOLDS;

  if (stats.securityIncidents > D.maxSecurityIncidents) {
    demoteTo = 'L1';
    reason = `Security incident detected (${stats.securityIncidents}) — instant L1 demotion`;
  } else if (stats.financialLosses > D.maxFinancialLosses) {
    demoteTo = currentOrder > 2 ? 'L2' : 'L1';
    reason = `Financial loss detected — demoting`;
  } else if (stats.customerComplaints > D.maxCustomerComplaints) {
    demoteTo = TRUST_LEVELS[Math.max(0, currentIdx - 2)] as TrustLevel;
    reason = `Customer complaint received — demoting ${current}→${demoteTo}`;
  } else if (stats.policyViolations > D.maxPolicyViolationsBlock) {
    demoteTo = TRUST_LEVELS[Math.max(0, currentIdx - 2)] as TrustLevel;
    reason = `Policy violation (block level) — demoting ${current}→${demoteTo}`;
  } else if (stats.approvalRate > 0 && stats.approvalRate < D.approvalRateDrop2) {
    demoteTo = TRUST_LEVELS[Math.max(0, currentIdx - 2)] as TrustLevel;
    reason = `Approval rate ${(stats.approvalRate * 100).toFixed(0)}% — below 70% threshold`;
  } else if (stats.approvalRate > 0 && stats.approvalRate < D.approvalRateDrop1) {
    demoteTo = TRUST_LEVELS[Math.max(0, currentIdx - 1)] as TrustLevel;
    reason = `Approval rate ${(stats.approvalRate * 100).toFixed(0)}% — below 85% threshold`;
  }

  if (demoteTo && getLevelOrder(demoteTo) < currentOrder) {
    const clamped = clampLevel(profile, demoteTo);
    if (getLevelOrder(clamped) < currentOrder) {
      await executeDemotion(profile, current, clamped, trigger, reason);
      return { demoted: true, from: current, to: clamped, reason };

    }
  }

  const recentEvents = getLevelChangeEvents(100, agentId);
  const weekAgo = new Date(Date.now() - D.demotionWindowHours * HOUR_MS).toISOString();
  const recentDemotions = recentEvents.filter(e => e.timestamp >= weekAgo && (e.trigger === 'auto_demote' || e.trigger === 'manual_demote'));
  if (recentDemotions.length >= D.maxDemotionsInWindow) {
    const lockUntil = new Date(Date.now() + D.lockHoursAfterYoYo * HOUR_MS).toISOString();
    await executeDemotion(profile, current, 'L1', 'yoyo_lock', `${recentDemotions.length} demotions in 7 days — locking at L1 for 24h`);
    await updateProfile(agentId, { frozen: true, frozenUntil: lockUntil } as any);
    return { demoted: true, from: current, to: 'L1', reason: `Yo-yo pattern detected — locked at L1 for 24h` };
  }

  return { demoted: false, from: current, to: null, reason: 'No demotion trigger' };
}

export async function manualPromote(agentId: string, byFounder?: boolean): Promise<{ success: boolean; from: TrustLevel; to: TrustLevel | null; reason: string }> {
  const profile = getProfile(agentId);
  if (!profile) return { success: false, from: 'L1', to: null, reason: 'Agent not found' };
  const current = profile.currentLevel;
  const currentOrder = getLevelOrder(current);
  if (currentOrder >= 5) return { success: false, from: current, to: null, reason: 'Already at maximum level' };

  const nextLevel = TRUST_LEVELS[currentOrder] as TrustLevel;
  const clamped = clampLevel(profile, nextLevel);
  if (getLevelOrder(clamped) <= currentOrder) return { success: false, from: current, to: null, reason: 'Max level cap reached' };

  const now = new Date().toISOString();
  const event = recordChange(profile, current, clamped, `Manual ${current}→${clamped}`, byFounder ? 'founder_approve' : 'manual_promote', false, 'Manual override by founder');
  await Promise.all([
    updateProfile(agentId, {
      currentLevel: clamped, currentLevelSince: now,
      highestLevel: (getLevelOrder(clamped) > getLevelOrder(profile.highestLevel)) ? clamped : profile.highestLevel,
      promotionCount: profile.promotionCount + 1,
      history: [...profile.history.slice(-99), event],
      updatedAt: now,
    } as any),
    recordLevelChange(event),
    publishLevelChangeEvent(event),
  ]);
  return { success: true, from: current, to: clamped, reason: `Manually promoted ${current}→${clamped}` };
}

export async function manualDemote(agentId: string): Promise<{ success: boolean; from: TrustLevel; to: TrustLevel | null; reason: string }> {
  const profile = getProfile(agentId);
  if (!profile) return { success: false, from: 'L1', to: null, reason: 'Agent not found' };
  const current = profile.currentLevel;
  const currentOrder = getLevelOrder(current);
  const currentIdx = TRUST_LEVELS.indexOf(current);
  if (currentOrder <= 1) return { success: false, from: current, to: null, reason: 'Already at minimum level' };

  const prevLevel = TRUST_LEVELS[Math.max(0, currentIdx - 2)] as TrustLevel;
  const clamped = clampLevel(profile, prevLevel);
  if (getLevelOrder(clamped) >= currentOrder) return { success: false, from: current, to: null, reason: 'Min level cap reached' };

  const now = new Date().toISOString();
  const event = recordChange(profile, current, clamped, `Manual ${current}→${clamped}`, 'manual_demote', false, 'Manual demotion by founder');
  await Promise.all([
    updateProfile(agentId, {
      currentLevel: clamped, currentLevelSince: now,
      lowestLevel: (getLevelOrder(clamped) < getLevelOrder(profile.lowestLevel)) ? clamped : profile.lowestLevel,
      demotionCount: profile.demotionCount + 1,
      history: [...profile.history.slice(-99), event],
      updatedAt: now,
    } as any),
    recordLevelChange(event),
    publishLevelChangeEvent(event),
  ]);
  return { success: true, from: current, to: clamped, reason: `Manually demoted ${current}→${clamped}` };
}

export async function recordAgentAction(agentId: string, actionType: string, approved?: boolean, details?: string): Promise<void> {
  await updateStats(agentId, actionType, approved);
  const demotion = await checkDemotion(agentId);
  if (demotion.demoted) {
    log('WARN', `Auto-demotion triggered: ${agentId} ${demotion.from}→${demotion.to}`, { reason: demotion.reason });
    return;
  }
  const promotion = await checkPromotion(agentId);
  if (promotion.promoted) {
    log('INFO', `Auto-promotion triggered: ${agentId} ${promotion.from}→${promotion.to}`, { reason: promotion.reason });
  }
}

export async function runAllPromotionChecks(): Promise<{ checked: number; promoted: number; demoted: number }> {
  const profiles = getAllProfiles();
  let promoted = 0;
  let demoted = 0;
  for (const p of profiles) {
    const demotion = await checkDemotion(p.agentId);
    if (demotion.demoted) { demoted++; continue; }
    const promotion = await checkPromotion(p.agentId);
    if (promotion.promoted) promoted++;
  }
  return { checked: profiles.length, promoted, demoted };
}

export async function evaluateL5Promotion(agentId: string): Promise<{ eligible: boolean; profile: TrustProfile | null; reason: string }> {
  const profile = getProfile(agentId);
  if (!profile) return { eligible: false, profile: null, reason: 'No trust profile' };
  if (profile.currentLevel !== 'L4') return { eligible: false, profile, reason: `Agent is at ${profile.currentLevel}, not L4` };
  if (profile.frozen) return { eligible: false, profile, reason: 'Agent is frozen' };

  const stats = profile.stats;
  const totalActions = stats.autoActions + stats.totalDrafts;
  const req = PROMOTION_REQUIREMENTS['L4'];

  if (totalActions < req.minActions) return { eligible: false, profile, reason: `Need ${req.minActions} actions, has ${totalActions}` };
  if (stats.approvalRate < req.minApprovalRate) return { eligible: false, profile, reason: `Approval rate ${(stats.approvalRate * 100).toFixed(0)}% below ${(req.minApprovalRate * 100).toFixed(0)}%` };
  if (stats.policyViolations > 0) return { eligible: false, profile, reason: `${stats.policyViolations} policy violations` };
  if (stats.securityIncidents > 0) return { eligible: false, profile, reason: `${stats.securityIncidents} security incidents` };
  if (stats.customerComplaints > 0) return { eligible: false, profile, reason: `${stats.customerComplaints} customer complaints` };
  if (stats.financialLosses > 0) return { eligible: false, profile, reason: `${stats.financialLosses} financial losses` };

  return { eligible: true, profile, reason: 'All criteria met. Founder approval required.' };
}

import { publish } from '../events/bus';

async function publishLevelChangeEvent(event: LevelChangeEvent): Promise<void> {
  try {
    await publish({
      type: 'agent.level_changed',
      source: 'trust-engine',
      payload: event as unknown as Record<string, unknown>,
      depth: 0,
      idempotencyKey: `trust-level-${event.agentId}-${event.timestamp}`,
    });
  } catch (err) {
    log('ERROR', `Failed to publish level change event`, { error: err instanceof Error ? err.message : 'Unknown' });
  }
}
