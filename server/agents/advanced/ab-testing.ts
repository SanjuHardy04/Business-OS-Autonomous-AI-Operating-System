import { z } from 'zod';

// ─── Schemas ──────────────────────────────────────────────────────

export const VariantConfigSchema = z.object({
  label: z.string().min(1).max(64),
  model: z.string().min(1).max(256),
  systemPrompt: z.string().default(''),
  personalityProfileRef: z.string().default(''),
  tools: z.array(z.string()).default([]),
  metadata: z.record(z.string(), z.unknown()).default({}),
});
export type VariantConfig = z.infer<typeof VariantConfigSchema>;

export const TestCaseSchema = z.object({
  id: z.string().min(1).max(64),
  description: z.string().default(''),
  taskInput: z.string().min(1),
  expectedOutput: z.string().default(''),
  metadata: z.record(z.string(), z.unknown()).default({}),
});
export type TestCase = z.infer<typeof TestCaseSchema>;
export type CreateTestCaseInput = z.input<typeof TestCaseSchema>;

export const TestRunSchema = z.object({
  id: z.string().min(1).max(64),
  experimentId: z.string().min(1).max(64),
  testCaseId: z.string().min(1),
  variantLabel: z.string().min(1),
  output: z.string().default(''),
  tokensIn: z.number().int().nonnegative().default(0),
  tokensOut: z.number().int().nonnegative().default(0),
  cost: z.number().nonnegative().default(0),
  latencyMs: z.number().nonnegative().default(0),
  qualityScore: z.number().min(0).max(100).default(0),
  error: z.string().optional(),
  status: z.enum(['completed', 'failed']).default('completed'),
  timestamp: z.string().optional(),
});
export type TestRun = z.infer<typeof TestRunSchema>;

export const ScoringWeightsSchema = z.object({
  quality: z.number().nonnegative().default(50),
  cost: z.number().nonnegative().default(30),
  latency: z.number().nonnegative().default(20),
});
export type ScoringWeights = z.infer<typeof ScoringWeightsSchema>;

export const ExperimentSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(128),
  description: z.string().default(''),
  variantA: VariantConfigSchema,
  variantB: VariantConfigSchema,
  cases: z.array(TestCaseSchema).default([]),
  runs: z.array(TestRunSchema).default([]),
  scoringWeights: ScoringWeightsSchema.default({ quality: 50, cost: 30, latency: 20 }),
  status: z.enum(['draft', 'running', 'completed']).default('draft'),
  winner: z.enum(['A', 'B', 'tie', '']).default(''),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});
export type Experiment = z.infer<typeof ExperimentSchema>;
export type CreateExperimentInput = z.input<typeof ExperimentSchema>;

export const BreakDownEntrySchema = z.object({
  a: z.number().default(0),
  b: z.number().default(0),
  diff: z.number().default(0),
});

export const WinnerResultSchema = z.object({
  winner: z.enum(['A', 'B', 'tie']),
  scoresA: z.object({ quality: z.number(), cost: z.number(), latency: z.number(), composite: z.number() }),
  scoresB: z.object({ quality: z.number(), cost: z.number(), latency: z.number(), composite: z.number() }),
  confidence: z.enum(['low', 'medium', 'high']),
  breakdown: z.object({
    quality: BreakDownEntrySchema,
    cost: BreakDownEntrySchema,
    latency: BreakDownEntrySchema,
  }),
  winnerVariant: VariantConfigSchema.optional(),
  message: z.string(),
});
export type WinnerResult = z.infer<typeof WinnerResultSchema>;

export const ABTestStatsSchema = z.object({
  totalExperiments: z.number().int().nonnegative(),
  byStatus: z.record(z.string(), z.number().int().nonnegative()),
  totalRuns: z.number().int().nonnegative(),
  avgQualityScore: z.number().default(0),
  avgCost: z.number().default(0),
  avgLatencyMs: z.number().default(0),
});
export type ABTestStats = z.infer<typeof ABTestStatsSchema>;

export const ABTestHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded']),
  totalExperiments: z.number().int().nonnegative(),
  activeExperiments: z.number().int().nonnegative(),
  completedExperiments: z.number().int().nonnegative(),
  totalRuns: z.number().int().nonnegative(),
});
export type ABTestHealth = z.infer<typeof ABTestHealthSchema>;

// ─── Engine ────────────────────────────────────────────────────────

export class ABTestingFramework {
  private experiments: Map<string, Experiment> = new Map();

  // ─── CRUD ─────────────────────────────────────────────────────

  createExperiment(input: CreateExperimentInput): Experiment {
    const parsed = ExperimentSchema.parse(input);
    if (this.experiments.has(parsed.id)) {
      throw new Error(`Experiment already exists: ${parsed.id}`);
    }
    const now = new Date().toISOString();
    const experiment: Experiment = {
      ...parsed,
      cases: parsed.cases || [],
      runs: parsed.runs || [],
      createdAt: now,
      updatedAt: now,
    };
    this.experiments.set(experiment.id, experiment);
    return { ...experiment };
  }

