import type { TaskType } from './token-budgets';

interface CostRecord {
  timestamp: number;
  agentId: string;
  taskType: TaskType;
  model: string;
  inputTokens: number;
  outputTokens: number;
  outputWithoutOpt: number;
  truncated: boolean;
  retried: boolean;
  cost: number;
  cacheCreatedInput?: number;
  cacheReadInput?: number;
}

const MODEL_COST_PER_1M_INPUT: Record<string, number> = {
  'claude-opus-4': 15,
  'claude-sonnet-4': 3,
  'claude-haiku-4': 0.25,
  'claude-opus-4-20250514': 15,
  'claude-sonnet-4-20250514': 3,
  'claude-haiku-4-20250514': 0.25,
  'gpt-4o': 2.5,
  'gpt-4o-mini': 0.15,
  'o3': 10,
  'o3-mini': 1.1,
  'gemini-2.5-pro-exp-03-25': 1.25,
  'gemini-2.0-flash': 0.1,
};

const MODEL_COST_PER_1M_OUTPUT: Record<string, number> = {
  'claude-opus-4': 75,
  'claude-sonnet-4': 15,
  'claude-haiku-4': 1.25,
  'claude-opus-4-20250514': 75,
  'claude-sonnet-4-20250514': 15,
  'claude-haiku-4-20250514': 1.25,
  'gpt-4o': 10,
  'gpt-4o-mini': 0.6,
  'o3': 40,
  'o3-mini': 4.4,
  'gemini-2.5-pro-exp-03-25': 10,
  'gemini-2.0-flash': 0.4,
};

const MODEL_COST_PER_1M_CACHE_WRITE: Record<string, number> = {
  'claude-opus-4': 18.75,
  'claude-sonnet-4': 3.75,
  'claude-haiku-4': 0.3125,
  'claude-opus-4-20250514': 18.75,
  'claude-sonnet-4-20250514': 3.75,
  'claude-haiku-4-20250514': 0.3125,
};

const MODEL_COST_PER_1M_CACHE_READ: Record<string, number> = {
  'claude-opus-4': 1.50,
  'claude-sonnet-4': 0.30,
  'claude-haiku-4': 0.025,
  'claude-opus-4-20250514': 1.50,
  'claude-sonnet-4-20250514': 0.30,
  'claude-haiku-4-20250514': 0.025,
  'gpt-4o': 1.25,
  'gpt-4o-mini': 0.075,
  'o3': 5.0,
  'o3-mini': 0.55,
};

function getModelKey(model: string, table: Record<string, number>): string {
  if (table[model]) return model;
  for (const key of Object.keys(table)) {
    if (model.startsWith(key) || key.startsWith(model)) return key;
  }
  return '';
}

function getModelKeyAny(model: string): string {
  const fromOutput = getModelKey(model, MODEL_COST_PER_1M_OUTPUT);
  if (fromOutput) return fromOutput;
  const fromInput = getModelKey(model, MODEL_COST_PER_1M_INPUT);
  if (fromInput) return fromInput;
  return 'claude-sonnet-4';
}

const BASELINE_MODEL = 'claude-sonnet-4';

function calculateCost(
  model: string,
  inputTokens: number,
  outputTokens: number,
  cacheCreatedInput?: number,
  cacheReadInput?: number,
): number {
  const modelKey = getModelKeyAny(model);
  const outputCost = (outputTokens / 1_000_000) * (MODEL_COST_PER_1M_OUTPUT[modelKey] || 15);

  const created = cacheCreatedInput || 0;
  const read = cacheReadInput || 0;
  const uncached = Math.max(0, inputTokens - created - read);

  const writePrice = MODEL_COST_PER_1M_CACHE_WRITE[modelKey];
  const readPrice = MODEL_COST_PER_1M_CACHE_READ[modelKey];
  const inputPrice = MODEL_COST_PER_1M_INPUT[modelKey] || 3;

  const inputCost = (uncached / 1_000_000) * inputPrice
    + (created / 1_000_000) * (writePrice || inputPrice * 1.25)
    + (read / 1_000_000) * (readPrice || inputPrice * 0.5);

  return inputCost + outputCost;
}

interface CostManagerStats {
  totalRequests: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  tokensWithoutOptimization: number;
  tokensSaved: number;
  savingsPercent: number;
  totalCost: number;
  costWithoutOptimization: number;
  costSaved: number;
  truncationEvents: number;
  autoRetries: number;
  truncationsResolved: number;
  totalCacheReadTokens: number;
  totalCacheCreatedTokens: number;
  cacheHitRate: number;
  byTaskType: Record<string, { requests: number; outputTokens: number; cost: number }>;
  byModel: Record<string, { requests: number; outputTokens: number; cost: number }>;
  recentRecords: CostRecord[];
}

class CostManager {
  private records: CostRecord[] = [];
  private maxRecords = 10_000;
  private truncationResolveCount = 0;

  recordRequest(params: {
    agentId: string;
    taskType: TaskType;
    model: string;
    inputTokens: number;
    outputTokens: number;
    truncated: boolean;
    retried: boolean;
    cacheCreatedInput?: number;
    cacheReadInput?: number;
  }) {
    const outputWithoutOpt = params.truncated ? params.outputTokens : 4096;

    const record: CostRecord = {
      timestamp: Date.now(),
      agentId: params.agentId,
      taskType: params.taskType,
      model: params.model,
      inputTokens: params.inputTokens,
      outputTokens: params.outputTokens,
      outputWithoutOpt,
      truncated: params.truncated,
      retried: params.retried,
      cost: calculateCost(params.model, params.inputTokens, params.outputTokens, params.cacheCreatedInput, params.cacheReadInput),
      cacheCreatedInput: params.cacheCreatedInput,
      cacheReadInput: params.cacheReadInput,
    };

    this.records.push(record);
    if (record.truncated && record.retried) {
      this.truncationResolveCount++;
    }

    if (this.records.length > this.maxRecords) {
      this.records = this.records.slice(-this.maxRecords);
    }
  }

