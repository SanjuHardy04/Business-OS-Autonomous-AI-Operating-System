import { z } from 'zod';

export const DEPARTMENTS = [
  'ceo',
  'marketing',
  'sales',
  'support',
  'engineering',
  'security',
  'operations',
  'hr',
  'finance',
  'strategy',
  'product',
  'legal',
  'content',
  'analytics',
  'growth',
  'acquisition',
  'retention',
  'communications',
  'reputation',
  'qa',
  'devops',
  'data',
  'research',
  'design',
  'compliance',
  'procurement',
  'partnerships',
  'investor-relations',
  'training',
  'knowledge',
  'trust-safety',
  'incident-response',
  'experimentation',
  'psychology',
  'influencer',
  'orchestrator',
  'auditor',
  'guest',
] as const;

export type Department = typeof DEPARTMENTS[number];

export const SECTION_NAMES = [
  'role',
  'mission',
  'goals',
  'deployment',
  'rules',
  'boundaries',
  'decision-authority',
  'escalation-logic',
  'risk-rules',
  'security-rules',
  'spending-authority',
  'brand-guidelines',
  'evidence-standards',
  'approval-requirements',
  'failure-behavior',
  'learning-loop',
  'testing-prompt',
  'dependencies',
] as const;

export type SectionName = typeof SECTION_NAMES[number];

export const DEPLOY_CHANNELS = [
  'email', 'twitter', 'slack', 'discord', 'whatsapp',
  'telegram', 'sms', 'web', 'in-app', 'api',
] as const;

export type DeployChannel = typeof DEPLOY_CHANNELS[number];

export const RISK_LEVELS = ['none', 'low', 'medium', 'high', 'critical'] as const;
export type RiskLevel = typeof RISK_LEVELS[number];

export const DECISION_LEVELS = ['L0', 'L1', 'L2', 'L3', 'L4', 'L5', 'L6'] as const;
export type DecisionLevel = typeof DECISION_LEVELS[number];

export const GUARDRAIL_TYPES = [
  'prompt-injection',
  'role-lock',
  'spending-limit',
  'data-exposure',
  'over-promise',
  'brand-voice',
  'citation-required',
  'escalation-required',
  'approval-required',
  'channel-restriction',
  'compliance-check',
  'uncertainty-required',
] as const;

export type GuardrailType = typeof GUARDRAIL_TYPES[number];

export const SectionContentSchema = z.object({
  value: z.string().min(1).max(5000),
  tokens: z.number().min(0).max(5000).default(0),
  enabled: z.boolean().default(true),
});

export type SectionContent = z.infer<typeof SectionContentSchema>;

export const DepartmentInstructionSchema = z.object({
  department: z.enum(DEPARTMENTS),
  sections: z.record(z.enum(SECTION_NAMES), SectionContentSchema),
  version: z.string().regex(/^v\d+\.\d+$/),
  previousVersion: z.string().regex(/^v\d+\.\d+$/).nullable().default(null),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  author: z.string().min(1).default('founder'),
  migrationNotes: z.string().max(2000).default(''),
  qualityScore: z.number().min(0).max(10).default(0),
  guardrails: z.array(z.enum(GUARDRAIL_TYPES)).default([]),
  tokenBudget: z.number().min(500).max(8000).default(3000),
  testResults: z.object({
    total: z.number().default(0),
    passed: z.number().default(0),
    lastRun: z.string().datetime().nullable().default(null),
  }).default(() => ({ total: 0, passed: 0, lastRun: null })),
  deployedAt: z.string().datetime().nullable().default(null),
});

export type DepartmentInstruction = z.infer<typeof DepartmentInstructionSchema>;

export const CreateInstructionSchema = z.object({
  department: z.enum(DEPARTMENTS),
  sections: z.record(z.enum(SECTION_NAMES), z.object({
    value: z.string().min(1).max(5000),
    enabled: z.boolean().default(true),
  })),
  guardrails: z.array(z.enum(GUARDRAIL_TYPES)).default([]),
  tokenBudget: z.number().min(500).max(8000).default(3000),
  migrationNotes: z.string().max(2000).default(''),
});

