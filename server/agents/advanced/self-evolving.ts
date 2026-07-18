import { randomUUID } from 'crypto';
import type { AgentConfig } from '../agent-config-types';
import { AgentHealthMonitor } from './health-score';
import { ABTestingFramework } from './ab-testing';
import { FitnessEvaluator } from './fitness';
import { genotypeConfigFromAgentConfig, createGenotype, cloneGenotype } from './genotype';
import { applyRandomMutation, mutateConfig } from './mutation';
import { applyCrossover } from './crossover';
import { selectParents } from './selection';
import { EvolutionRunSchema, DEFAULT_EVOLUTION_CONFIG } from './evolution-types';
import type {
  Genotype, GenotypeConfig, EvolutionConfig, EvolutionRun,
  EvolutionStats, EvolutionHealth, EvolutionStatus, MutationOperator,
} from './evolution-types';

function generateId(): string {
  return randomUUID().slice(0, 8);
}

function now(): string {
  return new Date().toISOString();
}

export type DeployCallback = (agentId: string, config: GenotypeConfig) => void;

export class EvolutionEngine {
  private runs = new Map<string, EvolutionRun>();
  private healthMonitor: AgentHealthMonitor;
  private abTesting: ABTestingFramework;
  private fitnessEvaluator: FitnessEvaluator;
  private evolutionConfig: EvolutionConfig;
  private onDeploy: DeployCallback | null = null;

  constructor(
    healthMonitor: AgentHealthMonitor,
    abTesting: ABTestingFramework,
    config?: Partial<EvolutionConfig>,
  ) {
    this.healthMonitor = healthMonitor;
    this.abTesting = abTesting;
    this.evolutionConfig = config
      ? { ...DEFAULT_EVOLUTION_CONFIG, ...config }
      : DEFAULT_EVOLUTION_CONFIG;
    this.fitnessEvaluator = new FitnessEvaluator(healthMonitor);
  }

  setDeployCallback(callback: DeployCallback): void {
    this.onDeploy = callback;
  }

  startEvolution(agentId: string, agentConfig?: AgentConfig): EvolutionRun {
    const existing = this.runs.get(agentId);
    if (existing && existing.status === 'running') {
      return existing;
    }

    const run = EvolutionRunSchema.parse({
      id: `ev-${generateId()}`,
      agentId,
      generation: 0,
      genotypes: [],
      bestFitness: 0,
      avgFitness: 0,
      winnerId: null,
      status: 'running',
      startedAt: now(),
      completedAt: null,
    });

    const config = agentConfig
      ? genotypeConfigFromAgentConfig(agentConfig)
      : { model: 'gpt-4o', autonomyLevel: 2 as const, dailyBudget: 25 };

    const initialGenotype = createGenotype(agentId, config, { generation: 0, id: `gen-${generateId()}` });
    run.genotypes.push(initialGenotype);

    for (let i = 1; i < this.evolutionConfig.populationSize; i++) {
      const mutated = applyRandomMutation(config, `gen-${generateId()}`, this.evolutionConfig.mutationRate);
      const child = createGenotype(agentId, mutated.genotypeConfig, {
        generation: 0,
        parentIds: [initialGenotype.id],
      });
      run.genotypes.push(child);
    }

    this.runs.set(agentId, run);
    return { ...run };
  }

  tick(agentId: string): EvolutionRun {
    const run = this.runs.get(agentId);
    if (!run) throw new Error(`No evolution run for agent: ${agentId}`);
    if (run.status !== 'running') return { ...run };

    const config = this.evolutionConfig;

    if (run.generation >= config.maxGenerations) {
      run.status = 'completed';
      run.completedAt = now();
      this.runs.set(agentId, run);
      return { ...run };
    }

    const bestBeforeTick = run.bestFitness;

    for (const genotype of run.genotypes) {
      if (genotype.fitness === null) {
        const result = this.fitnessEvaluator.evaluateGenotypeConfig(
          genotype.id,
          agentId,
          genotype.config,
        );
        genotype.fitness = result.combinedScore;
        genotype.evaluatedAt = result.evaluatedAt;
      }
    }

    const evaluated = run.genotypes.filter(g => g.fitness !== null) as (Genotype & { fitness: number })[];
    if (evaluated.length < 2) {
      return { ...run };
    }

    run.bestFitness = Math.max(...evaluated.map(g => g.fitness));
    run.avgFitness = Math.round(evaluated.reduce((s, g) => s + g.fitness, 0) / evaluated.length);

    if (run.bestFitness >= config.convergenceThreshold) {
      const bestGenotype = evaluated.find(g => g.fitness === run.bestFitness);
      if (bestGenotype) run.winnerId = bestGenotype.id;
      run.status = 'converged';
      run.completedAt = now();
      this.runs.set(agentId, run);
      return { ...run };
    }

    const improvement = run.bestFitness - bestBeforeTick;
    if (improvement < config.minFitnessImprovement && run.generation >= config.stagnationLimit) {
      this.injectDiversity(run, config);
    }

    const { parents } = selectParents(evaluated, config.eliteCount, config.tournamentSize);
    const offspringCount = config.populationSize - config.eliteCount;

    for (let i = 0; i < offspringCount; i++) {
      const parentA = parents[Math.floor(Math.random() * parents.length)];
      const parentB = parents[Math.floor(Math.random() * parents.length)];
      let childConfig: GenotypeConfig;
      let childDescription = '';

      if (Math.random() < config.crossoverRate && parentA.id !== parentB.id) {
        const result = applyCrossover(parentA.config, parentB.config, agentId, 'uniform');
        childConfig = result.child;
        childDescription = result.description;
      } else {
        const result = applyRandomMutation(parentA.config, `gen-${generateId()}`, config.mutationRate);
        childConfig = result.genotypeConfig;
        childDescription = result.results.map(r => r.description).join('; ');
      }

      const child = createGenotype(agentId, childConfig, {
        generation: run.generation + 1,
        parentIds: [parentA.id, parentB.id],
      });
      run.genotypes.push(child);
    }

    run.generation++;
    this.runs.set(agentId, run);
    return { ...run };
  }

