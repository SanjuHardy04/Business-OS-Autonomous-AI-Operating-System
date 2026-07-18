import type { GenotypeConfig, CrossoverType } from './evolution-types';
import { GenotypeConfigSchema } from './evolution-types';
import { createGenotype } from './genotype';

function pickRandom(arr: readonly number[]): number {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function singlePointCrossover(
  parentA: GenotypeConfig,
  parentB: GenotypeConfig,
  agentId: string,
): { child: GenotypeConfig; description: string } {
  const fields = Object.keys(parentA) as (keyof GenotypeConfig)[];
  const point = pickRandom(fields.length > 1 ? [1, 2, 3, 4, 5].filter(i => i < fields.length) : [1]);
  const child: Record<string, unknown> = {};

  for (let i = 0; i < fields.length; i++) {
    const key = fields[i];
    child[key] = i < point ? parentA[key] : parentB[key];
  }

  const validated = GenotypeConfigSchema.parse(child);
  return {
    child: validated,
    description: `singlePoint crossover at field ${point}/${fields.length}`,
  };
}

export function uniformCrossover(
  parentA: GenotypeConfig,
  parentB: GenotypeConfig,
  agentId: string,
  mixRate?: number,
): { child: GenotypeConfig; description: string } {
  const rate = mixRate ?? 0.5;
  const child: Record<string, unknown> = {};
  const changes: string[] = [];

  const fields = Object.keys(parentA) as (keyof GenotypeConfig)[];
  for (const key of fields) {
    const fromA = Math.random() < rate;
    child[key] = fromA ? parentA[key] : parentB[key];
    if (fromA) {
      if (JSON.stringify(parentA[key]) !== JSON.stringify(parentB[key])) {
        changes.push(`from A: ${String(key)}`);
      }
    }
  }

  const validated = GenotypeConfigSchema.parse(child);
  return {
    child: validated,
    description: changes.length > 0
      ? `uniform crossover: ${changes.join(', ')}`
      : 'uniform crossover: parents identical',
  };
}

export const CROSSOVER_OPERATORS: Record<CrossoverType, (a: GenotypeConfig, b: GenotypeConfig, agentId: string) => { child: GenotypeConfig; description: string }> = {
  singlePoint: singlePointCrossover,
  uniform: uniformCrossover,
};

export function applyCrossover(
  parentA: GenotypeConfig,
  parentB: GenotypeConfig,
  agentId: string,
  crossoverType?: CrossoverType,
): { child: GenotypeConfig; description: string } {
  const type = crossoverType ?? 'singlePoint';
  return CROSSOVER_OPERATORS[type](parentA, parentB, agentId);
}
