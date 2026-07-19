import { z } from 'zod';

// ─── Parameter Config ────────────────────────────────────────────

const FloatParameterSchema = z.object({
  name: z.string().min(1),
  type: z.literal('float'),
  min: z.number().nonnegative(),
  max: z.number(),
  step: z.number().positive(),
  values: z.null().optional(),
}).refine(p => p.min <= p.max, { message: 'min must be <= max' });

const IntegerParameterSchema = z.object({
  name: z.string().min(1),
  type: z.literal('integer'),
  min: z.number().int().nonnegative(),
  max: z.number().int(),
  step: z.number().int().positive(),
  values: z.null().optional(),
}).refine(p => p.min <= p.max, { message: 'min must be <= max' });

const CategoricalParameterSchema = z.object({
  name: z.string().min(1),
  type: z.literal('categorical'),
  min: z.null().optional(),
  max: z.null().optional(),
  step: z.null().optional(),
  values: z.array(z.string()).min(1),
});

const ParameterConfigSchema = z.discriminatedUnion('type', [
  FloatParameterSchema,
  IntegerParameterSchema,
  CategoricalParameterSchema,
]);
export type ParameterConfig = z.infer<typeof ParameterConfigSchema>;

// ─── ResearchProgram ──────────────────────────────────────────────

export const ResearchProgramSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(128),
  description: z.string().default(''),
  parameters: z.array(ParameterConfigSchema).min(1),
  searchStrategy: z.enum(['grid', 'random', 'bayesian']).default('grid'),
  objectiveMetric: z.string().min(1),
  constraints: z.array(z.unknown()).default([]),
  maxConfigs: z.number().int().min(1).max(1000).default(50),
});
export type ResearchProgram = z.infer<typeof ResearchProgramSchema>;
export type CreateResearchProgramInput = z.input<typeof ResearchProgramSchema>;

// ─── Experiment Config ────────────────────────────────────────────

export const ExperimentConfigSchema = z.object({
  id: z.string().min(1).max(64),
  programId: z.string().min(1).max(64),
  params: z.record(z.string(), z.union([z.number(), z.string()])),
  labels: z.record(z.string(), z.string()).default({}),
});
export type ExperimentConfig = z.infer<typeof ExperimentConfigSchema>;

// ─── Research AB Test Result ──────────────────────────────────────

export const ResearchABTestResultSchema = z.object({
  winner: z.enum(['baseline', 'new', 'tie']),
  scoresBaseline: z.object({
    quality: z.number(),
    cost: z.number(),
    latency: z.number(),
    composite: z.number(),
  }),
  scoresNew: z.object({
    quality: z.number(),
    cost: z.number(),
    latency: z.number(),
    composite: z.number(),
  }),
  confidence: z.enum(['low', 'medium', 'high']),
  breakdown: z.object({
    quality: z.object({ baseline: z.number(), new: z.number(), diff: z.number() }),
    cost: z.object({ baseline: z.number(), new: z.number(), diff: z.number() }),
    latency: z.object({ baseline: z.number(), new: z.number(), diff: z.number() }),
  }),
  message: z.string(),
});
export type ResearchABTestResult = z.infer<typeof ResearchABTestResultSchema>;

// ─── Research Run ─────────────────────────────────────────────────

export const ResearchRunSchema = z.object({
  id: z.string().min(1).max(64),
  programId: z.string().min(1).max(64),
  configId: z.string().min(1).max(64),
  experimentId: z.string().default(''),
  config: ExperimentConfigSchema,
  abTestResult: ResearchABTestResultSchema.optional(),
  compositeScore: z.number().default(0),
  durationMs: z.number().default(0),
  timestamp: z.string().default(() => new Date().toISOString()),
});
export type ResearchRun = z.infer<typeof ResearchRunSchema>;

// ─── Convergence State ────────────────────────────────────────────

export const ConvergenceStateSchema = z.object({
  bestConfigId: z.string(),
  bestScore: z.number(),
  iterationsWithoutImprovement: z.number().int().nonnegative().default(0),
  stallLimit: z.number().int().positive(),
  maxIterations: z.number().int().positive(),
  iteration: z.number().int().nonnegative().default(0),
  converged: z.boolean().default(false),
}).transform((data) => {
  const converged = data.iterationsWithoutImprovement >= data.stallLimit || data.iteration >= data.maxIterations;
  return { ...data, converged };
});
export type ConvergenceState = z.infer<typeof ConvergenceStateSchema>;

