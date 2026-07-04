import { z } from 'zod';

export const DECISION_LEVELS = ['L1', 'L2', 'L3'] as const;
export type DecisionLevel = typeof DECISION_LEVELS[number];

export const APPROVAL_STATUSES = ['pending', 'approved', 'rejected', 'expired', 'undone'] as const;
export type ApprovalStatus = typeof APPROVAL_STATUSES[number];

export const RISK_LEVELS = ['low', 'medium', 'high', 'critical'] as const;
export type RiskLevel = typeof RISK_LEVELS[number];

export const SEVERITY_LEVELS = ['info', 'warning', 'critical'] as const;
export type SeverityLevel = typeof SEVERITY_LEVELS[number];

export const DECISION_CATEGORIES = [
  'spending',
  'deployment',
  'customer-comm',
  'data-access',
  'configuration',
  'security-action',
  'marketing-campaign',
  'content-publish',
  'agent-control',
  'system-change',
  'legal',
  'other',
] as const;
export type DecisionCategory = typeof DECISION_CATEGORIES[number];

export const DECISION_CATEGORY_LABELS: Record<DecisionCategory, string> = {
  'spending': 'Spending & Budget',
  'deployment': 'Code Deployment',
  'customer-comm': 'Customer Communication',
  'data-access': 'Data Access',
  'configuration': 'Configuration Change',
  'security-action': 'Security Action',
  'marketing-campaign': 'Marketing Campaign',
  'content-publish': 'Content Publishing',
  'agent-control': 'Agent Control',
  'system-change': 'System Change',
  'legal': 'Legal & Compliance',
  'other': 'Other',
};

export const ClassificationRequestSchema = z.object({
  agentId: z.string().min(1),
  agentName: z.string().optional(),
  agentRole: z.string().optional(),
  department: z.string().optional(),
  action: z.string().min(1),
  description: z.string().optional(),
  category: z.enum(DECISION_CATEGORIES).optional(),
  amount: z.number().optional(),
  resourceIds: z.array(z.string()).optional(),
  contextFlags: z.record(z.string(), z.boolean()).optional(),
  isReversible: z.boolean().optional(),
  hasPreApprovedSOP: z.boolean().optional(),
  isDuringBusinessHours: z.boolean().optional(),
});
export type ClassificationRequest = z.infer<typeof ClassificationRequestSchema>;

export interface ClassificationResult {
  level: DecisionLevel;
  reason: string;
  riskLevel: RiskLevel;
  riskScore: number;
  decisionCategory: DecisionCategory;
  confidence: number;
  requiresApproval: boolean;
  amount?: number;
}

export const ApprovalRequestSchema = z.object({
  id: z.string().min(1),
  agentId: z.string().min(1),
  agentName: z.string(),
  department: z.string(),
  action: z.string().min(1),
  description: z.string().default(''),
  category: z.enum(DECISION_CATEGORIES),
  level: z.enum(DECISION_LEVELS),
  riskLevel: z.enum(RISK_LEVELS),
  riskScore: z.number().min(0).max(100),
  confidence: z.number().min(0).max(100),
  estimatedCost: z.number().default(0),
  amount: z.number().optional(),
  recommendation: z.enum(['approve', 'reject', 'review-carefully']),
  recommendationRationale: z.string(),
  alternatives: z.array(z.string()).default([]),
  risks: z.array(z.string()).default([]),
  rollbackPlan: z.string().default(''),
  resourceIds: z.array(z.string()).optional().default([]),
  status: z.enum(APPROVAL_STATUSES).default('pending'),
  createdAt: z.string(),
  expiresAt: z.string().optional(),
  decidedAt: z.string().optional(),
  decidedBy: z.string().optional(),
  founderNote: z.string().optional(),
  undidAt: z.string().optional(),
  escalationCount: z.number().default(0),
  lastEscalatedAt: z.string().optional(),
});
export type ApprovalRequest = z.infer<typeof ApprovalRequestSchema>;

export const ApprovalDecisionSchema = z.object({
  approvalId: z.string().min(1),
  decision: z.enum(['approve', 'reject']),
  founderNote: z.string().optional(),
  decisionTime: z.number().min(0),
});
export type ApprovalDecision = z.infer<typeof ApprovalDecisionSchema>;

export const TrainingExampleSchema = z.object({
  action: z.string().min(1),
  category: z.enum(DECISION_CATEGORIES),
  amount: z.number().default(0),
  founderDecision: z.enum(['approved', 'rejected']),
  correctLevel: z.enum(DECISION_LEVELS).optional(),
  timestamp: z.string().datetime(),
  note: z.string().optional(),
});
export type TrainingExample = z.infer<typeof TrainingExampleSchema>;

export const APPROVAL_STATS_FILE = 'approval-stats.json';
export const APPROVAL_STORE_FILE = 'approval-store.json';
export const APPROVAL_TRAINING_FILE = 'approval-training.json';
export const MAX_HISTORY = 1000;
export const MAX_RATE_PER_HOUR = 10;

export function generateApprovalId(): string {
  return `appr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}
