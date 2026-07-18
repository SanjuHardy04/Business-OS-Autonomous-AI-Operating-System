import type { Genotype, SelectionResult } from './evolution-types';

export function eliteSelection(
  genotypes: Genotype[],
  eliteCount: number,
): Genotype[] {
  const evaluated = genotypes.filter(g => g.fitness !== null);
  const sorted = [...evaluated].sort((a, b) => (b.fitness ?? 0) - (a.fitness ?? 0));
  return sorted.slice(0, Math.min(eliteCount, sorted.length));
}

export function tournamentSelection(
  genotypes: Genotype[],
  tournamentSize: number,
): Genotype {
  const evaluated = genotypes.filter(g => g.fitness !== null);
  if (evaluated.length === 0) return genotypes[0];

  const poolSize = Math.min(tournamentSize, evaluated.length);
  const competitors: Genotype[] = [];
  for (let i = 0; i < poolSize; i++) {
    const idx = Math.floor(Math.random() * evaluated.length);
    competitors.push(evaluated[idx]);
  }

  competitors.sort((a, b) => (b.fitness ?? 0) - (a.fitness ?? 0));
  return competitors[0];
}

export function selectParents(
  genotypes: Genotype[],
  eliteCount: number,
  tournamentSize: number,
): SelectionResult {
  const elite = eliteSelection(genotypes, eliteCount);
  const remaining = elite.length;
  const parents: Genotype[] = [...elite];

  while (parents.length < 2) {
    const winner = tournamentSelection(genotypes, tournamentSize);
    if (!parents.some(p => p.id === winner.id)) {
      parents.push(winner);
    }
  }

  return {
    parents,
    method: remaining > 0 ? 'elite' : 'tournament',
  };
}