// ─── Research Agent Config ────────────────────────────────────────

export const ResearchAgentConfigSchema = z.object({
  maxParallelRuns: z.number().int().min(1).default(4),
  convergenceThreshold: z.number().nonnegative().default(1),
  stallLimit: z.number().int().positive().default(5),
  maxIterations: z.number().int().positive().default(20),
});
export type ResearchAgentConfig = z.infer<typeof ResearchAgentConfigSchema>;

export const DEFAULT_RESEARCH_AGENT_CONFIG: ResearchAgentConfig = {
  maxParallelRuns: 4,
  convergenceThreshold: 1,
  stallLimit: 5,
  maxIterations: 20,
};

// ─── Config Generator ─────────────────────────────────────────────

let _configCounter = 0;

function generateConfigId(): string {
  _configCounter++;
  return `cfg-${Date.now().toString(36)}-${_configCounter}`;
}

function getParameterValues(param: ParameterConfig): (number | string)[] {
  if (param.type === 'categorical') {
    return param.values;
  }
  const values: number[] = [];
  let current = param.min;
  while (current <= param.max) {
    values.push(param.type === 'integer' ? Math.round(current) : Math.round(current * 1e10) / 1e10);
    current += param.step;
    if (values.length > 10000) break;
  }
  return values;
}

function cartesianProduct(arrays: (number | string)[][]): (number | string)[][] {
  if (arrays.length === 0) return [];
  return arrays.reduce<(number | string)[][]>((acc, curr) => {
    const result: (number | string)[][] = [];
    for (const a of acc) {
      for (const c of curr) {
        result.push([...a, c]);
      }
    }
    return result;
  }, [[]]);
}

export function generateConfigs(program: ResearchProgram): ExperimentConfig[] {
  if (program.parameters.length === 0) {
    throw new Error('Program must have at least one parameter');
  }

  if (program.searchStrategy === 'grid') {
    const allValues = program.parameters.map(getParameterValues);
    const combinations = cartesianProduct(allValues);

    const capped = combinations.slice(0, program.maxConfigs);

    return capped.map((combo) => {
      const params: Record<string, number | string> = {};
      const labels: Record<string, string> = {};
      program.parameters.forEach((param, i) => {
        const val = combo[i];
        params[param.name] = val;
        labels[param.name] = String(val);
      });
      return ExperimentConfigSchema.parse({
        id: generateConfigId(),
        programId: program.id,
        params,
        labels,
      });
    });
  }

  if (program.searchStrategy === 'random') {
    const allValues = program.parameters.map(getParameterValues);
    const configs: ExperimentConfig[] = [];
    const seen = new Set<string>();

    let attempts = 0;
    while (configs.length < program.maxConfigs && attempts < program.maxConfigs * 10) {
      attempts++;
      const combo = allValues.map(vals => vals[Math.floor(Math.random() * vals.length)]);
      const key = combo.join('::');
      if (seen.has(key)) continue;
      seen.add(key);

      const params: Record<string, number | string> = {};
      const labels: Record<string, string> = {};
      program.parameters.forEach((param, i) => {
        const val = combo[i];
        params[param.name] = val;
        labels[param.name] = String(val);
      });
      configs.push(ExperimentConfigSchema.parse({
        id: generateConfigId(),
        programId: program.id,
        params,
        labels,
      }));
    }

    return configs;
  }

  throw new Error(`Unsupported search strategy: ${program.searchStrategy}`);
}

// ─── Stats & Health ───────────────────────────────────────────────

export const ResearchAgentStatsSchema = z.object({
  totalPrograms: z.number().int().nonnegative(),
  totalRuns: z.number().int().nonnegative(),
  totalExperiments: z.number().int().nonnegative(),
  completedPrograms: z.number().int().nonnegative(),
  convergedPrograms: z.number().int().nonnegative(),
  avgIterationsPerProgram: z.number().nonnegative(),
  bestScoreEver: z.number(),
});
export type ResearchAgentStats = z.infer<typeof ResearchAgentStatsSchema>;

export const ResearchAgentHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded']),
  totalPrograms: z.number().int().nonnegative(),
  activePrograms: z.number().int().nonnegative(),
  convergedPrograms: z.number().int().nonnegative(),
  totalExperiments: z.number().int().nonnegative(),
});
export type ResearchAgentHealth = z.infer<typeof ResearchAgentHealthSchema>;

