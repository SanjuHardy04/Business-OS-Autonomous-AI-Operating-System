import { AgentHealthMonitor } from './health-score';
import type { GenotypeConfig } from './evolution-types';

const DEFAULT_STABILITY_RUNS = 3;

export interface FitnessConfig {
  stabilityRuns: number;
}

export interface FitnessResult {
  fitness: number;
  rawScores: number[];
  stabilityBonus: number;
  combinedScore: number;
  evaluatedAt: string;
}

export class FitnessEvaluator {
  private healthMonitor: AgentHealthMonitor;

  constructor(healthMonitor: AgentHealthMonitor, private config: FitnessConfig = { stabilityRuns: DEFAULT_STABILITY_RUNS }) {
    this.healthMonitor = healthMonitor;
  }

  evaluateGenotypeConfig(
    genotypeId: string,
    agentId: string,
    _config: GenotypeConfig,
    simulateRuns?: Array<{ success: boolean; latencyMs: number; cost: number }>,
  ): FitnessResult {
    const runs = simulateRuns ?? [
      { success: true, latencyMs: 500 + Math.random() * 2000, cost: 0.01 + Math.random() * 0.1 },
      { success: true, latencyMs: 600 + Math.random() * 1500, cost: 0.02 + Math.random() * 0.08 },
      { success: true, latencyMs: 400 + Math.random() * 2500, cost: 0.01 + Math.random() * 0.12 },
    ];

    const rawScores: number[] = [];
    for (const run of runs) {
      const record = this.healthMonitor.recordRun(genotypeId, run.success, run.latencyMs, run.cost);
      rawScores.push(record.score);
    }

    const avgScore = rawScores.reduce((s, v) => s + v, 0) / rawScores.length;
    const variance = rawScores.reduce((s, v) => s + (v - avgScore) ** 2, 0) / rawScores.length;
    const stdDev = Math.sqrt(variance);
    const stabilityBonus = Math.max(0, 20 - stdDev);

    const combinedScore = Math.round(avgScore * 0.6 + stabilityBonus * 0.4);

    return {
      fitness: Math.round(avgScore),
      rawScores,
      stabilityBonus: Math.round(stabilityBonus),
      combinedScore: Math.min(100, Math.max(0, combinedScore)),
      evaluatedAt: new Date().toISOString(),
    };
  }

  getConfig(): FitnessConfig {
    return { ...this.config };
  }

  setConfig(config: Partial<FitnessConfig>): void {
    if (config.stabilityRuns !== undefined) {
      this.config.stabilityRuns = config.stabilityRuns;
    }
  }
}
