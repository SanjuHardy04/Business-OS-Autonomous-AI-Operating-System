import { z } from 'zod';

export const CHECK_TYPES = [
  'brand_voice', 'spelling', 'accuracy', 'safety',
  'context', 'consistency', 'compliance', 'tone',
] as const;
export type CheckType = typeof CHECK_TYPES[number];

export const CHECK_NAMES: Record<CheckType, string> = {
  brand_voice: 'Brand Voice',
  spelling: 'Spelling & Grammar',
  accuracy: 'Factual Accuracy',
  safety: 'Safety Check',
  context: 'Context Awareness',
  consistency: 'Consistency Check',
  compliance: 'Compliance Check',
  tone: 'Tone Check',
};

export const GATE_ACTIONS = ['approved', 'rewritten', 'blocked', 'quarantined'] as const;
export type GateAction = typeof GATE_ACTIONS[number];

export const QA_STATUSES = ['active', 'paused', 'disabled'] as const;
export type QAStatus = typeof QA_STATUSES[number];

export const DEPARTMENTS = [
  'ceo', 'marketing', 'sales', 'support', 'engineering', 'security',
  'operations', 'hr', 'finance', 'strategy', 'product', 'legal',
  'content', 'analytics', 'growth', 'acquisition', 'retention',
  'communications', 'reputation', 'qa', 'devops', 'data', 'research',
  'design', 'compliance', 'procurement', 'partnerships',
  'investor-relations', 'training', 'knowledge', 'trust-safety',
  'incident-response', 'experimentation', 'psychology', 'influencer',
  'orchestrator', 'auditor', 'guest',
] as const;
export type Department = typeof DEPARTMENTS[number];

export const DEFAULT_WEIGHTS: Record<CheckType, number> = {
  brand_voice: 0.25,
  spelling: 0.10,
  accuracy: 0.20,
  safety: 0.15,
  context: 0.15,
  consistency: 0.10,
  compliance: 0.03,
  tone: 0.02,
};

export const CheckResultSchema = z.object({
  checkType: z.enum(CHECK_TYPES),
  passed: z.boolean(),
  score: z.number().min(0).max(1),
  issues: z.array(z.string()).default([]),
  suggestions: z.array(z.string()).default([]),
  ran: z.boolean(),
  durationMs: z.number().min(0).default(0),
});
export type CheckResult = z.infer<typeof CheckResultSchema>;

export const QAResultSchema = z.object({
  messageId: z.string().min(1).max(200),
  agentId: z.string().min(1).max(200),
  department: z.enum(DEPARTMENTS).optional(),
  outputLength: z.number().int().min(0),
  checks: z.array(CheckResultSchema),
  overallScore: z.number().min(0).max(1),
  gateAction: z.enum(GATE_ACTIONS),
  durationMs: z.number().min(0),
  rewrittenOutput: z.string().optional(),
  deferred: z.boolean().default(false),
  pendingDeepScan: z.boolean().default(false),
  timestamp: z.string().datetime(),
});
export type QAResult = z.infer<typeof QAResultSchema>;

export const QARuleSchema = z.object({
  id: z.string().uuid(),
  department: z.enum(DEPARTMENTS),
  checkType: z.enum(CHECK_TYPES),
  enabled: z.boolean().default(true),
  passThreshold: z.number().min(0).max(1).default(0.80),
  rewriteThreshold: z.number().min(0).max(1).default(0.60),
  blockThreshold: z.number().min(0).max(1).default(0.40),
  checkWeight: z.number().min(0).max(1).default(0.125),
  customRules: z.array(z.string()).default([]),
  blockedPatterns: z.array(z.string()).default([]),
  approvedVocabulary: z.array(z.string()).default([]),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  version: z.number().int().min(1).default(1),
});
export type QARule = z.infer<typeof QARuleSchema>;