// ─── Engine ────────────────────────────────────────────────────────

import type { ABTestingFramework as ABTestingFrameworkType } from './ab-testing';

let _runCounter = 0;

function generateRunId(): string {
  _runCounter++;
  return `rr-${Date.now().toString(36)}-${_runCounter}`;
}

function now(): string {
  return new Date().toISOString();
}

export class ResearchAgentEngine {
  private programs = new Map<string, ResearchProgram>();
  private configs = new Map<string, ExperimentConfig>();
  private runs = new Map<string, ResearchRun>();
  private convergence = new Map<string, ConvergenceState>();
  private abTesting: ABTestingFrameworkType;
  public config: ResearchAgentConfig;

  constructor(abTesting: ABTestingFrameworkType, config?: Partial<ResearchAgentConfig>) {
    this.abTesting = abTesting;
    this.config = config ? { ...DEFAULT_RESEARCH_AGENT_CONFIG, ...config } : DEFAULT_RESEARCH_AGENT_CONFIG;
  }

  // ─── Program CRUD ─────────────────────────────────────────────

  setProgram(input: CreateResearchProgramInput): ResearchProgram {
    const parsed = ResearchProgramSchema.parse(input);
    this.programs.set(parsed.id, parsed);
    if (!this.convergence.has(parsed.id)) {
      this.convergence.set(parsed.id, ConvergenceStateSchema.parse({
        bestConfigId: '',
        bestScore: 0,
        stallLimit: this.config.stallLimit,
        maxIterations: this.config.maxIterations,
      }));
    }
    return { ...parsed };
  }

  getProgram(id: string): ResearchProgram | undefined {
    const p = this.programs.get(id);
    return p ? { ...p } : undefined;
  }

  removeProgram(id: string): boolean {
    if (!this.programs.has(id)) return false;
    this.programs.delete(id);
    this.convergence.delete(id);
    return true;
  }

  listPrograms(): ResearchProgram[] {
    return Array.from(this.programs.values()).map(p => ({ ...p }));
  }

  // ─── Run ─────────────────────────────────────────────────────

  async run(programId: string): Promise<ResearchRun[]> {
    const program = this.programs.get(programId);
    if (!program) throw new Error(`Program not found: ${programId}`);

    const cvg = this.convergence.get(programId)!;
    cvg.iteration++;

    const configs = generateConfigs(program);
    const newRuns: ResearchRun[] = [];

    for (const config of configs) {
      this.configs.set(config.id, config);

      const run: ResearchRun = ResearchRunSchema.parse({
        id: generateRunId(),
        programId,
        configId: config.id,
        experimentId: '',
        config,
      });

      this.runs.set(run.id, run);
      newRuns.push(run);
    }

    this.convergence.set(programId, cvg);
    return newRuns.map(r => ({ ...r }));
  }

  getRuns(programId?: string): ResearchRun[] {
    const all = Array.from(this.runs.values());
    if (programId) return all.filter(r => r.programId === programId).map(r => ({ ...r }));
    return all.map(r => ({ ...r }));
  }

  getRun(id: string): ResearchRun | undefined {
    const r = this.runs.get(id);
    return r ? { ...r } : undefined;
  }

  // ─── Results ─────────────────────────────────────────────────

  recordResult(programId: string, configId: string, abTestResult: ResearchABTestResult): void {
    const config = this.configs.get(configId);
    if (!config) throw new Error(`Config not found: ${configId}`);

    const matchingRuns = Array.from(this.runs.values())
      .filter(r => r.programId === programId && r.configId === configId);

    if (matchingRuns.length === 0) throw new Error(`No run found for config: ${configId}`);

    const updated = {
      ...matchingRuns[0],
      abTestResult,
      compositeScore: abTestResult.scoresNew.composite,
    };
    this.runs.set(updated.id, updated);
  }

  // ─── Analysis ────────────────────────────────────────────────

