import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { z } from 'zod';
import type { CronTaskSpec } from './types';

export const ScheduleDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().default(''),
  category: z.string().default('uncategorized'),
  priority: z.number().int().min(1).max(5).default(3),
  agentId: z.string().min(1),
  cronExpression: z.string().min(1),
  input: z.record(z.string(), z.unknown()).default({}),
  tags: z.array(z.string()).default([]),
  enabled: z.boolean().default(true),
  maxRuns: z.number().int().nonnegative().optional(),
});

export type ScheduleDefinition = z.infer<typeof ScheduleDefinitionSchema>;

let cachedDefinitions: ScheduleDefinition[] | null = null;

function getJsonPath(): string {
  return join(__dirname, 'schedules.json');
}

export function loadSchedules(): ScheduleDefinition[] {
  if (cachedDefinitions) return cachedDefinitions;
  const filePath = getJsonPath();
  if (!existsSync(filePath)) {
    cachedDefinitions = [];
    return cachedDefinitions;
  }
  const raw = readFileSync(filePath, 'utf-8');
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error('schedules.json must be a JSON array');
  }
  const result = z.array(ScheduleDefinitionSchema).safeParse(parsed);
  if (!result.success) {
    throw new Error(`schedules.json validation failed: ${result.error.message}`);
  }
  cachedDefinitions = result.data;
  return cachedDefinitions;
}

export function getScheduleById(id: string): ScheduleDefinition | undefined {
  return loadSchedules().find(s => s.id === id);
}

export function getSchedulesByCategory(category: string): ScheduleDefinition[] {
  return loadSchedules().filter(s => s.category === category);
}

export function getSchedulesByAgent(agentId: string): ScheduleDefinition[] {
  return loadSchedules().filter(s => s.agentId === agentId);
}

export function getSchedulesByTag(tag: string): ScheduleDefinition[] {
  return loadSchedules().filter(s => s.tags.includes(tag));
}

export function getEnabledSchedules(): ScheduleDefinition[] {
  return loadSchedules().filter(s => s.enabled);
}

export function scheduleToCronTaskSpec(def: ScheduleDefinition): CronTaskSpec {
  return {
    name: def.id,
    agentId: def.agentId,
    cronExpression: def.cronExpression,
    input: def.input,
    enabled: def.enabled,
    ...(def.maxRuns !== undefined ? { maxRuns: def.maxRuns } : {}),
    metadata: {
      scheduleId: def.id,
      displayName: def.name,
      description: def.description,
      category: def.category,
      priority: def.priority,
      tags: def.tags.join(','),
    },
  };
}

export function loadCronTaskSpecs(): CronTaskSpec[] {
  return loadSchedules().map(scheduleToCronTaskSpec);
}

export function invalidateCache(): void {
  cachedDefinitions = null;
}
