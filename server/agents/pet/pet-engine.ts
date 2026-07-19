import { AgentConfigSchema, type AgentConfig } from '../agent-config-types';
import { agentConfigStore } from '../agent-config-store';
import { AgentManifestSchema, type AgentManifest } from '../manifests/manifest-types';
import { manifestToAgentConfig } from '../manifests/manifest-loader';
import { DEFAULT_RUNTIME, DEFAULT_MEMORY, DEFAULT_TRUST, DEFAULT_MCP } from '../manifests/manifest-types';
import { blueprintSystem } from '../blueprint';
import {
  PetSchema,
  PET_CURRENT_VERSION,
  type PetBundle,
  type PetMeta,
  type PetExportOpts,
  type PetImportOpts,
  type PetImportResult,
  type PetValidationResult,
} from './pet-types';

function configToManifest(config: AgentConfig): AgentManifest {
  return AgentManifestSchema.parse({
    ...config,
    runtime: DEFAULT_RUNTIME,
    memory: DEFAULT_MEMORY,
    trust: DEFAULT_TRUST,
    mcp: DEFAULT_MCP,
  });
}

export class PetEngine {
  readonly agentConfigStore = agentConfigStore;

  validatePet(data: unknown): PetValidationResult {
    const result = PetSchema.safeParse(data);
    if (result.success) {
      return { valid: true, errors: [], warnings: [] };
    }
    const errors = result.error.issues.map(
      i => `${i.path.join('.')}: ${i.message}`
    );
    const warnings: string[] = [];
    if (result.error.issues.some(i => i.code === 'unrecognized_keys')) {
      warnings.push('PET contains unrecognized fields that will be ignored');
    }
    return { valid: false, errors, warnings };
  }

  exportAgent(agentId: string, opts: PetExportOpts = {}): PetBundle {
    const config = this.agentConfigStore.get(agentId);
    if (!config) {
      throw new Error(`[PET_EXPORT_FAILED] Agent "${agentId}" not found`);
    }
    const manifest = configToManifest(config);
    const meta: PetMeta = {
      name: config.name,
      description: '',
      author: '',
      exportedAt: new Date().toISOString(),
      sourceAgentId: agentId,
      tags: [],
      appVersion: '',
    };
    const bundle: PetBundle = {
      petVersion: PET_CURRENT_VERSION,
      meta,
      manifest,
    };
    return PetSchema.parse(bundle);
  }

  importPet(data: unknown, opts: PetImportOpts = {}): PetImportResult {
    const parsed = PetSchema.safeParse(data);
    if (!parsed.success) {
      const errors = parsed.error.issues.map(
        i => `${i.path.join('.')}: ${i.message}`
      );
      throw new Error(`[PET_IMPORT_FAILED] Invalid PET: ${errors.join('; ')}`);
    }
    const pet = parsed.data;
    const warnings: string[] = [];
    const manifest: AgentManifest = {
      ...pet.manifest,
      id: opts.id ?? pet.manifest.id,
      name: opts.name ?? pet.manifest.name,
    };
    if (opts.id && this.agentConfigStore.has(opts.id)) {
      warnings.push(`Agent "${opts.id}" already exists — overwriting`);
    }
    const config = manifestToAgentConfig(manifest);
    this.agentConfigStore.save(config);
    return { agentId: config.id, sourceAgentId: pet.meta.sourceAgentId, warnings };
  }

  deployFromPet(data: unknown, opts: PetImportOpts = {}): { agentId: string; warnings: string[] } {
    const result = this.importPet(data, opts);
    blueprintSystem.transition(result.agentId, 'deploy');
    return { agentId: result.agentId, warnings: result.warnings };
  }
}

export const petEngine = new PetEngine();