  getExperiment(id: string): Experiment | undefined {
    const e = this.experiments.get(id);
    return e ? { ...e } : undefined;
  }

  listExperiments(): Experiment[] {
    return Array.from(this.experiments.values()).map(e => ({ ...e }));
  }

  removeExperiment(id: string): boolean {
    if (!this.experiments.has(id)) {
      throw new Error(`Experiment not found: ${id}`);
    }
    this.experiments.delete(id);
    return true;
  }

  updateExperiment(id: string, input: Partial<CreateExperimentInput>): Experiment {
    const existing = this.experiments.get(id);
    if (!existing) throw new Error(`Experiment not found: ${id}`);
    const updated: Experiment = {
      ...existing,
      name: input.name ?? existing.name,
      description: input.description ?? existing.description,
      variantA: input.variantA ? VariantConfigSchema.parse(input.variantA) : existing.variantA,
      variantB: input.variantB ? VariantConfigSchema.parse(input.variantB) : existing.variantB,
      scoringWeights: input.scoringWeights
        ? ScoringWeightsSchema.parse(input.scoringWeights)
        : existing.scoringWeights,
      status: input.status ?? existing.status,
      updatedAt: new Date().toISOString(),
    };
    this.experiments.set(id, updated);
    return { ...updated };
  }

  // ─── Cases ────────────────────────────────────────────────────

  addCase(experimentId: string, input: CreateTestCaseInput): TestCase {
    const experiment = this.experiments.get(experimentId);
    if (!experiment) throw new Error(`Experiment not found: ${experimentId}`);
    const parsed = TestCaseSchema.parse(input);
    if (experiment.cases.some(c => c.id === parsed.id)) {
      throw new Error(`Test case already exists: ${parsed.id}`);
    }
    experiment.cases.push(parsed);
    experiment.updatedAt = new Date().toISOString();
    return { ...parsed };
  }

  removeCase(experimentId: string, caseId: string): boolean {
    const experiment = this.experiments.get(experimentId);
    if (!experiment) throw new Error(`Experiment not found: ${experimentId}`);
    const idx = experiment.cases.findIndex(c => c.id === caseId);
    if (idx === -1) throw new Error(`Test case not found: ${caseId}`);
    experiment.cases.splice(idx, 1);
    experiment.updatedAt = new Date().toISOString();
    return true;
  }

  getCases(experimentId: string): TestCase[] {
    const experiment = this.experiments.get(experimentId);
    if (!experiment) throw new Error(`Experiment not found: ${experimentId}`);
    return experiment.cases.map(c => ({ ...c }));
  }

  // ─── Runs ─────────────────────────────────────────────────────

  recordRun(experimentId: string, input: z.input<typeof TestRunSchema>): TestRun {
    const experiment = this.experiments.get(experimentId);
    if (!experiment) throw new Error(`Experiment not found: ${experimentId}`);
    const parsed = TestRunSchema.parse({ ...input, timestamp: input.timestamp ?? new Date().toISOString() });
    experiment.runs.push(parsed);
    experiment.updatedAt = new Date().toISOString();
    return { ...parsed };
  }

  getRuns(experimentId: string): TestRun[] {
    const experiment = this.experiments.get(experimentId);
    if (!experiment) throw new Error(`Experiment not found: ${experimentId}`);
    return experiment.runs.map(r => ({ ...r }));
  }

  getRunsByVariant(experimentId: string, variantLabel: string): TestRun[] {
    const experiment = this.experiments.get(experimentId);
    if (!experiment) throw new Error(`Experiment not found: ${experimentId}`);
    return experiment.runs.filter(r => r.variantLabel === variantLabel).map(r => ({ ...r }));
  }

  // ─── Comparison ───────────────────────────────────────────────

  private average(numbers: number[]): number {
    if (numbers.length === 0) return 0;
    return numbers.reduce((a, b) => a + b, 0) / numbers.length;
  }

  private computeComposite(scores: { quality: number; cost: number; latency: number }, weights: ScoringWeights): number {
    const total = weights.quality + weights.cost + weights.latency;
    if (total === 0) return 0;
    return (scores.quality * weights.quality + (100 - scores.cost) * weights.cost + (100 - scores.latency) * weights.latency) / total;
  }