  getStats(): CostManagerStats {
    const total = this.records.length;
    if (total === 0) {
      return {
        totalRequests: 0, totalInputTokens: 0, totalOutputTokens: 0,
        tokensWithoutOptimization: 0, tokensSaved: 0, savingsPercent: 0,
        totalCost: 0, costWithoutOptimization: 0, costSaved: 0,
        truncationEvents: 0, autoRetries: 0, truncationsResolved: 0,
        totalCacheReadTokens: 0, totalCacheCreatedTokens: 0, cacheHitRate: 0,
        byTaskType: {}, byModel: {}, recentRecords: [],
      };
    }

    let totalInput = 0, totalOutput = 0, totalWithoutOpt = 0;
    let totalCost = 0, totalCostWithoutOpt = 0;
    let truncations = 0, retries = 0;
    let totalCacheRead = 0, totalCacheCreated = 0;
    const byTaskType: Record<string, { requests: number; outputTokens: number; cost: number }> = {};
    const byModel: Record<string, { requests: number; outputTokens: number; cost: number }> = {};

    for (const r of this.records) {
      totalInput += r.inputTokens;
      totalOutput += r.outputTokens;
      totalWithoutOpt += r.outputWithoutOpt;
      const actualCost = r.cost;
      const withoutOptCost = calculateCost(BASELINE_MODEL, r.inputTokens, r.outputWithoutOpt);
      totalCost += actualCost;
      totalCostWithoutOpt += withoutOptCost;

      if (r.truncated) truncations++;
      if (r.retried) retries++;
      if (r.cacheReadInput) totalCacheRead += r.cacheReadInput;
      if (r.cacheCreatedInput) totalCacheCreated += r.cacheCreatedInput;

      if (!byTaskType[r.taskType]) {
        byTaskType[r.taskType] = { requests: 0, outputTokens: 0, cost: 0 };
      }
      byTaskType[r.taskType].requests++;
      byTaskType[r.taskType].outputTokens += r.outputTokens;
      byTaskType[r.taskType].cost += actualCost;

      const modelKey = r.model;
      if (!byModel[modelKey]) {
        byModel[modelKey] = { requests: 0, outputTokens: 0, cost: 0 };
      }
      byModel[modelKey].requests++;
      byModel[modelKey].outputTokens += r.outputTokens;
      byModel[modelKey].cost += actualCost;
    }

    const tokensSaved = totalWithoutOpt - totalOutput;
    const savingsPercent = totalWithoutOpt > 0 ? Math.round((tokensSaved / totalWithoutOpt) * 100) : 0;
    const costSaved = totalCostWithoutOpt - totalCost;
    const costSavingsPercent = totalCostWithoutOpt > 0 ? Math.round((costSaved / totalCostWithoutOpt) * 100) : 0;
    const cacheHitRate = totalCacheRead + totalCacheCreated > 0
      ? Math.round((totalCacheRead / (totalCacheRead + totalCacheCreated)) * 100)
      : 0;

    return {
      totalRequests: total,
      totalInputTokens: totalInput,
      totalOutputTokens: totalOutput,
      tokensWithoutOptimization: totalWithoutOpt,
      tokensSaved,
      savingsPercent,
      totalCost,
      costWithoutOptimization: totalCostWithoutOpt,
      costSaved,
      truncationEvents: truncations,
      autoRetries: retries,
      truncationsResolved: this.truncationResolveCount,
      totalCacheReadTokens: totalCacheRead,
      totalCacheCreatedTokens: totalCacheCreated,
      cacheHitRate,
      byTaskType,
      byModel,
      recentRecords: this.records.slice(-50).reverse(),
    };
  }

  getSpendSince(timestamp: number): number {
    let total = 0;
    for (const r of this.records) {
      if (r.timestamp >= timestamp) total += r.cost;
    }
    return total;
  }

  getSpendByAgentSince(agentId: string, timestamp: number): number {
    let total = 0;
    for (const r of this.records) {
      if (r.agentId === agentId && r.timestamp >= timestamp) total += r.cost;
    }
    return total;
  }

  reset() {
    this.records = [];
    this.truncationResolveCount = 0;
  }

  getHourlyStats(): { hour: string; requests: number; cost: number; savings: number }[] {
    const hours: Record<string, { requests: number; cost: number; withoutOptCost: number }> = {};
    for (const r of this.records) {
      const h = new Date(r.timestamp).toISOString().slice(0, 13);
      if (!hours[h]) hours[h] = { requests: 0, cost: 0, withoutOptCost: 0 };
      hours[h].requests++;
      hours[h].cost += r.cost;
      hours[h].withoutOptCost += calculateCost(BASELINE_MODEL, r.inputTokens, r.outputWithoutOpt);
    }
    return Object.entries(hours)
      .map(([hour, data]) => ({
        hour,
        requests: data.requests,
        cost: Math.round(data.cost * 100) / 100,
        savings: Math.round((data.withoutOptCost - data.cost) * 100) / 100,
      }))
      .sort((a, b) => a.hour.localeCompare(b.hour))
      .slice(-24);
  }
}

export const costManager = new CostManager();
