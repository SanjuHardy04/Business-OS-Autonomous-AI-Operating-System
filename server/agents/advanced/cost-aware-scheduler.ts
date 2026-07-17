import { randomUUID } from 'crypto';
import { z } from 'zod';

export const TaskSpecSchema = z.object({
  taskId: z.string().optional(),
  agentId: z.string().optional(),
  estimatedInputTokens: z.number().int().nonnegative().default(1000),
  estimatedOutputTokens: z.number().int().nonnegative().default(500),
  maxLatencyMs: z.number().int().positive().optional(),
  priority: z.number().int().min(1).max(5).default(3),
  complexityLevel: z.enum(['simple', 'medium', 'complex']).default('simple'),
  strategy: z.enum(['cheapest', 'fastest', 'balanced']).default('cheapest'),
});
export type TaskSpec = z.input<typeof TaskSpecSchema>;

export const ModelOptionSchema = z.object({
  modelId: z.string().min(1),
  inputCostPer1K: z.number().nonnegative(),
  outputCostPer1K: z.number().nonnegative(),
  maxTokens: z.number().int().positive(),
  avgLatencyMs: z.number().nonnegative(),
  reliability: z.number().min(0).max(1).default(0.95),
  available: z.boolean().default(true),
});
export type ModelOption = z.infer<typeof ModelOptionSchema>;

export const SchedulerConfigSchema = z.object({
  defaultStrategy: z.enum(['cheapest', 'fastest', 'balanced']).default('cheapest'),
  costWeight: z.number().min(0).max(1).default(0.4),
  latencyWeight: z.number().min(0).max(1).default(0.3),
  reliabilityWeight: z.number().min(0).max(1).default(0.3),
  maxAlternatives: z.number().int().positive().default(3),
});
export type SchedulerConfig = z.infer<typeof SchedulerConfigSchema>;

export const AlternativeSchema = z.object({
  modelId: z.string(),
  estimatedCost: z.number().nonnegative(),
  reason: z.string(),
});
export type Alternative = z.infer<typeof AlternativeSchema>;

export const ScheduleResultSchema = z.object({
  taskId: z.string(),
  selectedOption: z.object({
    modelId: z.string(),
    estimatedCost: z.number().nonnegative(),
    estimatedLatencyMs: z.number().nonnegative(),
  }),
  strategy: z.enum(['cheapest', 'fastest', 'balanced']),
  estimatedInputTokens: z.number().int().nonnegative(),
  estimatedOutputTokens: z.number().int().nonnegative(),
  alternatives: z.array(AlternativeSchema),
  scheduledAt: z.string(),
});
export type ScheduleResult = z.infer<typeof ScheduleResultSchema>;

export const SchedulerStatsSchema = z.object({
  totalScheduled: z.number().int().nonnegative(),
  totalEstimatedCost: z.number().nonnegative(),
  byStrategy: z.object({
    cheapest: z.number().int().nonnegative(),
    fastest: z.number().int().nonnegative(),
    balanced: z.number().int().nonnegative(),
  }),
  byModel: z.record(z.string(), z.number().int().nonnegative()),
});
export type SchedulerStats = z.infer<typeof SchedulerStatsSchema>;

export const SchedulerHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'critical']),
  registeredModels: z.number().int().nonnegative(),
  availableModels: z.number().int().nonnegative(),
  totalScheduled: z.number().int().nonnegative(),
  avgCost: z.number().nonnegative(),
});
export type SchedulerHealth = z.infer<typeof SchedulerHealthSchema>;

export const DEFAULT_MODELS: ModelOption[] = [
  { modelId: 'claude-haiku', inputCostPer1K: 0.00025, outputCostPer1K: 0.00125, maxTokens: 200000, avgLatencyMs: 1500, reliability: 0.99, available: true },
  { modelId: 'claude-sonnet', inputCostPer1K: 0.003, outputCostPer1K: 0.015, maxTokens: 200000, avgLatencyMs: 3000, reliability: 0.98, available: true },
  { modelId: 'claude-opus', inputCostPer1K: 0.015, outputCostPer1K: 0.075, maxTokens: 200000, avgLatencyMs: 5000, reliability: 0.97, available: true },
  { modelId: 'gpt-4o', inputCostPer1K: 0.005, outputCostPer1K: 0.015, maxTokens: 128000, avgLatencyMs: 2500, reliability: 0.96, available: true },
  { modelId: 'gpt-4o-mini', inputCostPer1K: 0.00015, outputCostPer1K: 0.0006, maxTokens: 128000, avgLatencyMs: 1800, reliability: 0.95, available: true },
  { modelId: 'gpt-3.5-turbo', inputCostPer1K: 0.0005, outputCostPer1K: 0.0015, maxTokens: 16385, avgLatencyMs: 1200, reliability: 0.94, available: true },
];

