import { z } from 'zod';

// ─── Schemas ──────────────────────────────────────────────────────

export const AgentRoleSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(128),
  description: z.string().default(''),
  personalityProfileRef: z.string().default(''),
  capabilities: z.array(z.string()).default([]),
  count: z.object({
    min: z.number().int().nonnegative(),
    max: z.number().int().nonnegative(),
    default: z.number().int().nonnegative(),
  }).default({ min: 1, max: 1, default: 1 }),
});
export type AgentRole = z.infer<typeof AgentRoleSchema>;
export type CreateAgentRoleInput = z.input<typeof AgentRoleSchema>;

export const TeamTemplateSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(128),
  description: z.string().default(''),
  icon: z.string().default('users'),
  category: z.string().default('general'),
  tags: z.array(z.string()).default([]),
  roles: z.array(AgentRoleSchema).default([]),
  config: z.record(z.string(), z.unknown()).default({}),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});
export type TeamTemplate = z.infer<typeof TeamTemplateSchema>;
export type CreateTeamTemplateInput = z.input<typeof TeamTemplateSchema>;

export const SpawnRequestSchema = z.object({
  templateId: z.string().min(1),
  teamName: z.string().min(1).max(128).optional(),
  roleOverrides: z.record(z.string(), z.record(z.string(), z.unknown())).optional(),
});
export type SpawnRequest = z.input<typeof SpawnRequestSchema>;

export const SpawnResultSchema = z.object({
  success: z.boolean(),
  teamId: z.string(),
  teamName: z.string(),
  templateId: z.string(),
  templateName: z.string(),
  roles: z.array(z.object({
    roleId: z.string(),
    roleName: z.string(),
    agentId: z.string(),
  })),
  message: z.string(),
});
export type SpawnResult = z.infer<typeof SpawnResultSchema>;

export const TemplateStatsSchema = z.object({
  totalTemplates: z.number().int().nonnegative(),
  byCategory: z.record(z.string(), z.number().int().nonnegative()),
  seededTemplates: z.number().int().nonnegative(),
  customTemplates: z.number().int().nonnegative(),
});
export type TemplateStats = z.infer<typeof TemplateStatsSchema>;

export const TemplateHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded']),
  totalTemplates: z.number().int().nonnegative(),
  seededTemplates: z.number().int().nonnegative(),
  roleCount: z.number().int().nonnegative(),
});
export type TemplateHealth = z.infer<typeof TemplateHealthSchema>;

