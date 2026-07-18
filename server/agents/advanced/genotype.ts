import { randomUUID } from 'crypto';
import type { AgentConfig } from '../agent-config-types';
import { GenotypeConfigSchema, GenotypeSchema } from './evolution-types';
import type { Genotype, GenotypeConfig } from './evolution-types';

function generateId(): string {
  return randomUUID().slice(0, 8);
}

function now(): string {
  return new Date().toISOString();
}

export function genotypeConfigFromAgentConfig(config: AgentConfig): GenotypeConfig {
  return GenotypeConfigSchema.parse({
    model: config.model,
    systemPrompt: config.systemPrompt,
    personalityProfileId: config.personalityProfileId,
    toolNames: config.toolNames,
    autonomyLevel: config.autonomyLevel,
    dailyBudget: config.dailyBudget,
  });
}

export function createGenotype(
  agentId: string,
  config: GenotypeConfig,
  overrides?: { generation?: number; parentIds?: string[]; id?: string },
): Genotype {
  return GenotypeSchema.parse({
    id: overrides?.id ?? `gen-${generateId()}`,
    agentId,
    generation: overrides?.generation ?? 0,
    parentIds: overrides?.parentIds ?? [],
    config,
    fitness: null,
    evaluatedAt: null,
    createdAt: now(),
  });
}

export function cloneGenotype(genotype: Genotype, overrides?: Partial<Genotype>): Genotype {
  return GenotypeSchema.parse({
    ...genotype,
    id: overrides?.id ?? `gen-${generateId()}`,
    generation: overrides?.generation ?? genotype.generation + 1,
    parentIds: overrides?.parentIds ?? [genotype.id],
    config: { ...genotype.config },
    fitness: overrides?.fitness ?? null,
    evaluatedAt: overrides?.evaluatedAt ?? null,
    createdAt: now(),
  });
}

export function serializeGenotype(genotype: Genotype): string {
  return JSON.stringify(genotype);
}

export function deserializeGenotype(json: string): Genotype {
  const parsed = JSON.parse(json);
  return GenotypeSchema.parse(parsed);
}

export function genotypeConfigDiff(a: GenotypeConfig, b: GenotypeConfig): string[] {
  const changes: string[] = [];
  if (a.model !== b.model) changes.push(`model: ${a.model} → ${b.model}`);
  if (a.systemPrompt !== b.systemPrompt) changes.push('systemPrompt');
  if (a.personalityProfileId !== b.personalityProfileId) changes.push(`personality: ${a.personalityProfileId ?? 'none'} → ${b.personalityProfileId ?? 'none'}`);
  if (JSON.stringify(a.toolNames ?? []) !== JSON.stringify(b.toolNames ?? [])) changes.push(`tools: ${JSON.stringify(a.toolNames ?? [])} → ${JSON.stringify(b.toolNames ?? [])}`);
  if (a.autonomyLevel !== b.autonomyLevel) changes.push(`autonomy: ${a.autonomyLevel} → ${b.autonomyLevel}`);
  if (a.dailyBudget !== b.dailyBudget) changes.push(`budget: ${a.dailyBudget} → ${b.dailyBudget}`);
  return changes;
}

export function isValidGenotypeConfig(config: unknown): config is GenotypeConfig {
  return GenotypeConfigSchema.safeParse(config).success;
}
