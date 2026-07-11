import { logger } from '../observability/logger';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'fs';
import { join } from 'path';
import type { Role, ActionType, AuthorityLevel, PermissionEntry } from './types';
import { getSubDir } from '../config';
import { ROLES, ACTION_TYPES, AUTHORITY_LEVELS } from './types';

function configDir(): string {
  return process.env.BUSINESS_OS_CONFIG_DIR || getSubDir('config');
}

function matrixFile(): string { return join(configDir(), 'permission-matrix.json'); }
function matrixTmp(): string { return join(configDir(), 'permission-matrix.json.tmp'); }

export const DEFAULT_MATRIX: Record<Role, Partial<Record<ActionType, AuthorityLevel>>> = {
  founder: Object.fromEntries(ACTION_TYPES.map(a => [a, 'L6'] as const)) as Record<ActionType, AuthorityLevel>,
  orchestrator: {
    'agent.view': 'L4', 'agent.create': 'L3', 'agent.edit': 'L3', 'agent.pause': 'L4', 'agent.kill': 'L5',
    'sop.view': 'L3', 'sop.create': 'L3', 'sop.edit': 'L3', 'sop.delete': 'L4', 'sop.run': 'L3',
    'finance.view': 'L3', 'finance.spend': 'L4', 'finance.export': 'L4',
    'settings.view': 'L3',
    'backup.run': 'L3', 'backup.restore': 'L5',
    'governance.view': 'L3',
    'logs.view': 'L3', 'logs.export': 'L4',
    'approvals.approve': 'L4', 'approvals.reject': 'L4',
    'system.restart': 'L5',
  },
  'dept-head': {
    'agent.view': 'L3', 'agent.edit': 'L2', 'agent.pause': 'L3',
    'sop.view': 'L2', 'sop.create': 'L2', 'sop.edit': 'L2', 'sop.run': 'L2',
    'finance.view': 'L2', 'finance.spend': 'L3',
    'settings.view': 'L2',
    'backup.run': 'L2',
    'governance.view': 'L2',
    'logs.view': 'L2',
    'approvals.approve': 'L3', 'approvals.reject': 'L3',
  },
  worker: {
    'agent.view': 'L2',
    'sop.view': 'L1', 'sop.run': 'L1',
    'finance.view': 'L1', 'finance.spend': 'L2',
    'settings.view': 'L1',
    'logs.view': 'L1',
  },
  auditor: {
    'agent.view': 'L3',
    'sop.view': 'L3',
    'finance.view': 'L3',
    'settings.view': 'L3',
    'governance.view': 'L3',
    'logs.view': 'L3', 'logs.export': 'L3',
  },
  guest: {},
};

let matrix: Record<Role, Partial<Record<ActionType, AuthorityLevel>>> = loadMatrix();

function loadMatrix(): Record<Role, Partial<Record<ActionType, AuthorityLevel>>> {
  try {
    if (existsSync(matrixFile())) return JSON.parse(readFileSync(matrixFile(), 'utf-8'));
  } catch { logger.warn('matrix', 'Failed to load permissions, using defaults'); }
  return structuredClone(DEFAULT_MATRIX);
}

function persist(): void {
  try {
    const str = JSON.stringify(matrix, null, 2);
    writeFileSync(matrixTmp(), str, 'utf-8');
    renameSync(matrixTmp(), matrixFile());
  } catch (e) {
    logger.error('matrix', 'Failed to save permission matrix', { error: e instanceof Error ? e.message : String(e) });
  }
}

export function checkPermission(role: Role, action: ActionType): { allowed: boolean; maxAuthority: AuthorityLevel } {
  if (role === 'founder') return { allowed: true, maxAuthority: 'L6' };
  const entry = matrix[role]?.[action];
  if (!entry) return { allowed: false, maxAuthority: 'L1' };
  return { allowed: true, maxAuthority: entry };
}

export function checkAuthority(role: Role, action: ActionType, requiredLevel: AuthorityLevel): boolean {
  const { allowed, maxAuthority } = checkPermission(role, action);
  if (!allowed) return false;
  const levels: Record<AuthorityLevel, number> = { L1: 1, L2: 2, L3: 3, L4: 4, L5: 5, L6: 6 };
  return levels[maxAuthority] >= levels[requiredLevel];
}

export function getMatrix(): Record<Role, Partial<Record<ActionType, AuthorityLevel>>> {
  return structuredClone(matrix);
}

export function setPermission(role: Role, action: ActionType, level: AuthorityLevel | null): void {
  if (role === 'founder') return;
  if (level === null) {
    delete matrix[role]?.[action];
  } else {
    if (!matrix[role]) matrix[role] = {};
    matrix[role][action] = level;
  }
  persist();
}

export function resetMatrix(): void {
  matrix = structuredClone(DEFAULT_MATRIX);
  persist();
}
