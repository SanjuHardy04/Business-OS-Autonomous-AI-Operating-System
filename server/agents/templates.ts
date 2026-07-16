import { z } from 'zod';
import { AgentConfigSchema, type AgentConfig } from './agent-config-types';

export const AgentTemplateSchema = z.object({
  id: z.string().min(1).max(64).regex(/^[a-z0-9-]+$/, 'Template ID must be lowercase alphanumeric with dashes'),
  name: z.string().min(1).max(128),
  role: z.string().min(1).max(512),
  model: z.string().min(1).max(64),
  backupModel: z.string().max(64).optional(),
  autonomyLevel: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  tier: z.enum(['orchestrator', 'head', 'worker']),
  icon: z.string().default('🤖'),
  accentColor: z.string().default('teal'),
  systemPrompt: z.string().max(32768).optional(),
  toolNames: z.array(z.string().min(1)).max(256).optional(),
});
export type AgentTemplate = z.infer<typeof AgentTemplateSchema>;

export interface InstantiateOverrides {
  id?: string;
  name?: string;
  model?: string;
  autonomyLevel?: 1 | 2 | 3;
  toolNames?: string[];
  systemPrompt?: string;
}

export class AgentTemplateLibrary {
  private readonly templates = new Map<string, AgentTemplate>();

  register(t: AgentTemplate): void {
    const parsed = AgentTemplateSchema.parse(t);
    this.templates.set(parsed.id, parsed);
  }

  has(id: string): boolean {
    return this.templates.has(id);
  }

  get(id: string): AgentTemplate | undefined {
    return this.templates.get(id);
  }

  list(): AgentTemplate[] {
    return [...this.templates.values()];
  }

  instantiate(templateId: string, overrides: InstantiateOverrides = {}): AgentConfig {
    const t = this.templates.get(templateId);
    if (!t) {
      throw new Error(`[NO_TEMPLATE] Template "${templateId}" not found`);
    }
    const id = overrides.id ?? `${templateId}-${randomSuffix()}`;
    if (!/^[a-z0-9-]+$/.test(id)) {
      throw new Error(`[BAD_ID] Agent ID "${id}" must be lowercase alphanumeric with dashes`);
    }
    const merged = {
      id,
      name: overrides.name ?? t.name,
      role: t.role,
      model: overrides.model ?? t.model,
      backupModel: t.backupModel,
      autonomyLevel: overrides.autonomyLevel ?? t.autonomyLevel,
      tier: t.tier,
      icon: t.icon,
      accentColor: t.accentColor,
      systemPrompt: overrides.systemPrompt ?? t.systemPrompt,
      toolNames: overrides.toolNames ?? t.toolNames,
    };
    return AgentConfigSchema.parse(merged);
  }
}

export const agentTemplateLibrary = new AgentTemplateLibrary();

export function seedDefaultTemplates(lib: AgentTemplateLibrary = agentTemplateLibrary): void {
  const defaults: AgentTemplate[] = [
    { id: 'ceo', name: 'Chief Executive Agent', role: 'Strategic leadership and top-level decision making', model: 'opus', autonomyLevel: 3, tier: 'orchestrator', icon: '👑', accentColor: 'violet', toolNames: ['web_search', 'file_ops'] },
    { id: 'cto', name: 'Chief Technology Agent', role: 'Technical architecture and engineering oversight', model: 'opus', autonomyLevel: 3, tier: 'orchestrator', icon: '⚙️', accentColor: 'cyan', toolNames: ['code_exec', 'file_ops'] },
    { id: 'manager', name: 'Operations Manager Agent', role: 'Coordinates team workflows and task delegation', model: 'sonnet', autonomyLevel: 2, tier: 'head', icon: '🧭', accentColor: 'blue', toolNames: ['task_queue'] },
    { id: 'worker', name: 'Worker Agent', role: 'Executes defined tasks autonomously', model: 'sonnet', autonomyLevel: 2, tier: 'worker', icon: '🛠️', accentColor: 'teal', toolNames: ['file_ops'] },
    { id: 'researcher', name: 'Research Agent', role: 'Deep research and synthesis', model: 'haiku', autonomyLevel: 1, tier: 'worker', icon: '🔬', accentColor: 'amber', toolNames: ['web_search'] },
  ];
  for (const t of defaults) {
    if (!lib.has(t.id)) lib.register(t);
  }
}

function randomSuffix(): string {
  return Math.random().toString(36).slice(2, 8);
}
