import { z } from 'zod';

export const ROLES = ['founder', 'orchestrator', 'dept-head', 'worker', 'auditor', 'guest'] as const;
export type Role = typeof ROLES[number];

export const AUTHORITY_LEVELS = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6'] as const;
export type AuthorityLevel = typeof AUTHORITY_LEVELS[number];

export const ACTION_TYPES = [
  'agent.view', 'agent.create', 'agent.edit', 'agent.delete', 'agent.pause', 'agent.kill',
  'sop.view', 'sop.create', 'sop.edit', 'sop.delete', 'sop.run',
  'finance.view', 'finance.spend', 'finance.export',
  'settings.view', 'settings.edit',
  'backup.run', 'backup.restore', 'backup.delete',
  'governance.view', 'governance.edit',
  'logs.view', 'logs.export',
  'approvals.approve', 'approvals.reject',
  'system.restart', 'system.override',
] as const;
export type ActionType = typeof ACTION_TYPES[number];

export interface PermissionEntry {
  role: Role;
  action: ActionType;
  allowed: boolean;
  maxAuthority: AuthorityLevel;
}

export const BudgetLimitSchema = z.object({
  daily: z.number().min(0),
  perAction: z.number().min(0),
  monthly: z.number().min(0),
});

export interface BudgetLimit {
  daily: number;
  perAction: number;
  monthly: number;
}

export interface AgentBudget extends BudgetLimit {
  agentId: string;
  spentToday: number;
  spentThisMonth: number;
  locked: number;
  updatedAt: string;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  agentId: string;
  agentName: string;
  action: string;
  resource: string;
  result: 'allowed' | 'blocked' | 'escalated';
  reason: string;
  authorityLevel: AuthorityLevel;
}

export interface EnforceResult {
  allowed: boolean;
  reason: string;
  escalated: boolean;
  authorityLevel: AuthorityLevel;
}