const SEED_TEMPLATES: CreateTeamTemplateInput[] = [
  {
    id: 'the-cabinet',
    name: 'C-Suite',
    description: 'CEO, CFO, and COO working together on high-level strategy, financial planning, and operational execution.',
    icon: 'building-2',
    category: 'executive',
    tags: ['executive', 'strategy', 'leadership'],
    roles: [
      {
        id: 'ceo',
        name: 'Chief Executive Officer',
        description: 'Sets vision, makes final decisions, drives strategy',
        personalityProfileRef: 'the-leader',
        capabilities: ['strategy', 'decision-making', 'vision-setting', 'stakeholder-communication'],
      },
      {
        id: 'cfo',
        name: 'Chief Financial Officer',
        description: 'Manages budgets, financial analysis, risk assessment',
        personalityProfileRef: 'the-analyst',
        capabilities: ['financial-analysis', 'budgeting', 'risk-assessment', 'reporting'],
      },
      {
        id: 'coo',
        name: 'Chief Operating Officer',
        description: 'Oversees operations, project execution, resource allocation',
        personalityProfileRef: 'the-executor',
        capabilities: ['operations', 'project-management', 'resource-planning', 'process-optimization'],
      },
    ],
  },
  {
    id: 'engineering-team',
    name: 'Engineering Team',
    description: 'Architect, Developers, QA, and DevOps for full-cycle software delivery.',
    icon: 'code-2',
    category: 'engineering',
    tags: ['engineering', 'development', 'technical'],
    roles: [
      {
        id: 'architect',
        name: 'System Architect',
        description: 'Designs system architecture, tech stack decisions, scalability planning',
        personalityProfileRef: 'the-analyst',
        capabilities: ['architecture-design', 'tech-selection', 'scalability-planning', 'code-review'],
      },
      {
        id: 'developer',
        name: 'Developer',
        description: 'Writes and maintains code, implements features, fixes bugs',
        personalityProfileRef: 'the-builder',
        capabilities: ['implementation', 'debugging', 'testing', 'documentation'],
        count: { min: 1, max: 10, default: 3 },
      },
      {
        id: 'qa',
        name: 'QA Engineer',
        description: 'Tests software, finds bugs, ensures quality standards',
        personalityProfileRef: 'the-guardian',
        capabilities: ['testing', 'bug-detection', 'quality-assurance', 'automation'],
      },
      {
        id: 'devops',
        name: 'DevOps Engineer',
        description: 'Manages CI/CD, infrastructure, deployment, monitoring',
        personalityProfileRef: 'the-builder',
        capabilities: ['ci-cd', 'infrastructure', 'deployment', 'monitoring'],
      },
    ],
  },
  {
    id: 'marketing-crew',
    name: 'Marketing Team',
    description: 'Strategist, Copywriter, Designer, and Analytics specialist for campaigns.',
    icon: 'megaphone',
    category: 'marketing',
    tags: ['marketing', 'creative', 'campaigns'],
    roles: [
      {
        id: 'strategist',
        name: 'Marketing Strategist',
        description: 'Develops campaign strategy, audience targeting, positioning',
        personalityProfileRef: 'the-strategist',
        capabilities: ['campaign-strategy', 'audience-analysis', 'positioning', 'competitive-analysis'],
      },
      {
        id: 'copywriter',
        name: 'Copywriter',
        description: 'Writes ad copy, email content, landing page text',
        personalityProfileRef: 'the-creator',
        capabilities: ['copywriting', 'content-creation', 'storytelling', 'seo'],
      },
      {
        id: 'designer',
        name: 'Designer',
        description: 'Creates visual assets, brand materials, ad creatives',
        personalityProfileRef: 'the-creator',
        capabilities: ['visual-design', 'brand-assets', 'ad-creatives', 'prototyping'],
      },
      {
        id: 'analytics',
        name: 'Marketing Analytics',
        description: 'Tracks campaign performance, ROI analysis, optimization suggestions',
        personalityProfileRef: 'the-analyst',
        capabilities: ['campaign-analytics', 'roi-analysis', 'a-b-testing', 'reporting'],
      },
    ],
  },
  {
    id: 'launch-team',
    name: 'Launch Team',
    description: 'Product, Marketing, Sales, and Support aligned for product launches.',
    icon: 'rocket',
    category: 'launch',
    tags: ['launch', 'product', 'go-to-market'],
    roles: [
      {
        id: 'product-manager',
        name: 'Product Manager',
        description: 'Owns product strategy, roadmap, requirements, launch coordination',
        personalityProfileRef: 'the-leader',
        capabilities: ['product-strategy', 'roadmap-planning', 'requirements', 'launch-coordination'],
      },
      {
        id: 'marketing-lead',
        name: 'Marketing Lead',
        description: 'Drives go-to-market strategy, launch campaigns, awareness',
        personalityProfileRef: 'the-strategist',
        capabilities: ['go-to-market', 'launch-campaigns', 'brand-awareness', 'press-communication'],
      },
      {
        id: 'sales-lead',
        name: 'Sales Lead',
        description: 'Manages sales pipeline, demos, pricing, close deals',
        personalityProfileRef: 'the-communicator',
        capabilities: ['sales-pipeline', 'demos', 'pricing', 'deal-closing'],
      },
      {
        id: 'support-lead',
        name: 'Support Lead',
        description: 'Prepares support materials, handles onboarding, customer feedback',
        personalityProfileRef: 'the-guardian',
        capabilities: ['support-materials', 'onboarding', 'customer-feedback', 'documentation'],
      },
    ],
  },
  {
    id: 'custom-team',
    name: 'Custom Team',
    description: 'Start from scratch and define your own roles and team structure.',
    icon: 'user-plus',
    category: 'custom',
    tags: ['custom', 'flexible'],
    roles: [],
  },
];

// ─── Engine ────────────────────────────────────────────────────────

export class TeamTemplateEngine {
  private templates: Map<string, TeamTemplate> = new Map();
  private seedIds: Set<string> = new Set();

