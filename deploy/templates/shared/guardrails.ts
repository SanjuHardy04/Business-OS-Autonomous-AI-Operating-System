import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AgentArchetype, GuardrailsConfig } from './types';

const TEMPLATES_DIR = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');

const GUARDRAIL_PATHS: Record<AgentArchetype, string> = {
  analyst: join(TEMPLATES_DIR, 'analyst', 'guardrails.json'),
  writer: join(TEMPLATES_DIR, 'writer', 'guardrails.json'),
  coder: join(TEMPLATES_DIR, 'coder', 'guardrails.json'),
  support: join(TEMPLATES_DIR, 'support', 'guardrails.json'),
};

export function loadGuardrails(archetype: AgentArchetype): GuardrailsConfig {
  const path = GUARDRAIL_PATHS[archetype];
  if (!path) throw new Error(`Unknown archetype: ${archetype}`);

  const raw = readFileSync(path, 'utf-8');
  return JSON.parse(raw) as GuardrailsConfig;
}

export function loadAllGuardrails(): Map<AgentArchetype, GuardrailsConfig> {
  const map = new Map<AgentArchetype, GuardrailsConfig>();
  for (const archetype of Object.keys(GUARDRAIL_PATHS) as AgentArchetype[]) {
    map.set(archetype, loadGuardrails(archetype));
  }
  return map;
}

export function validateGuardrails(config: GuardrailsConfig): string[] {
  const errors: string[] = [];
  if (config.rateLimit < 1) errors.push('rateLimit must be >= 1');
  if (config.maxTokensPerRequest < 128) errors.push('maxTokensPerRequest must be >= 128');
  if (config.maxConcurrentRequests < 1) errors.push('maxConcurrentRequests must be >= 1');
  if (!config.allowedDomains || config.allowedDomains.length === 0) errors.push('allowedDomains must not be empty');
  return errors;
}
