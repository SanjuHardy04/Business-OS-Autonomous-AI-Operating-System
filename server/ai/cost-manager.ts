import type { TaskType } from './token-budgets';
import { getCustomPricing } from './generic-provider';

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
  'claude-fable-5': 10,
  'claude-opus-4-8': 5,
  'claude-sonnet-5': 3,
  'claude-haiku-4-5': 1,
  'claude-opus-4': 5,
  'claude-sonnet-4': 3,
  'claude-haiku-4': 1,
  'gpt-5.4': 2.5,
  'gpt-5.4-mini': 0.75,
  'gpt-5.4-nano': 0.2,
  'gpt-4.1': 2,
  'o3': 2,
  'o4-mini': 1.1,
  'gemini-3.5-flash': 1.5,
  'gemini-3.1-pro': 2,
  'gemini-2.5-flash': 0.3,
  'gemini-2.5-flash-lite': 0.1,
  'deepseek-v4-flash': 0.14,
  'deepseek-v4-pro': 0.435,
  'glm-5.2': 1.4,
  'glm-4.7-flashx': 0.07,
  'glm-4.7-flash': 0,
};

const MODEL_COST_PER_1M_OUTPUT: Record<string, number> = {
  'claude-fable-5': 50,
  'claude-opus-4-8': 25,
  'claude-sonnet-5': 15,
  'claude-haiku-4-5': 5,
  'claude-opus-4': 25,
  'claude-sonnet-4': 15,
  'claude-haiku-4': 5,
  'gpt-5.4': 15,
  'gpt-5.4-mini': 4.5,
  'gpt-5.4-nano': 1.25,
  'gpt-4.1': 8,
  'o3': 8,
  'o4-mini': 4.4,
  'gemini-3.5-flash': 9,
  'gemini-3.1-pro': 12,
  'gemini-2.5-flash': 2.5,
  'gemini-2.5-flash-lite': 0.4,
  'deepseek-v4-flash': 0.28,
  'deepseek-v4-pro': 0.87,
  'glm-5.2': 4.4,
  'glm-4.7-flashx': 0.4,
  'glm-4.7-flash': 0,
};

const MODEL_COST_PER_1M_CACHE_WRITE: Record<string, number> = {
  'claude-fable-5': 12.50,
  'claude-opus-4-8': 6.25,
  'claude-sonnet-5': 3.75,
  'claude-haiku-4-5': 1.25,
  'claude-opus-4': 6.25,
  'claude-sonnet-4': 3.75,
  'claude-haiku-4': 1.25,
};

const MODEL_COST_PER_1M_CACHE_READ: Record<string, number> = {
  'claude-fable-5': 1.00,
  'claude-opus-4-8': 0.50,
  'claude-sonnet-5': 0.30,
  'claude-haiku-4-5': 0.10,
  'claude-opus-4': 0.50,
  'claude-sonnet-4': 0.30,
  'claude-haiku-4': 0.10,
  'gpt-5.4': 0.25,
  'gpt-5.4-mini': 0.075,
  'gpt-5.4-nano': 0.02,
  'gpt-4.1': 0.50,
  'o3': 0.50,
  'o4-mini': 0.275,
  'gemini-3.5-flash': 0.15,
  'gemini-3.1-pro': 0.20,
  'gemini-2.5-flash': 0.03,
  'gemini-2.5-flash-lite': 0.01,
  'deepseek-v4-flash': 0.0028,
  'deepseek-v4-pro': 0.0036,
  'glm-5.2': 0.26,
  'glm-4.7-flashx': 0.01,
  'glm-4.7-flash': 0,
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
  const custom = getCustomPricing(model);
  if (custom) return model;
  return 'claude-sonnet-5';
}

const BASELINE_MODEL = 'claude-sonnet-5';

function calculateCost(
  model: string,
  inputTokens: number,
  outputTokens: number,
  cacheCreatedInput?: number,
  cacheReadInput?: number,
): number {
  const modelKey = getModelKeyAny(model);

  const custom = getCustomPricing(model) || getCustomPricing(modelKey);
  if (custom) {
    let billableInput = inputTokens;
    const created = cacheCreatedInput || 0;
    const read = cacheReadInput || 0;
    if (created || read) {
      billableInput = Math.max(0, inputTokens - created - read) + created * 1.25 + read * 0.5;
    }
    return (billableInput / 1_000_000) * custom.input + (outputTokens / 1_000_000) * custom.output;
  }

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