  private injectDiversity(run: EvolutionRun, config: EvolutionConfig): void {
    const count = Math.max(1, Math.floor(config.populationSize * 0.3));
    for (let i = 0; i < count; i++) {
      const baseConfig = run.genotypes.length > 0
        ? run.genotypes[Math.floor(Math.random() * run.genotypes.length)].config
        : { model: 'gpt-4o', autonomyLevel: 2 as const, dailyBudget: 25 };
      const mutated = applyRandomMutation(baseConfig, `div-${generateId()}`, 0.8);
      const diveristyGenotype = createGenotype(run.agentId, mutated.genotypeConfig, {
        generation: run.generation,
        parentIds: [],
      });
      run.genotypes.push(diveristyGenotype);
    }
  }

  deploy(agentId: string, genotypeConfig: GenotypeConfig): boolean {
    if (!this.onDeploy) return false;
    this.onDeploy(agentId, genotypeConfig);
    const run = this.runs.get(agentId);
    if (run) {
      run.status = 'completed';
      run.completedAt = now();
      this.runs.set(agentId, run);
    }
    return true;
  }

  deployBest(agentId: string): boolean {
    const run = this.runs.get(agentId);
    if (!run) return false;

    const evaluated = run.genotypes.filter(g => g.fitness !== null);
    if (evaluated.length === 0) return false;

    const best = evaluated.reduce((a, b) => ((a.fitness ?? 0) > (b.fitness ?? 0) ? a : b));
    return this.deploy(agentId, best.config);
  }

  getStatus(agentId: string): EvolutionRun | null {
    const run = this.runs.get(agentId);
    return run ? { ...run } : null;
  }

  getHistory(): EvolutionRun[] {
    return Array.from(this.runs.values()).map(r => ({ ...r }));
  }

  converge(agentId: string): EvolutionRun {
    const run = this.runs.get(agentId);
    if (!run) throw new Error(`No evolution run for agent: ${agentId}`);
    run.status = 'converged';
    run.completedAt = now();
    this.runs.set(agentId, run);
    return { ...run };
  }

  removeRun(agentId: string): boolean {
    return this.runs.delete(agentId);
  }

  getConfig(): EvolutionConfig {
    return { ...this.evolutionConfig };
  }

  updateConfig(config: Partial<EvolutionConfig>): void {
    this.evolutionConfig = { ...this.evolutionConfig, ...config };
  }

  getStats(): EvolutionStats {
    const allRuns = Array.from(this.runs.values());
    const completed = allRuns.filter(r => r.status !== 'running');
    const converged = allRuns.filter(r => r.status === 'converged');
    const stagnated = allRuns.filter(r => r.status === 'stagnated');
    const totalGenerations = allRuns.reduce((s, r) => s + r.generation, 0);
    const bestFitnessEver = allRuns.length > 0
      ? Math.max(...allRuns.map(r => r.bestFitness))
      : 0;

    return {
      totalRuns: allRuns.length,
      activeRuns: allRuns.filter(r => r.status === 'running').length,
      completedRuns: completed.length,
      convergedRuns: converged.length,
      stagnatedRuns: stagnated.length,
      totalGenerations,
      avgGenerationsPerRun: allRuns.length > 0
        ? Math.round((totalGenerations / allRuns.length) * 100) / 100
        : 0,
      bestFitnessEver,
    };
  }

  getHealth(): EvolutionHealth {
    const allRuns = Array.from(this.runs.values());
    const totalGenotypes = allRuns.reduce((s, r) => s + r.genotypes.length, 0);
    const scores = allRuns.flatMap(r => r.genotypes.map(g => g.fitness).filter((f): f is number => f !== null));
    const avgFitness = scores.length > 0
      ? Math.round(scores.reduce((s, f) => s + f, 0) / scores.length)
      : 100;

    return {
      status: avgFitness >= 40 ? 'healthy' : 'degraded',
      totalRuns: allRuns.length,
      activeRuns: allRuns.filter(r => r.status === 'running').length,
      totalGenotypes,
      avgFitness,
    };
  }

  exportData(): { runs: EvolutionRun[]; config: EvolutionConfig } {
    return {
      runs: Array.from(this.runs.values()).map(r => ({ ...r })),
      config: this.evolutionConfig,
    };
  }

  reset(): void {
    this.runs.clear();
  }

  importData(data: { runs?: EvolutionRun[]; config?: EvolutionConfig }): { importedRuns: number } {
    let importedRuns = 0;
    if (data.runs) {
      for (const run of data.runs) {
        const parsed = EvolutionRunSchema.parse(run);
        this.runs.set(parsed.agentId, parsed);
        importedRuns++;
      }
    }
    if (data.config) {
      this.evolutionConfig = data.config;
    }
    return { importedRuns };
  }
}
