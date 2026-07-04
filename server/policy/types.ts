import { z } from 'zod';

export const POLICY_CATEGORIES = [
  'truth-accuracy',
  'security-privacy',
  'financial-safety',
  'customer-protection',
  'legal-compliance',
  'quality-standards',
  'governance',
  'communication',
  'operational-safety',
] as const;

export type PolicyCategory = typeof POLICY_CATEGORIES[number];

export const POLICY_SEVERITIES = ['critical', 'high', 'medium', 'low'] as const;
export type PolicySeverity = typeof POLICY_SEVERITIES[number];

export const POLICY_ACTIONS = ['block', 'warn', 'log'] as const;
export type PolicyAction = typeof POLICY_ACTIONS[number];

export const POLICY_OUTCOMES = ['pass', 'warn', 'block'] as const;
export type PolicyOutcome = typeof POLICY_OUTCOMES[number];

export const PolicySchema = z.object({
  id: z.string().min(1),
  category: z.enum(POLICY_CATEGORIES),
  name: z.string().min(1).max(200),
  description: z.string().min(1).max(1000),
  severity: z.enum(POLICY_SEVERITIES),
  action: z.enum(POLICY_ACTIONS),
  scope: z.union([z.literal('all'), z.array(z.string())]),
  enabled: z.boolean().default(true),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type Policy = z.infer<typeof PolicySchema>;

export const CreatePolicySchema = z.object({
  category: z.enum(POLICY_CATEGORIES),
  name: z.string().min(1).max(200),
  description: z.string().min(1).max(1000),
  severity: z.enum(POLICY_SEVERITIES),
  action: z.enum(POLICY_ACTIONS),
  scope: z.union([z.literal('all'), z.array(z.string())]).default('all'),
  enabled: z.boolean().default(true),
});

export type CreatePolicy = z.infer<typeof CreatePolicySchema>;

export const PolicyViolationSchema = z.object({
  id: z.string().min(1),
  policyId: z.string().min(1),
  policyName: z.string().min(1),
  category: z.enum(POLICY_CATEGORIES),
  agentId: z.string().min(1),
  action: z.string().min(1),
  details: z.string().min(1),
  severity: z.enum(POLICY_SEVERITIES),
  outcome: z.enum(POLICY_OUTCOMES),
  timestamp: z.string().datetime(),
});

export type PolicyViolation = z.infer<typeof PolicyViolationSchema>;

export const PolicyEvaluationRequestSchema = z.object({
  agentId: z.string().min(1),
  agentRole: z.string().optional(),
  action: z.string().min(1),
  context: z.record(z.string(), z.unknown()).default({}),
  resources: z.array(z.string()).default([]),
  amount: z.number().optional(),
});

export type PolicyEvaluationRequest = z.infer<typeof PolicyEvaluationRequestSchema>;

export const PolicyEvaluationSchema = z.object({
  passed: z.boolean(),
  outcome: z.enum(POLICY_OUTCOMES),
  violations: z.array(PolicyViolationSchema),
  evaluatedCount: z.number(),
  totalPolicies: z.number(),
  evaluatedAt: z.string().datetime(),
});

export type PolicyEvaluation = z.infer<typeof PolicyEvaluationSchema>;

export const PolicyCategoryInfoSchema = z.object({
  category: z.enum(POLICY_CATEGORIES),
  label: z.string(),
  description: z.string(),
  icon: z.string(),
});

export type PolicyCategoryInfo = z.infer<typeof PolicyCategoryInfoSchema>;

export const POLICY_CATEGORY_INFO: PolicyCategoryInfo[] = [
  { category: 'truth-accuracy', label: 'Truth & Accuracy', description: 'Never fabricate, always cite evidence, report uncertainty', icon: 'search-check' },
  { category: 'security-privacy', label: 'Security & Privacy', description: 'Never expose secrets, protect PII, report breaches', icon: 'shield' },
  { category: 'financial-safety', label: 'Financial Safety', description: 'Spending limits, budget compliance, cost anomaly detection', icon: 'dollar-sign' },
  { category: 'customer-protection', label: 'Customer Protection', description: 'Customer communication standards, SLA compliance, escalation rules', icon: 'users' },
  { category: 'legal-compliance', label: 'Legal & Compliance', description: 'Regulatory compliance, data retention, GDPR, disclaimers', icon: 'scale' },
  { category: 'quality-standards', label: 'Quality Standards', description: 'Testing requirements, brand voice, QA gates', icon: 'check-circle' },
  { category: 'governance', label: 'Governance', description: 'Autonomy boundaries, permission enforcement, escalation chain', icon: 'shield-check' },
  { category: 'communication', label: 'Communication', description: 'Brand voice, messaging standards, disclosure rules', icon: 'message-square' },
  { category: 'operational-safety', label: 'Operational Safety', description: 'Deployment windows, backup checks, migration safety', icon: 'settings' },
];

export function categoryLabel(category: PolicyCategory): string {
  return POLICY_CATEGORY_INFO.find(c => c.category === category)?.label ?? category;
}

export const POLICY_FILE = 'policy.json';
export const POLICY_VIOLATIONS_FILE = 'policy-violations.json';
export const MAX_VIOLATIONS = 10000;

export function generatePolicyId(): string {
  return `pol-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function generateViolationId(): string {
  return `viol-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}
