import type { Role, ActionType, AuthorityLevel, EnforceResult } from './types';
import { ROLES } from './types';
import { checkPermission, checkAuthority } from './matrix';
import { canSpend, lockSpend, recordSpend, unlockSpend } from './budget';
import { logAudit } from './audit';

const ACTION_ALIASES: Record<string, ActionType> = {
  'view agent': 'agent.view', 'create agent': 'agent.create', 'edit agent': 'agent.edit',
  'delete agent': 'agent.delete', 'pause agent': 'agent.pause', 'kill agent': 'agent.kill',
  'view sop': 'sop.view', 'create sop': 'sop.create', 'edit sop': 'sop.edit',
  'delete sop': 'sop.delete', 'run sop': 'sop.run',
  'view finance': 'finance.view', 'spend': 'finance.spend', 'export finance': 'finance.export',
  'view settings': 'settings.view', 'edit settings': 'settings.edit',
  'run backup': 'backup.run', 'restore backup': 'backup.restore', 'delete backup': 'backup.delete',
  'view governance': 'governance.view', 'edit governance': 'governance.edit',
  'view logs': 'logs.view', 'export logs': 'logs.export',
  'approve': 'approvals.approve', 'reject': 'approvals.reject',
  'restart system': 'system.restart', 'override': 'system.override',
};

export function canonizeAction(input: string): ActionType | null {
  const clean = input.toLowerCase().trim();
  if (ACTION_ALIASES[clean]) return ACTION_ALIASES[clean];
  const validActions: ActionType[] = [
    'agent.view', 'agent.create', 'agent.edit', 'agent.delete', 'agent.pause', 'agent.kill',
    'sop.view', 'sop.create', 'sop.edit', 'sop.delete', 'sop.run',
    'finance.view', 'finance.spend', 'finance.export',
    'settings.view', 'settings.edit',
    'backup.run', 'backup.restore', 'backup.delete',
    'governance.view', 'governance.edit',
    'logs.view', 'logs.export',
    'approvals.approve', 'approvals.reject',
    'system.restart', 'system.override',
  ];
  for (const va of validActions) {
    if (clean === va) return va;
  }
  return null;
}

export async function enforce(
  agentId: string,
  agentName: string,
  agentRole: string,
  actionInput: string,
  resource: string,
  amount?: number,
  requiredAuthority?: AuthorityLevel,
): Promise<EnforceResult> {
  const action = canonizeAction(actionInput);
  if (!action) {
    const result: EnforceResult = {
      allowed: false, escalated: false,
      reason: `Unknown action: "${actionInput}". Valid: view, create, edit, delete, run, approve, reject, spend, etc.`,
      authorityLevel: 'L1',
    };
    logAudit(agentId, agentName, actionInput, resource, 'blocked', result.reason, 'L1');
    return result;
  }

  if (agentRole === 'founder') {
    return { allowed: true, reason: 'Founder override — no restrictions', escalated: false, authorityLevel: 'L6' };
  }

  if (!ROLES.includes(agentRole as Role)) {
    const result: EnforceResult = {
      allowed: false, escalated: false,
      reason: `Invalid role: "${agentRole}". Valid roles: ${ROLES.join(', ')}`,
      authorityLevel: 'L1',
    };
    logAudit(agentId, agentName, action, resource, 'blocked', result.reason, 'L1');
    return result;
  }

  const perm = checkPermission(agentRole as Role, action);
  if (!perm.allowed) {
    const result: EnforceResult = {
      allowed: false, escalated: false,
      reason: `Role "${agentRole}" not permitted to perform "${action}"`,
      authorityLevel: 'L1',
    };
    logAudit(agentId, agentName, action, resource, 'blocked', result.reason, 'L1');
    return result;
  }

  const authNeeded = requiredAuthority || perm.maxAuthority;
  if (!checkAuthority(agentRole as Role, action, authNeeded)) {
    const result: EnforceResult = {
      allowed: false, escalated: true,
      reason: `Authority ${authNeeded} required, role max is ${perm.maxAuthority}. Escalated.`,
      authorityLevel: perm.maxAuthority,
    };
    logAudit(agentId, agentName, action, resource, 'escalated', result.reason, authNeeded);
    return result;
  }

  if (amount !== undefined && amount > 0) {
    const budgetCheck = canSpend(agentId, amount);
    if (!budgetCheck.allowed) {
      const result: EnforceResult = { allowed: false, escalated: true, reason: budgetCheck.reason, authorityLevel: authNeeded };
      logAudit(agentId, agentName, action, resource, 'escalated', budgetCheck.reason, authNeeded);
      return result;
    }
    lockSpend(agentId, amount);
  }

  const result: EnforceResult = {
    allowed: true, reason: `${action} permitted`, escalated: false, authorityLevel: authNeeded,
  };
  logAudit(agentId, agentName, action, resource, 'allowed', result.reason, authNeeded);
  return result;
}

export function recordActionComplete(
  agentId: string,
  _action: string,
  _resource: string,
  amount?: number,
  success?: boolean,
): void {
  if (amount !== undefined && amount > 0) {
    if (success !== false) recordSpend(agentId, amount);
    else unlockSpend(agentId, amount);
  }
}