  constructor() {
    for (const input of SEED_TEMPLATES) {
      const now = new Date().toISOString();
      const parsed = TeamTemplateSchema.parse(input);
      parsed.roles = AgentRoleSchema.array().parse(input.roles);
      parsed.createdAt = now;
      parsed.updatedAt = now;
      this.templates.set(parsed.id, parsed);
      this.seedIds.add(parsed.id);
    }
  }

  // ─── CRUD ─────────────────────────────────────────────────────

  register(input: CreateTeamTemplateInput): TeamTemplate {
    const parsed = TeamTemplateSchema.parse(input);
    if (this.templates.has(parsed.id)) {
      throw new Error(`Template already exists: ${parsed.id}`);
    }
    const now = new Date().toISOString();
    const template: TeamTemplate = {
      ...parsed,
      createdAt: now,
      updatedAt: now,
    };
    this.templates.set(template.id, template);
    return { ...template };
  }

  get(id: string): TeamTemplate | undefined {
    const t = this.templates.get(id);
    return t ? { ...t } : undefined;
  }

  getAll(): TeamTemplate[] {
    return Array.from(this.templates.values()).map(t => ({ ...t }));
  }

  update(id: string, input: Partial<CreateTeamTemplateInput>): TeamTemplate {
    const existing = this.templates.get(id);
    if (!existing) throw new Error(`Template not found: ${id}`);
    if (this.seedIds.has(id)) throw new Error(`Cannot update seed template: ${id}`);
    const updated: TeamTemplate = {
      ...existing,
      name: input.name ?? existing.name,
      description: input.description ?? existing.description,
      icon: input.icon ?? existing.icon,
      category: input.category ?? existing.category,
      tags: input.tags ?? existing.tags,
      roles: input.roles ? AgentRoleSchema.array().parse(input.roles) : existing.roles,
      config: input.config ?? existing.config,
      updatedAt: new Date().toISOString(),
    };
    this.templates.set(id, updated);
    return { ...updated };
  }

  remove(id: string): boolean {
    if (this.seedIds.has(id)) throw new Error(`Cannot remove seed template: ${id}`);
    if (!this.templates.has(id)) throw new Error(`Template not found: ${id}`);
    this.templates.delete(id);
    return true;
  }

  // ─── Spawn ─────────────────────────────────────────────────────

  spawn(request: SpawnRequest): SpawnResult {
    const parsed = SpawnRequestSchema.parse(request);
    const template = this.templates.get(parsed.templateId);
    if (!template) throw new Error(`Template not found: ${parsed.templateId}`);
    const teamId = `team-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const teamName = parsed.teamName ?? `${template.name} ${new Date().toLocaleDateString()}`;
    const spawnedRoles = template.roles.map(role => ({
      roleId: role.id,
      roleName: role.name,
      agentId: `agent-${role.id}-${Math.random().toString(36).slice(2, 6)}`,
    }));
    return {
      success: true,
      teamId,
      teamName,
      templateId: template.id,
      templateName: template.name,
      roles: spawnedRoles,
      message: `Spawned ${template.name} with ${spawnedRoles.length} agent(s)`,
    };
  }

  // ─── Stats & Health ────────────────────────────────────────────

  getStats(): TemplateStats {
    const all = this.getAll();
    const byCategory: Record<string, number> = {};
    for (const t of all) {
      byCategory[t.category] = (byCategory[t.category] || 0) + 1;
    }
    return {
      totalTemplates: all.length,
      byCategory,
      seededTemplates: this.seedIds.size,
      customTemplates: all.length - this.seedIds.size,
    };
  }

  getHealth(): TemplateHealth {
    const all = this.getAll();
    const roleCount = all.reduce((sum, t) => sum + t.roles.length, 0);
    return {
      status: all.length > 0 ? 'healthy' : 'degraded',
      totalTemplates: all.length,
      seededTemplates: this.seedIds.size,
      roleCount,
    };
  }

  // ─── Data ──────────────────────────────────────────────────────

  exportData(): { templates: TeamTemplate[] } {
    return {
      templates: this.getAll().map(t => ({ ...t })),
    };
  }

  importData(data: { templates?: TeamTemplate[] }): { imported: number } {
    let imported = 0;
    if (data.templates) {
      for (const t of data.templates) {
        const parsed = TeamTemplateSchema.parse(t);
        this.templates.set(parsed.id, parsed);
        imported++;
      }
    }
    return { imported };
  }
}

export const teamTemplateEngine = new TeamTemplateEngine();
