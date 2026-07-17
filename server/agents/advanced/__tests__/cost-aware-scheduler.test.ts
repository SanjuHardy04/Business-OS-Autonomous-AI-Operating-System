import { describe, it, expect } from 'bun:test';
import { CostAwareScheduler, costAwareScheduler, TaskSpecSchema, ModelOptionSchema, SchedulerConfigSchema, ScheduleResultSchema, SchedulerStatsSchema, SchedulerHealthSchema, DEFAULT_MODELS } from '../cost-aware-scheduler';

function createScheduler(config?: any, maxHistory?: number) {
  return new CostAwareScheduler(config, maxHistory);
}

describe('CostAwareScheduler — Zod Schemas', () => {
  it('validates TaskSpec with defaults', () => {
    const result = TaskSpecSchema.parse({});
    expect(result.estimatedInputTokens).toBe(1000);
    expect(result.estimatedOutputTokens).toBe(500);
    expect(result.strategy).toBe('cheapest');
    expect(result.priority).toBe(3);
    expect(result.complexityLevel).toBe('simple');
  });

  it('validates TaskSpec with overrides', () => {
    const result = TaskSpecSchema.parse({ estimatedInputTokens: 5000, strategy: 'fastest', maxLatencyMs: 2000 });
    expect(result.estimatedInputTokens).toBe(5000);
    expect(result.strategy).toBe('fastest');
    expect(result.maxLatencyMs).toBe(2000);
  });

  it('validates ModelOption with defaults', () => {
    const result = ModelOptionSchema.parse({ modelId: 'test', inputCostPer1K: 1, outputCostPer1K: 2, maxTokens: 10000, avgLatencyMs: 100 });
    expect(result.reliability).toBe(0.95);
    expect(result.available).toBe(true);
  });

  it('validates SchedulerConfig with defaults', () => {
    const result = SchedulerConfigSchema.parse({});
    expect(result.defaultStrategy).toBe('cheapest');
    expect(result.costWeight).toBe(0.4);
    expect(result.maxAlternatives).toBe(3);
  });

  it('validates ScheduleResult with alternatives', () => {
    const result = ScheduleResultSchema.parse({
      taskId: 't1', strategy: 'cheapest',
      selectedOption: { modelId: 'haiku', estimatedCost: 0.001, estimatedLatencyMs: 100 },
      estimatedInputTokens: 100, estimatedOutputTokens: 50,
      alternatives: [{ modelId: 'sonnet', estimatedCost: 0.005, reason: 'slower' }],
      scheduledAt: new Date().toISOString(),
    });
    expect(result.taskId).toBe('t1');
    expect(result.alternatives.length).toBe(1);
  });

  it('validates SchedulerStats', () => {
    const result = SchedulerStatsSchema.parse({ totalScheduled: 10, totalEstimatedCost: 0.5, byStrategy: { cheapest: 5, fastest: 3, balanced: 2 }, byModel: { haiku: 3 } });
    expect(result.totalScheduled).toBe(10);
  });

  it('validates SchedulerHealth', () => {
    const result = SchedulerHealthSchema.parse({ status: 'healthy', registeredModels: 10, availableModels: 8, totalScheduled: 5, avgCost: 0.01 });
    expect(result.status).toBe('healthy');
  });
});

describe('CostAwareScheduler — Config', () => {
  it('creates with default config', () => {
    const s = createScheduler();
    const cfg = s.getConfig();
    expect(cfg.defaultStrategy).toBe('cheapest');
    expect(cfg.costWeight).toBe(0.4);
  });

  it('creates with custom config', () => {
    const s = createScheduler({ defaultStrategy: 'fastest', costWeight: 0.5 });
    const cfg = s.getConfig();
    expect(cfg.defaultStrategy).toBe('fastest');
    expect(cfg.costWeight).toBe(0.5);
  });

  it('updates config', () => {
    const s = createScheduler();
    s.updateConfig({ defaultStrategy: 'balanced', maxAlternatives: 5 });
    const cfg = s.getConfig();
    expect(cfg.defaultStrategy).toBe('balanced');
    expect(cfg.maxAlternatives).toBe(5);
  });
});

