import { AgentManifest, AgentManifestSchema } from './manifest-types';
import { AgentConfigSchema, type AgentConfig } from '../agent-config-types';
import { ManifestStore } from './manifest-store';

export function manifestToAgentConfig(manifest: AgentManifest): AgentConfig {
  return AgentConfigSchema.parse({
    id: manifest.id,
    name: manifest.name,
    role: manifest.role,
    model: manifest.model,
    backupModel: manifest.backupModel,
    autonomyLevel: manifest.autonomyLevel,
    tier: manifest.tier,
    departmentId: manifest.departmentId,
    departmentHeadId: manifest.departmentHeadId,
    dailyBudget: manifest.dailyBudget,
    icon: manifest.icon,
    accentColor: manifest.accentColor,
    systemPrompt: manifest.systemPrompt,
    toolNames: manifest.toolNames,
    useSystemKey: manifest.useSystemKey,
    apiKey: manifest.apiKey,
  });
}

export async function loadAllManifests(store: ManifestStore): Promise<AgentConfig[]> {
  await store.reload();
  return store.list().map(manifestToAgentConfig);
}

export async function loadManifestById(store: ManifestStore, id: string): Promise<AgentConfig | null> {
  await store.reload();
  const manifest = store.get(id);
  if (!manifest) return null;
  return manifestToAgentConfig(manifest);
}

export { ManifestStore, AgentManifestSchema };
export type { AgentManifest };