  analyze(programId: string): ConvergenceState {
    const cvg = this.convergence.get(programId);
    if (!cvg) throw new Error(`No convergence state for program: ${programId}`);

    const programRuns = this.getRuns(programId).filter(r => r.abTestResult);
    if (programRuns.length === 0) return { ...cvg };

    const best = programRuns.reduce((a, b) => (a.compositeScore > b.compositeScore ? a : b));

    if (best.compositeScore > cvg.bestScore) {
      const improvement = best.compositeScore - cvg.bestScore;
      if (improvement < this.config.convergenceThreshold) {
        cvg.iterationsWithoutImprovement++;
      } else {
        cvg.bestConfigId = best.configId;
        cvg.bestScore = best.compositeScore;
        cvg.iterationsWithoutImprovement = 0;
      }
    } else {
      cvg.iterationsWithoutImprovement++;
    }

    if (cvg.iterationsWithoutImprovement >= cvg.stallLimit) {
      cvg.converged = true;
    }
    if (cvg.iteration >= cvg.maxIterations) {
      cvg.converged = true;
    }

    this.convergence.set(programId, cvg);
    return { ...cvg };
  }

  // ─── Getters ─────────────────────────────────────────────────

  getOptimalConfig(programId: string): ExperimentConfig | null {
    const cvg = this.convergence.get(programId);
    if (!cvg || !cvg.bestConfigId) return null;
    const config = this.configs.get(cvg.bestConfigId);
    return config ? { ...config } : null;
  }

  getConvergence(programId: string): ConvergenceState {
    const cvg = this.convergence.get(programId);
    if (!cvg) {
      return ConvergenceStateSchema.parse({
        bestConfigId: '',
        bestScore: 0,
        stallLimit: this.config.stallLimit,
        maxIterations: this.config.maxIterations,
      });
    }
    return { ...cvg };
  }

  // ─── Stats & Health ──────────────────────────────────────────

  getStats(): ResearchAgentStats {
    const allPrograms = this.listPrograms();
    const allRuns = Array.from(this.runs.values());
    const convergedPrograms = Array.from(this.convergence.values()).filter(c => c.converged);
    const avgIters = allPrograms.length > 0
      ? Array.from(this.convergence.values()).reduce((s, c) => s + c.iteration, 0) / allPrograms.length
      : 0;
    const bestEver = allRuns.length > 0
      ? Math.max(...allRuns.map(r => r.compositeScore))
      : 0;

    return {
      totalPrograms: allPrograms.length,
      totalRuns: allRuns.length,
      totalExperiments: allRuns.length,
      completedPrograms: convergedPrograms.length,
      convergedPrograms: convergedPrograms.length,
      avgIterationsPerProgram: avgIters,
      bestScoreEver: bestEver,
    };
  }

  getHealth(): ResearchAgentHealth {
    const allPrograms = this.listPrograms();
    const allConverged = Array.from(this.convergence.values()).filter(c => c.converged);
    return {
      status: allPrograms.length > 0 ? 'healthy' : 'degraded',
      totalPrograms: allPrograms.length,
      activePrograms: allPrograms.length - allConverged.length,
      convergedPrograms: allConverged.length,
      totalExperiments: this.runs.size,
    };
  }

  // ─── Data ────────────────────────────────────────────────────

  exportData(): {
    programs: ResearchProgram[];
    configs: ExperimentConfig[];
    runs: ResearchRun[];
    convergence: ConvergenceState[];
    engineConfig: ResearchAgentConfig;
  } {
    return {
      programs: this.listPrograms(),
      configs: Array.from(this.configs.values()).map(c => ({ ...c })),
      runs: Array.from(this.runs.values()).map(r => ({ ...r })),
      convergence: Array.from(this.convergence.values()).map(c => ({ ...c })),
      engineConfig: { ...this.config },
    };
  }

  importData(data: {
    programs?: ResearchProgram[];
    configs?: ExperimentConfig[];
    runs?: ResearchRun[];
    convergence?: ConvergenceState[];
    engineConfig?: ResearchAgentConfig;
  }): { imported: number } {
    let imported = 0;
    if (data.programs) {
      for (const p of data.programs) {
        const parsed = ResearchProgramSchema.parse(p);
        this.programs.set(parsed.id, parsed);
        imported++;
      }
    }
    if (data.configs) {
      for (const c of data.configs) {
        const parsed = ExperimentConfigSchema.parse(c);
        this.configs.set(parsed.id, parsed);
      }
    }
    if (data.runs) {
      for (const r of data.runs) {
        const parsed = ResearchRunSchema.parse(r);
        this.runs.set(parsed.id, parsed);
      }
    }
    if (data.convergence) {
      for (const c of data.convergence) {
        const parsed = ConvergenceStateSchema.parse(c);
        this.convergence.set(parsed.bestConfigId, parsed);
      }
    }
    if (data.engineConfig) {
      this.config = data.engineConfig;
    }
    return { imported };
  }
}