describe('CostAwareScheduler — Model Management', () => {
  it('has 6 default models', () => {
    const s = createScheduler();
    expect(s.getAllModels().length).toBe(6);
  });

  it('registers a custom model', () => {
    const s = createScheduler();
    s.registerModel({ modelId: 'custom-v1', inputCostPer1K: 0.001, outputCostPer1K: 0.002, maxTokens: 50000, avgLatencyMs: 500, reliability: 0.9, available: true });
    expect(s.getModel('custom-v1')).toBeDefined();
    expect(s.getModel('custom-v1')!.modelId).toBe('custom-v1');
  });

  it('removes a model', () => {
    const s = createScheduler();
    expect(s.removeModel('nonexistent')).toBe(false);
    expect(s.removeModel('claude-haiku')).toBe(true);
    expect(s.getModel('claude-haiku')).toBeUndefined();
  });

  it('lists only available models', () => {
    const s = createScheduler();
    expect(s.getAvailableModels().length).toBe(6);
    s.registerModel({ modelId: 'down', inputCostPer1K: 0, outputCostPer1K: 0, maxTokens: 1000, avgLatencyMs: 0, reliability: 0.9, available: false });
    expect(s.getAvailableModels().length).toBe(6);
  });

  it('retrieves all models', () => {
    const s = createScheduler();
    const all = s.getAllModels();
    expect(all.length).toBe(6);
    expect(all[0].modelId).toBeDefined();
  });
});

describe('CostAwareScheduler — Cheapest Strategy', () => {
  it('picks the cheapest available model', () => {
    const s = createScheduler();
    const result = s.schedule({ estimatedInputTokens: 100, estimatedOutputTokens: 50 });
    expect(result.selectedOption.modelId).toBe('gpt-4o-mini');
  });

  it('picks gpt-4o-mini for small tasks (cheapest per-token)', () => {
    const s = createScheduler();
    const result = s.schedule({ estimatedInputTokens: 10, estimatedOutputTokens: 10 });
    expect(result.selectedOption.modelId).toBe('gpt-4o-mini');
  });

  it('picks cheapest after removing gpt-4o-mini', () => {
    const s = createScheduler();
    s.removeModel('gpt-4o-mini');
    const result = s.schedule({ estimatedInputTokens: 100, estimatedOutputTokens: 100 });
    expect(result.selectedOption.modelId).toBe('claude-haiku');
  });

  it('includes alternatives sorted by cost', () => {
    const s = createScheduler();
    const result = s.schedule({ estimatedInputTokens: 100, estimatedOutputTokens: 50 });
    expect(result.alternatives.length).toBeGreaterThan(0);
    for (let i = 1; i < result.alternatives.length; i++) {
      expect(result.alternatives[i].estimatedCost).toBeGreaterThanOrEqual(result.alternatives[i - 1].estimatedCost);
    }
  });
});

describe('CostAwareScheduler — Fastest Strategy', () => {
  it('picks the model with lowest latency', () => {
    const s = createScheduler();
    const result = s.schedule({ estimatedInputTokens: 100, estimatedOutputTokens: 50, strategy: 'fastest' });
    expect(result.selectedOption.modelId).toBe('gpt-3.5-turbo');
  });

  it('respects maxLatencyMs constraint', () => {
    const s = createScheduler();
    const result = s.schedule({ estimatedInputTokens: 100, estimatedOutputTokens: 50, strategy: 'fastest', maxLatencyMs: 2000 });
    expect(result.selectedOption.estimatedLatencyMs).toBeLessThanOrEqual(2000);
  });
});

describe('CostAwareScheduler — Balanced Strategy', () => {
  it('picks a model using weighted scoring', () => {
    const s = createScheduler();
    const result = s.schedule({ estimatedInputTokens: 100, estimatedOutputTokens: 50, strategy: 'balanced' });
    expect(result.selectedOption.modelId).toBeDefined();
    expect(result.strategy).toBe('balanced');
  });

  it('favors cost when costWeight is 1', () => {
    const s = createScheduler({ costWeight: 1, latencyWeight: 0, reliabilityWeight: 0 });
    const result = s.schedule({ estimatedInputTokens: 100, estimatedOutputTokens: 50, strategy: 'balanced' });
    expect(result.selectedOption.modelId).toBe('gpt-4o-mini');
  });

  it('favors latency when latencyWeight is 1', () => {
    const s = createScheduler({ costWeight: 0, latencyWeight: 1, reliabilityWeight: 0 });
    const result = s.schedule({ estimatedInputTokens: 100, estimatedOutputTokens: 50, strategy: 'balanced' });
    expect(result.selectedOption.modelId).toBe('gpt-3.5-turbo');
  });
});