  compare(experimentId: string, caseId?: string): WinnerResult {
    const experiment = this.experiments.get(experimentId);
    if (!experiment) throw new Error(`Experiment not found: ${experimentId}`);

    const runs = caseId
      ? experiment.runs.filter(r => r.testCaseId === caseId)
      : experiment.runs;

    const runsA = runs.filter(r => r.variantLabel === experiment.variantA.label);
    const runsB = runs.filter(r => r.variantLabel === experiment.variantB.label);

    const avgQA = this.average(runsA.map(r => r.qualityScore));
    const avgQB = this.average(runsB.map(r => r.qualityScore));
    const avgCostA = this.average(runsA.map(r => r.cost));
    const avgCostB = this.average(runsB.map(r => r.cost));
    const avgLatA = this.average(runsA.map(r => r.latencyMs));
    const avgLatB = this.average(runsB.map(r => r.latencyMs));

    const scoresA = { quality: avgQA, cost: avgCostA, latency: avgLatA };
    const scoresB = { quality: avgQB, cost: avgCostB, latency: avgLatB };

    const compositeA = this.computeComposite(scoresA, experiment.scoringWeights);
    const compositeB = this.computeComposite(scoresB, experiment.scoringWeights);

    const totalRuns = runsA.length + runsB.length;
    let confidence: 'low' | 'medium' | 'high' = 'low';
    if (totalRuns >= 20) confidence = 'high';
    else if (totalRuns >= 10) confidence = 'medium';

    const margin = 1;
    let winner: 'A' | 'B' | 'tie';
    if (compositeA > compositeB + margin) { winner = 'A'; }
    else if (compositeB > compositeA + margin) { winner = 'B'; }
    else { winner = 'tie'; }

    return {
      winner,
      scoresA: { ...scoresA, composite: compositeA },
      scoresB: { ...scoresB, composite: compositeB },
      confidence,
      breakdown: {
        quality: { a: avgQA, b: avgQB, diff: avgQA - avgQB },
        cost: { a: avgCostA, b: avgCostB, diff: avgCostA - avgCostB },
        latency: { a: avgLatA, b: avgLatB, diff: avgLatA - avgLatB },
      },
      winnerVariant: winner === 'tie' ? undefined : winner === 'A' ? experiment.variantA : experiment.variantB,
      message: winner === 'tie'
        ? `Tie between ${experiment.variantA.label} and ${experiment.variantB.label}`
        : `${winner === 'A' ? experiment.variantA.label : experiment.variantB.label} wins (composite: ${winner === 'A' ? compositeA.toFixed(1) : compositeB.toFixed(1)} vs ${winner === 'A' ? compositeB.toFixed(1) : compositeA.toFixed(1)})`,
    };
  }

  declareWinner(experimentId: string): WinnerResult {
    const experiment = this.experiments.get(experimentId);
    if (!experiment) throw new Error(`Experiment not found: ${experimentId}`);
    const result = this.compare(experimentId);
    experiment.winner = result.winner;
    experiment.status = 'completed';
    experiment.updatedAt = new Date().toISOString();
    return result;
  }

  // ─── Stats & Health ───────────────────────────────────────────

  getStats(): ABTestStats {
    const all = this.listExperiments();
    const byStatus: Record<string, number> = {};
    let totalRuns = 0;
    let totalQuality = 0;
    let totalCost = 0;
    let totalLatency = 0;
    let qualityCount = 0;

    for (const e of all) {
      byStatus[e.status] = (byStatus[e.status] || 0) + 1;
      for (const r of e.runs) {
        totalRuns++;
        if (r.qualityScore > 0) { totalQuality += r.qualityScore; qualityCount++; }
        totalCost += r.cost;
        totalLatency += r.latencyMs;
      }
    }

    return {
      totalExperiments: all.length,
      byStatus,
      totalRuns,
      avgQualityScore: qualityCount > 0 ? totalQuality / qualityCount : 0,
      avgCost: totalRuns > 0 ? totalCost / totalRuns : 0,
      avgLatencyMs: totalRuns > 0 ? totalLatency / totalRuns : 0,
    };
  }

  getHealth(): ABTestHealth {
    const all = this.listExperiments();
    const active = all.filter(e => e.status === 'running' || e.status === 'draft');
    const completed = all.filter(e => e.status === 'completed');
    const totalRuns = all.reduce((sum, e) => sum + e.runs.length, 0);
    return {
      status: all.length > 0 ? 'healthy' : 'degraded',
      totalExperiments: all.length,
      activeExperiments: active.length,
      completedExperiments: completed.length,
      totalRuns,
    };
  }

  // ─── Data ─────────────────────────────────────────────────────

  exportData(): { experiments: Experiment[] } {
    return {
      experiments: this.listExperiments().map(e => ({ ...e })),
    };
  }

  importData(data: { experiments?: Experiment[] }): { imported: number } {
    let imported = 0;
    if (data.experiments) {
      for (const e of data.experiments) {
        const parsed = ExperimentSchema.parse(e);
        this.experiments.set(parsed.id, parsed);
        imported++;
      }
    }
    return { imported };
  }
}

export const abTestingFramework = new ABTestingFramework();
