import { z } from 'zod';
import type { AgentTier, DepartmentId, Agent } from '../types';

export const AGENT_TIERS = ['orchestrator', 'head', 'worker'] as const;
export const AGENT_AUTONOMY_LEVELS = [1, 2, 3] as const;
export const DEPARTMENT_IDS = ['exec-ops', 'sec-risk', 'engineering', 'marketing', 'sales', 'resilience'] as const;

export const AgentConfigSchema = z.object({
  id: z.string().min(1).max(64).regex(/^[a-z0-9-]+$/, 'Agent ID must be lowercase alphanumeric with dashes'),
  name: z.string().min(1).max(128),
  role: z.string().min(1).max(512),
  model: z.string().min(1).max(64),
  backupModel: z.string().max(64).optional(),
  autonomyLevel: z.number().int().refine((v): v is 1 | 2 | 3 => [1, 2, 3].includes(v), { message: 'Must be 1, 2, or 3' }),
  tier: z.enum(AGENT_TIERS),
  departmentId: z.enum(DEPARTMENT_IDS).optional(),
  departmentHeadId: z.string().max(64).optional(),
  dailyBudget: z.number().nonnegative().default(25),
  icon: z.string().default('🤖'),
  accentColor: z.string().default('teal'),
  systemPrompt: z.string().max(32768).optional(),
  personalityProfileId: z.string().min(1).max(64).optional(),
  toolNames: z.array(z.string().min(1)).max(256).optional(),
  useSystemKey: z.boolean().default(true),
  apiKey: z.string().max(1024).optional(),
});

export type AgentConfig = z.infer<typeof AgentConfigSchema>;

export interface BuildAgentOptions {
  config: AgentConfig;
  existingStatus?: Agent['status'];
  existingTask?: string;
  existingProgress?: number;
  existingCostToday?: number;
}

const ACCENT_COLORS = ['amber', 'teal', 'emerald', 'violet', 'indigo', 'rose', 'sky', 'slate'] as const;

export function buildAgent(opts: BuildAgentOptions): Agent {
  const { config } = opts;
  return {
    id: config.id,
    name: config.name,
    role: config.role,
    model: config.model,
    backupModel: config.backupModel ?? config.model,
    autonomyLevel: config.autonomyLevel,
    tier: config.tier as AgentTier,
    departmentId: config.departmentId as DepartmentId | undefined,
    departmentHeadId: config.departmentHeadId,
    status: opts.existingStatus ?? 'offline',
    currentTask: opts.existingTask ?? 'Awaiting configuration',
    progress: opts.existingProgress ?? 0,
    metrics: [],
    costToday: opts.existingCostToday ?? 0,
    dailyBudget: config.dailyBudget,
    lastAction: 'Initialized',
    lastActionTime: '',
    logs: [{ timestamp: new Date().toTimeString().slice(0, 8), message: `${config.name} deployed — awaiting API keys`, type: 'info' }],
    icon: config.icon,
    accentColor: ACCENT_COLORS.includes(config.accentColor as typeof ACCENT_COLORS[number]) ? config.accentColor : 'teal',
    useSystemKey: config.useSystemKey,
    apiKey: config.apiKey,
  };
}

export const AGENT_CONFIG_DEFAULTS = {
  dailyBudget: 25,
  icon: '🤖',
  accentColor: 'teal',
  useSystemKey: true,
} as const;
