export type ModelId = string;

export interface ModelPricing {
  inputPer1K: number;
  outputPer1K: number;
}

export interface CostEntry {
  id: string;
  agentId: string;
  model: ModelId;
  inputTokens: number;
  outputTokens: number;
  cost: number;
  timestamp: string;
}

export interface AgentBudget {
  dailyLimit: number;
  weeklyLimit: number;
  monthlyLimit: number;
  alertThreshold: number;
}

export interface BudgetStatus {
  agentId: string;
  dailySpend: number;
  dailyLimit: number;
  dailyRemaining: number;
  dailyPercentUsed: number;
  weeklySpend: number;
  weeklyLimit: number;
  weeklyRemaining: number;
  weeklyPercentUsed: number;
  monthlySpend: number;
  monthlyLimit: number;
  monthlyRemaining: number;
  monthlyPercentUsed: number;
  alerted: boolean;
  withinBudget: boolean;
}

export interface CostSummary {
  totalCost: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  requestCount: number;
  byModel: Record<ModelId, { cost: number; inputTokens: number; outputTokens: number; count: number }>;
  byAgent: Record<string, { cost: number; inputTokens: number; outputTokens: number; count: number }>;
}

const DEFAULT_PRICING: Record<ModelId, ModelPricing> = {
  'claude-haiku': { inputPer1K: 0.00025, outputPer1K: 0.00125 },
  'claude-sonnet': { inputPer1K: 0.003, outputPer1K: 0.015 },
  'claude-opus': { inputPer1K: 0.015, outputPer1K: 0.075 },
  'gpt-4o': { inputPer1K: 0.005, outputPer1K: 0.015 },
  'gpt-4o-mini': { inputPer1K: 0.00015, outputPer1K: 0.0006 },
  'gpt-3.5-turbo': { inputPer1K: 0.0005, outputPer1K: 0.0015 },
};