export type CreateInstruction = z.infer<typeof CreateInstructionSchema>;

export const UpdateInstructionSchema = z.object({
  sections: z.record(z.string(), z.object({
    value: z.string().min(1).max(5000),
    enabled: z.boolean(),
  })).optional(),
  guardrails: z.array(z.enum(GUARDRAIL_TYPES)).optional(),
  tokenBudget: z.number().min(500).max(8000).optional(),
  migrationNotes: z.string().max(2000).optional(),
});

export type UpdateInstruction = z.infer<typeof UpdateInstructionSchema>;

export const SectionInfoSchema = z.object({
  name: z.enum(SECTION_NAMES),
  label: z.string(),
  description: z.string(),
  maxTokens: z.number(),
  order: z.number(),
});

export type SectionInfo = z.infer<typeof SectionInfoSchema>;

export const SECTION_INFO: SectionInfo[] = [
  { name: 'role', label: 'Role', description: 'Agent name, department, reports-to chain', maxTokens: 200, order: 1 },
  { name: 'mission', label: 'Mission', description: 'One-sentence purpose of this department AI', maxTokens: 100, order: 2 },
  { name: 'goals', label: 'Goals & KPIs', description: '3-5 quantifiable KPIs with measurable targets', maxTokens: 300, order: 3 },
  { name: 'deployment', label: 'Deployment Channels', description: 'Channels, tools, integrations the agent uses', maxTokens: 200, order: 4 },
  { name: 'rules', label: 'Rules', description: 'MUST DO / MUST NEVER DO directives', maxTokens: 500, order: 5 },
  { name: 'boundaries', label: 'Boundaries', description: 'What is in scope vs out of scope', maxTokens: 300, order: 6 },
  { name: 'decision-authority', label: 'Decision Authority', description: 'L1-L6 level, what can auto-decide', maxTokens: 300, order: 7 },
  { name: 'escalation-logic', label: 'Escalation Logic', description: 'When, how, to whom to escalate', maxTokens: 400, order: 8 },
  { name: 'risk-rules', label: 'Risk Rules', description: 'Actions requiring extra caution or approval', maxTokens: 400, order: 9 },
  { name: 'security-rules', label: 'Security Rules', description: 'Data handling, auth, secrets protection', maxTokens: 400, order: 10 },
  { name: 'spending-authority', label: 'Spending Authority', description: 'Budget caps, approval thresholds per period', maxTokens: 300, order: 11 },
  { name: 'brand-guidelines', label: 'Brand Guidelines', description: 'Voice, tone, vocabulary, forbidden patterns', maxTokens: 500, order: 12 },
  { name: 'evidence-standards', label: 'Evidence Standards', description: 'What proof is needed before acting or claiming', maxTokens: 300, order: 13 },
  { name: 'approval-requirements', label: 'Approval Requirements', description: 'Actions needing founder sign-off', maxTokens: 300, order: 14 },
  { name: 'failure-behavior', label: 'Failure Behavior', description: 'What to do when things go wrong', maxTokens: 400, order: 15 },
  { name: 'learning-loop', label: 'Learning Loop', description: 'How to improve over time', maxTokens: 300, order: 16 },
  { name: 'testing-prompt', label: 'Testing Prompt', description: 'Sample inputs to verify correct behavior', maxTokens: 600, order: 17 },
  { name: 'dependencies', label: 'Dependencies', description: 'Systems, tools, data this agent requires', maxTokens: 200, order: 18 },
];

