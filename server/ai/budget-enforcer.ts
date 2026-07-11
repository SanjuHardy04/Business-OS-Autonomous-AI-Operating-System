import { costManager } from './cost-manager';

const DEFAULT_AGENT_DAILY_BUDGET = 25;

export interface BudgetConfig {
  monthlyLimit: number;
  softCapPercent: number;
  hardCapPercent: number;
  safetyMarginPercent: number;
  perAgentDailyMultiplier: number;
  dailySpikeThreshold: number;
  hourlyThrottleEnabled: boolean;
  adminOverride: boolean;
}

export interface BudgetCheckResult {
  allowed: boolean;
  reason?: string;
  warnings: string[];
  currentSpend: number;
  remainingBudget: number;
  spendPercent: number;
}

export const DEFAULT_BUDGET_CONFIG: BudgetConfig = {
  monthlyLimit: 500,
  softCapPercent: 80,
  hardCapPercent: 100,
  safetyMarginPercent: 5,
  perAgentDailyMultiplier: 2,
  dailySpikeThreshold: 3,
  hourlyThrottleEnabled: false,
  adminOverride: false,
};

let config: BudgetConfig = { ...DEFAULT_BUDGET_CONFIG };

function getPeriodStart(): number {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1).getTime();
}

function getPeriodEnd(): number {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();
}

function getDayStart(): number {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
}

function getHourStart(): number {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours()).getTime();
}

function getDaysInMonth(): number {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
}

export function checkBudget(agentId: string): BudgetCheckResult {
  const periodStart = getPeriodStart();
  const dayStart = getDayStart();
  const hourStart = getHourStart();
  const daysInMonth = getDaysInMonth();

  const currentSpend = costManager.getSpendSince(periodStart);
  const agentTodaySpend = costManager.getSpendByAgentSince(agentId, dayStart);
  const currentHourSpend = costManager.getSpendSince(hourStart);

  const hardCapAmount = (config.monthlyLimit * config.hardCapPercent) / 100;
  const safetyCapAmount = hardCapAmount * (1 - config.safetyMarginPercent / 100);
  const softCapAmount = (config.monthlyLimit * config.softCapPercent) / 100;
  const expectedDaily = config.monthlyLimit / daysInMonth;
  const expectedHourly = expectedDaily / 24;

  const warnings: string[] = [];

  // Soft cap warning
  if (currentSpend >= softCapAmount && currentSpend < hardCapAmount) {
    warnings.push(`Soft cap reached: $${currentSpend.toFixed(2)} of $${config.monthlyLimit} (${Math.round(currentSpend / config.monthlyLimit * 100)}%)`);
  }

  // Daily spike warning
  const todaySpend = costManager.getSpendSince(dayStart);
  if (currentHourSpend > expectedHourly * config.dailySpikeThreshold && currentSpend < softCapAmount) {
    warnings.push(`Daily spike detected: $${todaySpend.toFixed(2)} today, expected $${expectedDaily.toFixed(2)} (current hour $${currentHourSpend.toFixed(2)} vs expected hourly $${expectedHourly.toFixed(2)})`);
  }

  // Admin override bypasses hard cap
  if (config.adminOverride) {
    return { allowed: true, warnings, currentSpend, remainingBudget: hardCapAmount - currentSpend, spendPercent: Math.round(currentSpend / config.monthlyLimit * 100) };
  }

  // Hard cap check (with safety margin)
  if (currentSpend >= safetyCapAmount) {
    const isHard = currentSpend >= hardCapAmount;
    return {
      allowed: false,
      reason: isHard
        ? `Budget exhausted: $${currentSpend.toFixed(2)} of $${config.monthlyLimit}`
        : `Approaching hard cap: $${currentSpend.toFixed(2)} of $${config.monthlyLimit} (${Math.round(currentSpend / config.monthlyLimit * 100)}%)`,
      warnings,
      currentSpend,
      remainingBudget: Math.max(0, hardCapAmount - currentSpend),
      spendPercent: Math.round(currentSpend / config.monthlyLimit * 100),
    };
  }

  // Per-agent daily cap
  const agentDailyBudget = DEFAULT_AGENT_DAILY_BUDGET * config.perAgentDailyMultiplier;
  if (agentTodaySpend >= agentDailyBudget) {
    return {
      allowed: false,
      reason: `Agent "${agentId}" daily spend $${agentTodaySpend.toFixed(2)} exceeds cap of $${agentDailyBudget.toFixed(2)}`,
      warnings,
      currentSpend,
      remainingBudget: Math.max(0, hardCapAmount - currentSpend),
      spendPercent: Math.round(currentSpend / config.monthlyLimit * 100),
    };
  }

  // Hourly throttle
  if (config.hourlyThrottleEnabled && currentHourSpend >= expectedHourly) {
    return {
      allowed: false,
      reason: `Hourly spend $${currentHourSpend.toFixed(2)} exceeds throttle of $${expectedHourly.toFixed(2)}/hour`,
      warnings,
      currentSpend,
      remainingBudget: Math.max(0, hardCapAmount - currentSpend),
      spendPercent: Math.round(currentSpend / config.monthlyLimit * 100),
    };
  }

  return {
    allowed: true,
    warnings,
    currentSpend,
    remainingBudget: Math.max(0, hardCapAmount - currentSpend),
    spendPercent: Math.round(currentSpend / config.monthlyLimit * 100),
  };
}

export function getBudgetConfig(): BudgetConfig {
  return { ...config };
}

export function setBudgetConfig(cfg: Partial<BudgetConfig>) {
  config = { ...config, ...cfg };
}

export function resetBudget() {
  config = { ...DEFAULT_BUDGET_CONFIG };
}

export function getBudgetStatus() {
  const periodStart = getPeriodStart();
  const daysInMonth = getDaysInMonth();
  const currentSpend = costManager.getSpendSince(periodStart);
  const hardCapAmount = (config.monthlyLimit * config.hardCapPercent) / 100;

  return {
    period: {
      start: new Date(periodStart).toISOString().slice(0, 10),
      end: new Date(getPeriodEnd()).toISOString().slice(0, 10),
      daysInMonth,
    },
    spend: {
      current: Math.round(currentSpend * 100) / 100,
      limit: config.monthlyLimit,
      remaining: Math.round(Math.max(0, hardCapAmount - currentSpend) * 100) / 100,
      percent: Math.round(currentSpend / config.monthlyLimit * 100),
    },
    adminOverride: config.adminOverride,
  };
}
