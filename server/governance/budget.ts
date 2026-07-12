import { logger } from '../observability/logger';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'fs';
import { join } from 'path';
import type { AgentBudget, BudgetLimit } from './types';
import { getSubDir } from '../config';

function configDir(): string {
  return process.env.BUSINESS_OS_CONFIG_DIR || getSubDir('config');
}

function budgetFile(): string { return join(configDir(), 'agent-budgets.json'); }
function budgetTmp(): string { return join(configDir(), 'agent-budgets.json.tmp'); }

const DEFAULT_BUDGETS: Record<string, BudgetLimit> = {
  'master-orchestrator-ai': { daily: 100, perAction: 50, monthly: 3000 },
  'finance-head-ai': { daily: 50, perAction: 25, monthly: 1500 },
  'security-head-ai': { daily: 30, perAction: 15, monthly: 900 },
  'engineering-head-ai': { daily: 40, perAction: 20, monthly: 1200 },
  'marketing-head-ai': { daily: 30, perAction: 15, monthly: 900 },
  'sales-head-ai': { daily: 30, perAction: 15, monthly: 900 },
};

let budgets: Record<string, AgentBudget> = loadBudgets();
let todayDate = new Date().toISOString().slice(0, 10);
let thisMonth = new Date().toISOString().slice(0, 7);

function loadBudgets(): Record<string, AgentBudget> {
  try {
    if (existsSync(budgetFile())) return JSON.parse(readFileSync(budgetFile(), 'utf-8'));
  } catch { logger.warn('budget', 'Failed to load budgets, using defaults'); }
  const initial: Record<string, AgentBudget> = {};
  const now = new Date().toISOString();
  for (const [id, limits] of Object.entries(DEFAULT_BUDGETS)) {
    initial[id] = {
      agentId: id,
      ...limits,
      spentToday: 0,
      spentThisMonth: 0,
      locked: 0,
      updatedAt: now,
    };
  }
  return initial;
}

function persist(): void {
  try {
    const str = JSON.stringify(budgets, null, 2);
    writeFileSync(budgetTmp(), str, 'utf-8');
    renameSync(budgetTmp(), budgetFile());
  } catch (e) {
    logger.error('budget', 'Failed to save budgets', { error: e instanceof Error ? e.message : String(e) });
  }
}

function checkDateRollover(): void {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const month = now.toISOString().slice(0, 7);
  if (today !== todayDate) {
    for (const id of Object.keys(budgets)) {
      budgets[id].spentToday = 0;
      budgets[id].locked = 0;
      budgets[id].updatedAt = now.toISOString();
    }
    todayDate = today;
  }
  if (month !== thisMonth) {
    for (const id of Object.keys(budgets)) {
      budgets[id].spentThisMonth = 0;
      budgets[id].updatedAt = now.toISOString();
    }
    thisMonth = month;
  }
}

export function canSpend(agentId: string, amount: number): { allowed: boolean; reason: string } {
  checkDateRollover();
  const budget = budgets[agentId];
  if (!budget) return { allowed: false, reason: 'No budget configured for this agent' };

  if (amount > budget.perAction) {
    return { allowed: false, reason: `$${amount} exceeds per-action limit of $${budget.perAction}` };
  }
  const availableToday = budget.daily - (budget.spentToday + budget.locked);
  if (amount > availableToday) {
    return { allowed: false, reason: `$${amount} exceeds remaining daily budget of $${availableToday}` };
  }
  const availableMonthly = budget.monthly - budget.spentThisMonth;
  if (amount > availableMonthly) {
    return { allowed: false, reason: `$${amount} exceeds remaining monthly budget of $${availableMonthly}` };
  }
  return { allowed: true, reason: 'Budget available' };
}

export function lockSpend(agentId: string, amount: number): boolean {
  const check = canSpend(agentId, amount);
  if (!check.allowed) return false;
  budgets[agentId].locked += amount;
  budgets[agentId].updatedAt = new Date().toISOString();
  persist();
  return true;
}

/**
 * Atomically check the budget AND reserve (lock) the amount in a single synchronous pass.
 * This closes the TOCTOU window that existed when callers ran `canSpend()` and then
 * `lockSpend()` as two separate operations: under concurrency both could pass the check
 * and then over-reserve the same budget.
 */
export function reserveSpend(agentId: string, amount: number): { allowed: boolean; reason: string } {
  checkDateRollover();
  const budget = budgets[agentId];
  if (!budget) return { allowed: false, reason: 'No budget configured for this agent' };

  if (amount > budget.perAction) {
    return { allowed: false, reason: `$${amount} exceeds per-action limit of $${budget.perAction}` };
  }
  const availableToday = budget.daily - (budget.spentToday + budget.locked);
  if (amount > availableToday) {
    return { allowed: false, reason: `$${amount} exceeds remaining daily budget of $${availableToday}` };
  }
  const availableMonthly = budget.monthly - budget.spentThisMonth;
  if (amount > availableMonthly) {
    return { allowed: false, reason: `$${amount} exceeds remaining monthly budget of $${availableMonthly}` };
  }

  budget.locked += amount;
  budget.updatedAt = new Date().toISOString();
  persist();
  return { allowed: true, reason: 'Budget reserved' };
}

export function recordSpend(agentId: string, amount: number): void {
  if (budgets[agentId]) {
    budgets[agentId].locked = Math.max(0, budgets[agentId].locked - amount);
    budgets[agentId].spentToday += amount;
    budgets[agentId].spentThisMonth += amount;
    budgets[agentId].updatedAt = new Date().toISOString();
    persist();
  }
}

export function unlockSpend(agentId: string, amount: number): void {
  if (budgets[agentId]) {
    budgets[agentId].locked = Math.max(0, budgets[agentId].locked - amount);
    budgets[agentId].updatedAt = new Date().toISOString();
    persist();
  }
}

export function getBudget(agentId: string): AgentBudget | null {
  checkDateRollover();
  return budgets[agentId] ? { ...budgets[agentId] } : null;
}

export function getAllBudgets(): Record<string, AgentBudget> {
  checkDateRollover();
  const result: Record<string, AgentBudget> = {};
  for (const [id, b] of Object.entries(budgets)) {
    result[id] = { ...b };
  }
  return result;
}

export function setBudget(agentId: string, limits: Partial<BudgetLimit>): AgentBudget {
  if (!budgets[agentId]) {
    budgets[agentId] = {
      agentId,
      daily: limits.daily ?? 0,
      perAction: limits.perAction ?? 0,
      monthly: limits.monthly ?? 0,
      spentToday: 0,
      spentThisMonth: 0,
      locked: 0,
      updatedAt: new Date().toISOString(),
    };
    persist();
    return { ...budgets[agentId] };
  }
  if (limits.daily !== undefined) budgets[agentId].daily = Math.max(0, limits.daily);
  if (limits.perAction !== undefined) budgets[agentId].perAction = Math.max(0, limits.perAction);
  if (limits.monthly !== undefined) budgets[agentId].monthly = Math.max(0, limits.monthly);
  budgets[agentId].updatedAt = new Date().toISOString();
  persist();
  return { ...budgets[agentId] };
}

export function resetBudgets(): void {
  budgets = loadBudgets();
  const now = new Date().toISOString();
  for (const [id, limits] of Object.entries(DEFAULT_BUDGETS)) {
    if (budgets[id]) {
      budgets[id] = { ...budgets[id], ...limits, spentToday: 0, spentThisMonth: 0, locked: 0, updatedAt: now };
    }
  }
  persist();
}