export const QARuleUpdateSchema = z.object({
  department: z.enum(DEPARTMENTS).optional(),
  checkType: z.enum(CHECK_TYPES).optional(),
  enabled: z.boolean().optional(),
  passThreshold: z.number().min(0).max(1).optional(),
  rewriteThreshold: z.number().min(0).max(1).optional(),
  blockThreshold: z.number().min(0).max(1).optional(),
  checkWeight: z.number().min(0).max(1).optional(),
  customRules: z.array(z.string()).optional(),
  blockedPatterns: z.array(z.string()).optional(),
  approvedVocabulary: z.array(z.string()).optional(),
});
export type QARuleUpdate = z.infer<typeof QARuleUpdateSchema>;

export const QALogEntrySchema = z.object({
  event: z.string().min(1).max(100),
  messageId: z.string().min(1).max(200),
  agentId: z.string().min(1).max(200),
  department: z.enum(DEPARTMENTS).optional(),
  outputLength: z.number().int().min(0),
  checks: z.array(CheckResultSchema),
  overallScore: z.number().min(0).max(1),
  gateAction: z.enum(GATE_ACTIONS),
  durationMs: z.number().min(0),
  timestamp: z.string().datetime(),
});
export type QALogEntry = z.infer<typeof QALogEntrySchema>;

export const QAHealthSchema = z.object({
  status: z.enum(['ok', 'degraded', 'down']),
  uptime: z.string(),
  checksEnabled: z.number().int().min(0),
  checksFailed: z.number().int().min(0),
  totalChecked: z.number().int().min(0),
  avgScore: z.number().min(0).max(1),
  blockRate: z.number().min(0).max(1),
  rewriteRate: z.number().min(0).max(1),
  quarantineCount: z.number().int().min(0),
  avgDurationMs: z.number().min(0),
  oldestUnprocessedMsg: z.string().nullable(),
  agentsTracked: z.number().int().min(0),
});
export type QAHealth = z.infer<typeof QAHealthSchema>;

export const QAStatsSchema = z.object({
  totalChecked: z.number().int().min(0),
  totalApproved: z.number().int().min(0),
  totalRewritten: z.number().int().min(0),
  totalBlocked: z.number().int().min(0),
  totalQuarantined: z.number().int().min(0),
  avgScore: z.number().min(0).max(1),
  avgDurationMs: z.number().min(0),
  byAgent: z.record(z.string(), z.object({
    totalChecked: z.number().int().min(0),
    avgScore: z.number().min(0).max(1),
    blockRate: z.number().min(0).max(1),
    quarantineCount: z.number().int().min(0),
  })).default({}),
  byDepartment: z.record(z.string(), z.object({
    totalChecked: z.number().int().min(0),
    avgScore: z.number().min(0).max(1),
    blockRate: z.number().min(0).max(1),
  })).default({}),
});
export type QAStats = z.infer<typeof QAStatsSchema>;

export const QAMessageSchema = z.object({
  messageId: z.string().min(1).max(200),
  senderAgentId: z.string().min(1).max(200),
  content: z.string().min(0).max(10000),
  contentType: z.enum(['text', 'html', 'markdown', 'code', 'json']).default('text'),
  department: z.enum(DEPARTMENTS).optional(),
  requiresQa: z.boolean().default(true),
  priority: z.enum(['low', 'normal', 'high', 'critical']).default('normal'),
  timestamp: z.string().datetime(),
});
export type QAMessage = z.infer<typeof QAMessageSchema>;

export const QAREWRITE_THRESHOLD = 0.60;
export const QABLOCK_THRESHOLD = 0.40;
export const QAQUARANTINE_THRESHOLD = 0.20;
export const QADEFAULT_SCORE = 0.70;
export const QAMAX_CHECKS_PER_AGENT_PER_MIN = 100;
export const QACHECK_TIMEOUT_MS = 30000;
export const QATOTAL_TIMEOUT_MS = 60000;
export const QADEEP_SCAN_RATE = 0.01;
export const QA_OSCILLATION_WINDOW_DAYS = 7;
export const QA_OSCILLATION_AMPLITUDE = 0.50;
export const QADATA_DIR = 'qa';
export const QARULES_FILE = 'rules.json';
export const QALOG_FILE = 'qa.log.jsonl';
export const QAHEALTH_FILE = 'health.json';