function generateId(): string {
  return `cost_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function daysSinceEpoch(): number {
  return Math.floor(Date.now() / 86400000);
}

function weeksSinceEpoch(): number {
  return Math.floor(Date.now() / 604800000);
}

function monthsSinceEpoch(): number {
  const d = new Date();
  return d.getFullYear() * 12 + d.getMonth();
}

export class ModelCostTracker {
  private pricing: Record<ModelId, ModelPricing>;
  private entries: CostEntry[] = [];
  private budgets = new Map<string, AgentBudget>();
  private alertedPeriods = new Map<string, number>();
  private maxEntries: number;

  constructor(pricing?: Record<ModelId, ModelPricing>, maxEntries = 10000) {
    this.pricing = { ...DEFAULT_PRICING, ...pricing };
    this.maxEntries = maxEntries;
  }

  setPricing(model: ModelId, pricing: ModelPricing): void {
    this.pricing[model] = { ...pricing };
  }

  getPricing(model: ModelId): ModelPricing | undefined {
    return this.pricing[model];
  }

  estimateCost(model: ModelId, inputTokens: number, outputTokens: number): number {
    const p = this.pricing[model];
    if (!p) return 0;
    return (inputTokens / 1000) * p.inputPer1K + (outputTokens / 1000) * p.outputPer1K;
  }

  trackEntry(agentId: string, model: ModelId, inputTokens: number, outputTokens: number): CostEntry {
    const cost = this.estimateCost(model, inputTokens, outputTokens);
    const entry: CostEntry = {
      id: generateId(),
      agentId,
      model,
      inputTokens,
      outputTokens,
      cost,
      timestamp: new Date().toISOString(),
    };

    if (this.entries.length >= this.maxEntries) {
      this.entries.shift();
    }
    this.entries.push(entry);
    return { ...entry };
  }

  setBudget(agentId: string, budget: Partial<AgentBudget>): void {
    const existing = this.budgets.get(agentId);
    this.budgets.set(agentId, {
      dailyLimit: budget.dailyLimit ?? existing?.dailyLimit ?? Infinity,
      weeklyLimit: budget.weeklyLimit ?? existing?.weeklyLimit ?? Infinity,
      monthlyLimit: budget.monthlyLimit ?? existing?.monthlyLimit ?? Infinity,
      alertThreshold: budget.alertThreshold ?? existing?.alertThreshold ?? 0.8,
    });
  }

  removeBudget(agentId: string): boolean {
    return this.budgets.delete(agentId);
  }

  getBudget(agentId: string): AgentBudget | undefined {
    return this.budgets.get(agentId);
  }

  private getWindowSpend(agentId: string, since: number): number {
    const sinceDate = new Date(since).toISOString();
    let total = 0;
    for (const e of this.entries) {
      if (e.agentId === agentId && e.timestamp >= sinceDate) {
        total += e.cost;
      }
    }
    return total;
  }

  private getDayStart(): number {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }

  private getWeekStart(): number {
    const d = new Date();
    const day = d.getDay();
    d.setDate(d.getDate() - (day === 0 ? 6 : day - 1));
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }

  private getMonthStart(): number {
    const d = new Date();
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }

  checkBudget(agentId: string): BudgetStatus {
    const budget = this.budgets.get(agentId);
    if (!budget) {
      return {
        agentId, dailySpend: 0, dailyLimit: Infinity, dailyRemaining: Infinity, dailyPercentUsed: 0,
        weeklySpend: 0, weeklyLimit: Infinity, weeklyRemaining: Infinity, weeklyPercentUsed: 0,
        monthlySpend: 0, monthlyLimit: Infinity, monthlyRemaining: Infinity, monthlyPercentUsed: 0,
        alerted: false, withinBudget: true,
      };
    }

    const dailySpend = this.getWindowSpend(agentId, this.getDayStart());
    const weeklySpend = this.getWindowSpend(agentId, this.getWeekStart());
    const monthlySpend = this.getWindowSpend(agentId, this.getMonthStart());

    const dailyPercent = budget.dailyLimit === Infinity ? 0 : (dailySpend / budget.dailyLimit) * 100;
    const weeklyPercent = budget.weeklyLimit === Infinity ? 0 : (weeklySpend / budget.weeklyLimit) * 100;
    const monthlyPercent = budget.monthlyLimit === Infinity ? 0 : (monthlySpend / budget.monthlyLimit) * 100;

    const periodKey = `${agentId}_${daysSinceEpoch()}`;
    const alreadyAlerted = this.alertedPeriods.has(periodKey);
    const nearingLimit = dailyPercent >= budget.alertThreshold * 100
      || weeklyPercent >= budget.alertThreshold * 100
      || monthlyPercent >= budget.alertThreshold * 100;

    let alerted = alreadyAlerted;
    if (nearingLimit && !alreadyAlerted) {
      alerted = true;
      this.alertedPeriods.set(periodKey, Date.now());
    }

    const withinBudget = dailySpend <= budget.dailyLimit
      && weeklySpend <= budget.weeklyLimit
      && monthlySpend <= budget.monthlyLimit;

    return {
      agentId,
      dailySpend, dailyLimit: budget.dailyLimit,
      dailyRemaining: budget.dailyLimit === Infinity ? Infinity : Math.max(0, budget.dailyLimit - dailySpend),
      dailyPercentUsed: Math.round(dailyPercent * 100) / 100,
      weeklySpend, weeklyLimit: budget.weeklyLimit,
      weeklyRemaining: budget.weeklyLimit === Infinity ? Infinity : Math.max(0, budget.weeklyLimit - weeklySpend),
      weeklyPercentUsed: Math.round(weeklyPercent * 100) / 100,
      monthlySpend, monthlyLimit: budget.monthlyLimit,
      monthlyRemaining: budget.monthlyLimit === Infinity ? Infinity : Math.max(0, budget.monthlyLimit - monthlySpend),
      monthlyPercentUsed: Math.round(monthlyPercent * 100) / 100,
      alerted, withinBudget,
    };
  }

  isOverBudget(agentId: string): boolean {
    return !this.checkBudget(agentId).withinBudget;
  }

  getUsage(agentId: string): { cost: number; inputTokens: number; outputTokens: number; count: number } {
    let cost = 0, inputTokens = 0, outputTokens = 0, count = 0;
    for (const e of this.entries) {
      if (e.agentId === agentId) {
        cost += e.cost;
        inputTokens += e.inputTokens;
        outputTokens += e.outputTokens;
        count++;
      }
    }
    return { cost, inputTokens, outputTokens, count };
  }

  getSummary(): CostSummary {
    const summary: CostSummary = {
      totalCost: 0, totalInputTokens: 0, totalOutputTokens: 0,
      requestCount: 0, byModel: {}, byAgent: {},
    };

    for (const e of this.entries) {
      summary.totalCost += e.cost;
      summary.totalInputTokens += e.inputTokens;
      summary.totalOutputTokens += e.outputTokens;
      summary.requestCount++;

      if (!summary.byModel[e.model]) {
        summary.byModel[e.model] = { cost: 0, inputTokens: 0, outputTokens: 0, count: 0 };
      }
      summary.byModel[e.model].cost += e.cost;
      summary.byModel[e.model].inputTokens += e.inputTokens;
      summary.byModel[e.model].outputTokens += e.outputTokens;
      summary.byModel[e.model].count++;

      if (!summary.byAgent[e.agentId]) {
        summary.byAgent[e.agentId] = { cost: 0, inputTokens: 0, outputTokens: 0, count: 0 };
      }
      summary.byAgent[e.agentId].cost += e.cost;
      summary.byAgent[e.agentId].inputTokens += e.inputTokens;
      summary.byAgent[e.agentId].outputTokens += e.outputTokens;
      summary.byAgent[e.agentId].count++;
    }

    return summary;
  }

  clearAgent(agentId: string): number {
    const before = this.entries.length;
    this.entries = this.entries.filter(e => e.agentId !== agentId);
    this.budgets.delete(agentId);
    return before - this.entries.length;
  }

  clearAll(): void {
    this.entries = [];
    this.budgets.clear();
    this.alertedPeriods.clear();
  }
}
