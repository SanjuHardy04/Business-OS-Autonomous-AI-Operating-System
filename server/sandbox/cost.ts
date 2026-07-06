import { CostResult, nowISO } from './types';

const DEFAULT_MONTHLY_BUDGET = 500;
const DEFAULT_SAFETY_MARGIN = 0.95;

let monthlyBudget = DEFAULT_MONTHLY_BUDGET;
let spentThisMonth = 0;

export function setBudget(budget: number): void {
  monthlyBudget = Math.max(0, budget);
}

export function getBudget(): { monthly: number; spent: number; remaining: number } {
  return {
    monthly: monthlyBudget,
    spent: spentThisMonth,
    remaining: Math.max(0, monthlyBudget - spentThisMonth),
  };
}

export function recordSpend(amount: number): void {
  spentThisMonth += amount;
}

export function resetMonthlySpend(): void {
  spentThisMonth = 0;
}

export function evaluateCost(
  projectedMonthlyCost: number,
  _experimentBudget: number,
  safetyMargin?: number,
): CostResult {
  const margin = safetyMargin ?? DEFAULT_SAFETY_MARGIN;
  const remaining = Math.max(0, monthlyBudget - spentThisMonth);
  const maxAllowed = remaining * margin;
  const passed = projectedMonthlyCost <= maxAllowed;
  const marginPct = remaining > 0
    ? ((remaining - projectedMonthlyCost) / monthlyBudget) * 100
    : 0;

  return {
    passed,
    projectedMonthlyCost: Math.round(projectedMonthlyCost * 100) / 100,
    availableBudget: Math.round(remaining * 100) / 100,
    remainingAfter: Math.round(Math.max(0, remaining - projectedMonthlyCost) * 100) / 100,
    marginPct: Math.round(marginPct * 10) / 10,
    currency: 'USD',
    completedAt: nowISO(),
  };
}

export function estimateProjectedCost(
  simulationCost: number,
  sampleSize: number,
  expectedDailyRuns: number,
): number {
  if (sampleSize <= 0 || expectedDailyRuns <= 0) return 0;
  const costPerRun = simulationCost / Math.max(sampleSize, 1);
  const dailyCost = costPerRun * expectedDailyRuns;
  return Math.round(dailyCost * 30 * 100) / 100;
}

export function detectCostAnomaly(
  projectedCost: number,
  averageCost: number,
): { isAnomaly: boolean; ratio: number } {
  if (averageCost <= 0) return { isAnomaly: false, ratio: 0 };
  const ratio = projectedCost / averageCost;
  return {
    isAnomaly: ratio > 3,
    ratio: Math.round(ratio * 10) / 10,
  };
}

export function health(): { status: string; budget: number; spent: number; remaining: number } {
  return {
    status: 'healthy',
    budget: monthlyBudget,
    spent: spentThisMonth,
    remaining: Math.max(0, monthlyBudget - spentThisMonth),
  };
}