export class CostAwareScheduler {
  private config: SchedulerConfig;
  private models: Map<string, ModelOption>;
  private scheduleHistory: ScheduleResult[] = [];
  private stats: { byStrategy: Record<string, number>; byModel: Record<string, number>; totalEstimatedCost: number };
  private maxHistory: number;

  constructor(config?: Partial<SchedulerConfig>, maxHistory = 500) {
    this.config = SchedulerConfigSchema.parse(config ?? {});
    this.maxHistory = maxHistory;
    this.models = new Map();
    this.stats = { byStrategy: { cheapest: 0, fastest: 0, balanced: 0 }, byModel: {}, totalEstimatedCost: 0 };
    for (const m of DEFAULT_MODELS) {
      this.models.set(m.modelId, { ...m });
    }
  }

  getConfig(): SchedulerConfig {
    return { ...this.config };
  }

  updateConfig(partial: Partial<SchedulerConfig>): SchedulerConfig {
    this.config = SchedulerConfigSchema.parse({ ...this.config, ...partial });
    return this.getConfig();
  }

  registerModel(option: ModelOption): void {
    this.models.set(option.modelId, ModelOptionSchema.parse(option));
  }

  removeModel(modelId: string): boolean {
    return this.models.delete(modelId);
  }

  getModel(modelId: string): ModelOption | undefined {
    return this.models.get(modelId);
  }

  getAllModels(): ModelOption[] {
    return Array.from(this.models.values());
  }

  getAvailableModels(): ModelOption[] {
    return Array.from(this.models.values()).filter(m => m.available);
  }

  private estimateCost(model: ModelOption, inputTokens: number, outputTokens: number): number {
    return (inputTokens / 1000) * model.inputCostPer1K + (outputTokens / 1000) * model.outputCostPer1K;
  }

  private getCapableModels(task: TaskSpec): ModelOption[] {
    const totalTokens = task.estimatedInputTokens + task.estimatedOutputTokens;
    let available = this.getAvailableModels().filter(m => m.maxTokens >= totalTokens);
    if (task.maxLatencyMs) {
      const filtered = available.filter(m => m.avgLatencyMs <= task.maxLatencyMs!);
      if (filtered.length > 0) available = filtered;
    }
    return available;
  }

  private pickCheapest(task: TaskSpec, options: ModelOption[]): { option: ModelOption; cost: number } | undefined {
    if (options.length === 0) return undefined;
    const sorted = [...options].sort((a, b) => {
      const costA = this.estimateCost(a, task.estimatedInputTokens, task.estimatedOutputTokens);
      const costB = this.estimateCost(b, task.estimatedInputTokens, task.estimatedOutputTokens);
      return costA - costB;
    });
    const best = sorted[0];
    return { option: best, cost: this.estimateCost(best, task.estimatedInputTokens, task.estimatedOutputTokens) };
  }

  private pickFastest(task: TaskSpec, options: ModelOption[]): { option: ModelOption; cost: number } | undefined {
    if (options.length === 0) return undefined;
    const sorted = [...options].sort((a, b) => a.avgLatencyMs - b.avgLatencyMs);
    const best = sorted[0];
    return { option: best, cost: this.estimateCost(best, task.estimatedInputTokens, task.estimatedOutputTokens) };
  }

  private pickBalanced(task: TaskSpec, options: ModelOption[]): { option: ModelOption; cost: number } | undefined {
    if (options.length === 0) return undefined;
    const maxCost = Math.max(...options.map(m => this.estimateCost(m, task.estimatedInputTokens, task.estimatedOutputTokens)));
    const maxLatency = Math.max(...options.map(m => m.avgLatencyMs));
    const scored = options.map(m => {
      const cost = this.estimateCost(m, task.estimatedInputTokens, task.estimatedOutputTokens);
      const costScore = maxCost > 0 ? 1 - (cost / maxCost) : 1;
      const latencyScore = maxLatency > 0 ? 1 - (m.avgLatencyMs / maxLatency) : 1;
      const total = (costScore * this.config.costWeight) + (latencyScore * this.config.latencyWeight) + (m.reliability * this.config.reliabilityWeight);
      return { option: m, cost, score: total };
    });
    scored.sort((a, b) => b.score - a.score);
    return { option: scored[0].option, cost: scored[0].cost };
  }