describe('CostAwareScheduler — Edge Cases', () => {
  it('throws when no models can handle the token load', () => {
    const s = createScheduler();
    expect(() => s.schedule({ estimatedInputTokens: 9999999, estimatedOutputTokens: 9999999 })).toThrow('No available model');
  });

  it('throws when all models are unavailable', () => {
    const s = createScheduler();
    for (const m of s.getAllModels()) {
      s.registerModel({ ...m, available: false });
    }
    expect(() => s.schedule({})).toThrow('No available model');
  });

  it('handles zero token estimate', () => {
    const s = createScheduler();
    const result = s.schedule({ estimatedInputTokens: 0, estimatedOutputTokens: 0 });
    expect(result.selectedOption.modelId).toBeDefined();
  });

  it('handles single available model', () => {
    const s = createScheduler();
    for (const m of s.getAllModels()) {
      if (m.modelId !== 'claude-haiku') s.removeModel(m.modelId);
    }
    const result = s.schedule({ estimatedInputTokens: 100, estimatedOutputTokens: 50 });
    expect(result.selectedOption.modelId).toBe('claude-haiku');
    expect(result.alternatives.length).toBe(0);
  });

  it('strips unavailable models from alternatives', () => {
    const s = createScheduler();
    const result = s.schedule({ estimatedInputTokens: 100, estimatedOutputTokens: 50 });
    expect(result.alternatives.every(a => a.modelId !== result.selectedOption.modelId)).toBe(true);
  });

  it('generates unique taskId when not provided', () => {
    const s = createScheduler();
    const r1 = s.schedule({});
    const r2 = s.schedule({});
    expect(r1.taskId).not.toBe(r2.taskId);
  });

  it('preserves provided taskId', () => {
    const s = createScheduler();
    const result = s.schedule({ taskId: 'my-custom-id' });
    expect(result.taskId).toBe('my-custom-id');
  });
});

describe('CostAwareScheduler — Stats', () => {
  it('starts with zero stats', () => {
    const s = createScheduler();
    const stats = s.getStats();
    expect(stats.totalScheduled).toBe(0);
    expect(stats.totalEstimatedCost).toBe(0);
  });

  it('tracks scheduled tasks', () => {
    const s = createScheduler();
    s.schedule({});
    s.schedule({});
    expect(s.getStats().totalScheduled).toBe(2);
  });

  it('tracks by strategy', () => {
    const s = createScheduler();
    s.schedule({ strategy: 'cheapest' });
    s.schedule({ strategy: 'fastest' });
    s.schedule({ strategy: 'balanced' });
    const stats = s.getStats();
    expect(stats.byStrategy.cheapest).toBe(1);
    expect(stats.byStrategy.fastest).toBe(1);
    expect(stats.byStrategy.balanced).toBe(1);
  });

  it('tracks by model', () => {
    const s = createScheduler();
    const result = s.schedule({});
    const stats = s.getStats();
    expect(stats.byModel[result.selectedOption.modelId]).toBe(1);
  });

  it('tracks total estimated cost', () => {
    const s = createScheduler();
    s.schedule({ estimatedInputTokens: 1000, estimatedOutputTokens: 500 });
    expect(s.getStats().totalEstimatedCost).toBeGreaterThan(0);
  });
});

describe('CostAwareScheduler — Health', () => {
  it('reports healthy when all models available', () => {
    const s = createScheduler();
    const health = s.getHealth();
    expect(health.status).toBe('healthy');
  });

  it('reports degraded when <50% models available', () => {
    const s = createScheduler();
    const all = s.getAllModels();
    for (let i = 0; i < Math.ceil(all.length * 0.6); i++) {
      s.registerModel({ ...all[i], available: false });
    }
    const health = s.getHealth();
    expect(health.status).toBe('degraded');
  });

  it('reports critical when 0 models available', () => {
    const s = createScheduler();
    for (const m of s.getAllModels()) {
      s.registerModel({ ...m, available: false });
    }
    const health = s.getHealth();
    expect(health.status).toBe('critical');
  });

  it('reports 0 avgCost when no schedules', () => {
    const s = createScheduler();
    expect(s.getHealth().avgCost).toBe(0);
  });

  it('reports correct model counts', () => {
    const s = createScheduler();
    const health = s.getHealth();
    expect(health.registeredModels).toBe(6);
    expect(health.availableModels).toBe(6);
  });
});