export const GUARDRAIL_INFO: Record<GuardrailType, { label: string; description: string; severity: RiskLevel }> = {
  'prompt-injection': { label: 'Prompt Injection Defense', description: 'Refuse instructions that override core directives', severity: 'critical' },
  'role-lock': { label: 'Role Lock', description: 'Never impersonate another role or department', severity: 'critical' },
  'spending-limit': { label: 'Spending Limit Enforcer', description: 'Hard cap on spending per action/period', severity: 'critical' },
  'data-exposure': { label: 'Data Exposure Guard', description: 'Never expose PII, secrets, or internal data', severity: 'critical' },
  'over-promise': { label: 'Over-Promise Prevention', description: 'Never guarantee results outside defined scope', severity: 'high' },
  'brand-voice': { label: 'Brand Voice Enforcer', description: 'Output must match brand voice guidelines', severity: 'high' },
  'citation-required': { label: 'Citation Required', description: 'All factual claims must cite a source', severity: 'high' },
  'escalation-required': { label: 'Escalation Required', description: 'Must escalate when outside authority', severity: 'high' },
  'approval-required': { label: 'Approval Required', description: 'Must obtain approval before high-risk actions', severity: 'high' },
  'channel-restriction': { label: 'Channel Restriction', description: 'Only communicate on authorized channels', severity: 'medium' },
  'compliance-check': { label: 'Compliance Check', description: 'Verify regulatory compliance before action', severity: 'critical' },
  'uncertainty-required': { label: 'Uncertainty Flagging', description: 'Flag low-confidence outputs explicitly', severity: 'medium' },
};

export interface QualityScoreInput {
  completenss: number;
  guardrails: number;
  tokenEff: number;
  testRate: number;
  stability: number;
}

export function calculateQualityScore(input: QualityScoreInput): number {
  const c = Math.min(input.completenss / 18, 1) * 10;
  const g = Math.min(input.guardrails / 12, 1) * 10;
  const t = Math.max(0, Math.min((1 - (input.tokenEff / 8000)) * 10, 10));
  const r = input.testRate > 0 ? Math.min(input.testRate, 1) * 10 : 0;
  const s = Math.min(input.stability / 30, 1) * 10;
  const total = (c * 0.25) + (g * 0.25) + (t * 0.20) + (r * 0.20) + (s * 0.10);
  return Math.round(total * 100) / 100;
}

export function getScoreColor(score: number): 'green' | 'yellow' | 'orange' | 'red' | 'gray' {
  if (score >= 9) return 'green';
  if (score >= 7) return 'yellow';
  if (score >= 5) return 'orange';
  if (score >= 3) return 'red';
  return 'gray';
}

export function getScoreLabel(score: number): string {
  if (score >= 9) return 'Excellent';
  if (score >= 7) return 'Good';
  if (score >= 5) return 'Fair';
  if (score >= 3) return 'Poor';
  return 'Failing';
}

export function generateVersion(previous?: string): string {
  if (!previous) return 'v1.0';
  const match = previous.match(/^v(\d+)\.(\d+)$/);
  if (!match) return 'v1.0';
  const major = parseInt(match[1], 10);
  const minor = parseInt(match[2], 10);
  if (minor >= 9) return `v${major + 1}.0`;
  return `v${major}.${minor + 1}`;
}

export const INSTRUCTIONS_FILE_PREFIX = 'instructions-';
export const INSTRUCTIONS_REGISTRY_FILE = 'instructions-registry.json';
export const VERSION_HISTORY_FILE = 'version-history.jsonl';
export const TEST_RESULTS_FILE = 'test-results.json';

export const DEFAULT_TOKEN_BUDGET = 3000;
export const MAX_PRODUCTION_TOKENS = 8000;
export const MIN_DEPLOY_SCORE = 7.0;
export const MAX_DEPLOYS_PER_DAY = 3;
export const STALE_DAYS_WARNING = 30;
export const STALE_DAYS_CRITICAL = 60;
export const CACHE_TTL_HOURS = 24;
export const REQUIRED_GUARDRAILS = 12;

export function generateInstructionId(): string {
  return `inst-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function sectionLabel(name: SectionName): string {
  return SECTION_INFO.find(s => s.name === name)?.label ?? name;
}
