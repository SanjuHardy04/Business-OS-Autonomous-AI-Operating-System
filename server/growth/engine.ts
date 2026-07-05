import { getState, addSnapshot, updateState } from './store';
import type { ValuationSnapshot } from './types';
import { MILESTONE_CONFIG } from './types';

export function calculateValuation(arr: number, multiple: number): number {
  return Math.round(arr * multiple);
}

export function calculateMultiple(config: typeof getState extends () => infer S ? S extends { config: infer C } ? C : never : never): number {
  const state = getState();
  const formula = state.config.valuationFormula;
  let mult = formula.baseMultiple;

  if (formula.adjustForGrowth && state.snapshots.length >= 2) {
    const recent = state.snapshots.slice(-3);
    if (recent.length >= 2) {
      const growthRate = recent[recent.length - 1].growthRate;
      if (growthRate > 50) mult += 4;
      else if (growthRate > 30) mult += 2;
      else if (growthRate > 15) mult += 1;
      else if (growthRate < 5) mult -= 2;
    }
  }

  if (formula.adjustForRetention && state.snapshots.length > 0) {
    const retention = state.snapshots[state.snapshots.length - 1].retention;
    if (retention > 95) mult += 2;
    else if (retention > 85) mult += 1;
    else if (retention < 70) mult -= 1;
  }

  if (formula.adjustForMargin && state.snapshots.length > 0) {
    const margin = state.snapshots[state.snapshots.length - 1].grossMargin;
    if (margin > 80) mult += 2;
    else if (margin > 60) mult += 1;
    else if (margin < 40) mult -= 1;
  }

  return Math.max(1, Math.min(50, mult));
}

export function getBestMilestone(arr: number): string {
  const levels = Object.entries(MILESTONE_CONFIG).sort((a, b) => b[1].revenueTarget - a[1].revenueTarget);
  for (const [level, config] of levels) {
    if (arr >= config.revenueTarget) return level;
  }
  return 'seed';
}

export function calculateProgress(arr: number, targetValuation: number): number {
  if (targetValuation <= 0) return 0;
  return Math.min(100, Math.round((arr / targetValuation) * 100));
}

export async function computeValuationSnapshot(
  arr: number, mrr: number, growthRate: number,
  retention: number, grossMargin: number, concentration: number
): Promise<ValuationSnapshot> {
  const state = getState();
  const multiple = calculateMultiple(state.config);
  const valuation = calculateValuation(arr, multiple);
  const milestone = getBestMilestone(arr);
  const progress = calculateProgress(valuation, state.config.targetValuation);

  const snapshot: ValuationSnapshot = {
    timestamp: new Date().toISOString(),
    arr, mrr, multiple, valuation, growthRate,
    retention, grossMargin, concentration, milestone,
  };

  addSnapshot(snapshot);
  updateState({ currentValuation: valuation, currentMultiple: multiple, progressPercent: progress });
  return snapshot;
}

export function generateNextAction(state: ReturnType<typeof getState>): string {
  const { config, currentValuation, milestones } = state;
  const progress = (currentValuation / config.targetValuation) * 100;

  if (currentValuation === 0) return 'Setup your product pricing and start tracking MRR to begin valuation calculation.';

  const nextMilestone = milestones.find(m => m.status === 'next');
  if (!nextMilestone) return 'All milestones completed! Prepare for IPO.';

  const gap = nextMilestone.revenueTarget - (state.snapshots[state.snapshots.length - 1]?.arr ?? 0);
  if (gap <= 0) return `You've hit the revenue target for "${nextMilestone.name}". Mark it complete and unlock the next milestone.`;

  if (progress < 1) return `Focus on product-market fit. Current valuation is ${(progress).toFixed(1)}% of target. Need to grow revenue.`;
  if (progress < 10) return `Early stage. Double down on content marketing and influencer campaigns. ${nextMilestone.name} needs $${(gap / 1000).toFixed(0)}K more ARR.`;
  if (progress < 50) return `Growth stage. Scale paid acquisition and expand to new markets. ${nextMilestone.name} needs $${(gap / 1000).toFixed(0)}K more ARR.`;
  return `Scale stage. Optimize unit economics and prepare for Series ${nextMilestone.level.toUpperCase()}. Gap: $${(gap / 1000).toFixed(0)}K ARR.`;
}