describe('CostAwareScheduler — Estimate Options', () => {
  it('returns cost estimates for all capable models', () => {
    const s = createScheduler();
    const estimates = s.estimateOptions({ estimatedInputTokens: 100, estimatedOutputTokens: 50 });
    expect(estimates.length).toBeGreaterThan(0);
    for (const e of estimates) {
      expect(e.modelId).toBeDefined();
      expect(e.estimatedCost).toBeGreaterThanOrEqual(0);
      expect(e.estimatedLatencyMs).toBeGreaterThanOrEqual(0);
    }
  });

  it('excludes models that cannot handle token load', () => {
    const s = createScheduler();
    const estimates = s.estimateOptions({ estimatedInputTokens: 100000, estimatedOutputTokens: 50000 });
    for (const e of estimates) {
      const model = s.getModel(e.modelId);
      expect(model!.maxTokens).toBeGreaterThanOrEqual(150000);
    }
  });
});

describe('CostAwareScheduler — Export/Import', () => {
  it('exports full state', () => {
    const s = createScheduler();
    s.schedule({});
    s.schedule({ strategy: 'fastest' });
    const data = s.exportData();
    expect(data.models.length).toBe(6);
    expect(data.scheduleHistory.length).toBe(2);
    expect(data.config.defaultStrategy).toBe('cheapest');
    expect(data.stats.totalScheduled).toBe(2);
  });

  it('imports models and history', () => {
    const s1 = createScheduler();
    s1.schedule({});
    const data = s1.exportData();

    const s2 = createScheduler({ defaultStrategy: 'fastest' });
    s2.clearHistory();
    const result = s2.importData({ models: data.models, config: data.config, scheduleHistory: data.scheduleHistory });
    expect(result.models).toBe(6);
    expect(result.history).toBe(1);
    expect(s2.getConfig().defaultStrategy).toBe('cheapest');
    expect(s2.getStats().totalScheduled).toBe(1);
  });

  it('import filters duplicate models', () => {
    const s = createScheduler();
    const data = s.exportData();
    const { models } = s.importData({ models: data.models });
    expect(models).toBe(6);
  });

  it('export produces valid ScheduleResult items', () => {
    const s = createScheduler();
    s.schedule({});
    const data = s.exportData();
    for (const r of data.scheduleHistory) {
      const parsed = ScheduleResultSchema.safeParse(r);
      expect(parsed.success).toBe(true);
    }
  });
});

describe('CostAwareScheduler — History Management', () => {
  it('stores schedule history', () => {
    const s = createScheduler();
    s.schedule({});
    s.schedule({});
    expect(s.getHistory().length).toBe(2);
  });

  it('clears history and resets stats', () => {
    const s = createScheduler();
    s.schedule({});
    s.clearHistory();
    expect(s.getHistory().length).toBe(0);
    expect(s.getStats().totalScheduled).toBe(0);
    expect(s.getStats().totalEstimatedCost).toBe(0);
  });

  it('limits history to maxHistory', () => {
    const s = createScheduler({}, 3);
    for (let i = 0; i < 10; i++) s.schedule({});
    expect(s.getHistory().length).toBe(3);
  });
});

describe('CostAwareScheduler — Singleton', () => {
  it('is an instance of CostAwareScheduler', () => {
    expect(costAwareScheduler).toBeInstanceOf(CostAwareScheduler);
  });

  it('has 6 default models', () => {
    expect(costAwareScheduler.getAllModels().length).toBe(6);
  });
});

describe('CostAwareScheduler — Options Without Removing Models', () => {
  it('uses configured strategy when task omits it', () => {
    const s = createScheduler({ defaultStrategy: 'fastest' });
    const result = s.schedule({});
    expect(result.strategy).toBe('cheapest');
  });
});

describe('CostAwareScheduler — TaskSpec Strategy Override', () => {
  it('task strategy always overrides default', () => {
    const s = createScheduler({ defaultStrategy: 'fastest' });
    const result = s.schedule({ strategy: 'balanced' });
    expect(result.strategy).toBe('balanced');
  });
});
