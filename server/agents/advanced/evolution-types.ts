import { z } from 'zod';

export const GenotypeConfigSchema = z.object({
  model: z.string().min(1).max(256),
  systemPrompt: z.string().max(32768).optional(),
  personalityProfileId: z.string().min(1).max(64).optional(),
  toolNames: z.array(z.string().min(1)).max(256).optional(),
  autonomyLevel: z.number().int().refine((v): v is 1 | 2 | 3 => [1, 2, 3].includes(v), { message: 'Must be 1, 2, or 3' }),
  dailyBudget: z.number().nonnegative().default(25),
});
export type GenotypeConfig = z.infer<typeof GenotypeConfigSchema>;

export const GenotypeSchema = z.object({
  id: z.string().min(1).max(64),
  agentId: z.string().min(1).max(64),
  generation: z.number().int().nonnegative(),
  parentIds: z.array(z.string().min(1)).default([]),
  config: GenotypeConfigSchema,
  fitness: z.number().min(0).max(100).nullable().default(null),
  evaluatedAt: z.string().nullable().default(null),
  createdAt: z.string(),
});
export type Genotype = z.infer<typeof GenotypeSchema>;

export type EvolutionStatus = 'running' | 'completed' | 'converged' | 'stagnated';

export const EvolutionRunSchema = z.object({
  id: z.string().min(1).max(64),
  agentId: z.string().min(1).max(64),
  generation: z.number().int().nonnegative().default(0),
  genotypes: z.array(GenotypeSchema).default([]),
  bestFitness: z.number().min(0).max(100).default(0),
  avgFitness: z.number().min(0).max(100).default(0),
  winnerId: z.string().nullable().default(null),
  status: z.enum(['running', 'completed', 'converged', 'stagnated']).default('running'),
  startedAt: z.string(),
  completedAt: z.string().nullable().default(null),
});
export type EvolutionRun = z.infer<typeof EvolutionRunSchema>;

export const EvolutionConfigSchema = z.object({
  populationSize: z.number().int().min(2).max(50).default(6),
  mutationRate: z.number().min(0).max(1).default(0.3),
  crossoverRate: z.number().min(0).max(1).default(0.2),
  tournamentSize: z.number().int().min(2).max(20).default(3),
  eliteCount: z.number().int().min(0).max(10).default(1),
  maxGenerations: z.number().int().min(1).max(100).default(20),
  minFitnessImprovement: z.number().min(0).max(100).default(5),
  stagnationLimit: z.number().int().min(1).max(20).default(3),
  convergenceThreshold: z.number().min(0).max(100).default(95),
});
export type EvolutionConfig = z.infer<typeof EvolutionConfigSchema>;

export const DEFAULT_EVOLUTION_CONFIG: EvolutionConfig = EvolutionConfigSchema.parse({});

export const EvolutionStatsSchema = z.object({
  totalRuns: z.number().int().nonnegative(),
  activeRuns: z.number().int().nonnegative(),
  completedRuns: z.number().int().nonnegative(),
  convergedRuns: z.number().int().nonnegative(),
  stagnatedRuns: z.number().int().nonnegative(),
  totalGenerations: z.number().int().nonnegative(),
  avgGenerationsPerRun: z.number().nonnegative(),
  bestFitnessEver: z.number().min(0).max(100),
});
export type EvolutionStats = z.infer<typeof EvolutionStatsSchema>;

export const EvolutionHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded']),
  totalRuns: z.number().int().nonnegative(),
  activeRuns: z.number().int().nonnegative(),
  totalGenotypes: z.number().int().nonnegative(),
  avgFitness: z.number().min(0).max(100),
});
export type EvolutionHealth = z.infer<typeof EvolutionHealthSchema>;

export const SelectionResultSchema = z.object({
  parents: z.array(GenotypeSchema),
  method: z.enum(['elite', 'tournament']),
});
export type SelectionResult = z.infer<typeof SelectionResultSchema>;

export type MutationOperator = 'model' | 'systemPrompt' | 'personality' | 'tools' | 'autonomy' | 'budget';

export const MutationResultSchema = z.object({
  operator: z.enum(['model', 'systemPrompt', 'personality', 'tools', 'autonomy', 'budget']),
  genotypeId: z.string(),
  description: z.string(),
});
export type MutationResult = z.infer<typeof MutationResultSchema>;

export const CrossoverTypeSchema = z.enum(['singlePoint', 'uniform']);
export type CrossoverType = z.infer<typeof CrossoverTypeSchema>;
