import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { AgentConfigSchema, type AgentConfig } from '@/server/agents/agent-config-types';
import type { AgentArchetype } from './types';

const TEMPLATES_DIR = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');

const MANIFEST_PATHS: Record<AgentArchetype, string> = {
  analyst: join(TEMPLATES_DIR, 'analyst', 'agent-manifest.yaml'),
  writer: join(TEMPLATES_DIR, 'writer', 'agent-manifest.yaml'),
  coder: join(TEMPLATES_DIR, 'coder', 'agent-manifest.yaml'),
  support: join(TEMPLATES_DIR, 'support', 'agent-manifest.yaml'),
};

export function loadManifest(archetype: AgentArchetype): AgentConfig {
  const path = MANIFEST_PATHS[archetype];
  if (!path) throw new Error(`Unknown archetype: ${archetype}`);

  const raw = readFileSync(path, 'utf-8');
  const parsed = parse(raw) as Record<string, unknown>;

  const result = AgentConfigSchema.safeParse(parsed);
  if (!result.success) {
    const issues = result.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid manifest for ${archetype}: ${issues}`);
  }

  return result.data;
}

export function loadAllManifests(): Map<AgentArchetype, AgentConfig> {
  const map = new Map<AgentArchetype, AgentConfig>();
  for (const archetype of Object.keys(MANIFEST_PATHS) as AgentArchetype[]) {
    map.set(archetype, loadManifest(archetype));
  }
  return map;
}

export function validateManifest(raw: Record<string, unknown>): { success: true; data: AgentConfig } | { success: false; errors: string[] } {
  const result = AgentConfigSchema.safeParse(raw);
  if (result.success) return { success: true, data: result.data };
  return {
    success: false,
    errors: result.error.issues.map(i => `${i.path.join('.')}: ${i.message}`),
  };
}

export function manifestsExist(): Record<AgentArchetype, boolean> {
  const exists: Record<string, boolean> = {};
  for (const [archetype, path] of Object.entries(MANIFEST_PATHS)) {
    try {
      readFileSync(path, 'utf-8');
      exists[archetype] = true;
    } catch {
      exists[archetype] = false;
    }
  }
  return exists as Record<AgentArchetype, boolean>;
}