  schedule(taskSpec: Partial<TaskSpec>): ScheduleResult {
    const task = TaskSpecSchema.parse(taskSpec);
    const taskId = task.taskId ?? randomUUID();
    const options = this.getCapableModels(task);
    const alternatives: Alternative[] = [];
    let selected: { option: ModelOption; cost: number } | undefined;

    if (options.length > 0) {
      const strategy = task.strategy;
      switch (strategy) {
        case 'cheapest': selected = this.pickCheapest(task, options); break;
        case 'fastest': selected = this.pickFastest(task, options); break;
        case 'balanced': selected = this.pickBalanced(task, options); break;
      }
    }

    if (!selected) {
      throw new Error(`No available model can handle this task (${task.estimatedInputTokens + task.estimatedOutputTokens} tokens)`);
    }

    const others = options.filter(m => m.modelId !== selected!.option.modelId).sort((a, b) => {
      return this.estimateCost(a, task.estimatedInputTokens, task.estimatedOutputTokens)
           - this.estimateCost(b, task.estimatedInputTokens, task.estimatedOutputTokens);
    });
    for (let i = 0; i < Math.min(this.config.maxAlternatives, others.length); i++) {
      const alt = others[i];
      alternatives.push({
        modelId: alt.modelId,
        estimatedCost: this.estimateCost(alt, task.estimatedInputTokens, task.estimatedOutputTokens),
        reason: `estimated $${this.estimateCost(alt, task.estimatedInputTokens, task.estimatedOutputTokens).toFixed(6)}`,
      });
    }

    const result: ScheduleResult = {
      taskId,
      selectedOption: {
        modelId: selected.option.modelId,
        estimatedCost: selected.cost,
        estimatedLatencyMs: selected.option.avgLatencyMs,
      },
      strategy: task.strategy,
      estimatedInputTokens: task.estimatedInputTokens,
      estimatedOutputTokens: task.estimatedOutputTokens,
      alternatives,
      scheduledAt: new Date().toISOString(),
    };

    this.stats.byStrategy[result.strategy] = (this.stats.byStrategy[result.strategy] || 0) + 1;
    this.stats.byModel[result.selectedOption.modelId] = (this.stats.byModel[result.selectedOption.modelId] || 0) + 1;
    this.stats.totalEstimatedCost += result.selectedOption.estimatedCost;
    this.scheduleHistory.push(result);
    if (this.scheduleHistory.length > this.maxHistory) {
      this.scheduleHistory.shift();
    }

    return result;
  }

  estimateOptions(taskSpec: Partial<TaskSpec>): { modelId: string; estimatedCost: number; estimatedLatencyMs: number }[] {
    const task = TaskSpecSchema.parse(taskSpec);
    const options = this.getCapableModels(task);
    return options.map(m => ({
      modelId: m.modelId,
      estimatedCost: this.estimateCost(m, task.estimatedInputTokens, task.estimatedOutputTokens),
      estimatedLatencyMs: m.avgLatencyMs,
    }));
  }

  getHistory(): ScheduleResult[] {
    return [...this.scheduleHistory];
  }

  clearHistory(): void {
    this.scheduleHistory = [];
    this.stats = { byStrategy: { cheapest: 0, fastest: 0, balanced: 0 }, byModel: {}, totalEstimatedCost: 0 };
  }

  getStats(): SchedulerStats {
    return {
      totalScheduled: this.scheduleHistory.length,
      totalEstimatedCost: this.stats.totalEstimatedCost,
      byStrategy: {
        cheapest: this.stats.byStrategy.cheapest || 0,
        fastest: this.stats.byStrategy.fastest || 0,
        balanced: this.stats.byStrategy.balanced || 0,
      },
      byModel: { ...this.stats.byModel },
    };
  }

  getHealth(): SchedulerHealth {
    const registered = this.models.size;
    const available = this.getAvailableModels().length;
    const total = this.scheduleHistory.length;
    const avgCost = total > 0 ? this.stats.totalEstimatedCost / total : 0;
    const status: SchedulerHealth['status'] =
      available === 0 ? 'critical' :
      available < registered * 0.5 ? 'degraded' :
      'healthy';
    return { status, registeredModels: registered, availableModels: available, totalScheduled: total, avgCost };
  }

  exportData(): { models: ModelOption[]; config: SchedulerConfig; scheduleHistory: ScheduleResult[]; stats: SchedulerStats } {
    return {
      models: this.getAllModels(),
      config: { ...this.config },
      scheduleHistory: this.scheduleHistory.map(r => ({ ...r })),
      stats: this.getStats(),
    };
  }

  importData(data: { models?: ModelOption[]; config?: SchedulerConfig; scheduleHistory?: ScheduleResult[] }): { models: number; history: number } {
    let modelsImported = 0;
    let historyImported = 0;
    if (data.models) {
      for (const m of data.models) {
        this.registerModel(ModelOptionSchema.parse(m));
        modelsImported++;
      }
    }
    if (data.config) {
      this.config = SchedulerConfigSchema.parse(data.config);
    }
    if (data.scheduleHistory) {
      for (const r of data.scheduleHistory) {
        this.scheduleHistory.push(ScheduleResultSchema.parse(r));
        historyImported++;
      }
      if (this.scheduleHistory.length > this.maxHistory) {
        this.scheduleHistory = this.scheduleHistory.slice(this.scheduleHistory.length - this.maxHistory);
      }
    }
    return { models: modelsImported, history: historyImported };
  }
}

export const costAwareScheduler = new CostAwareScheduler();
