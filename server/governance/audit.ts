import { logger } from '../observability/logger';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'fs';
import { join } from 'path';
import type { AuditEntry, AuthorityLevel } from './types';
import { getSubDir } from '../config';
import { ShieldEngine } from '../shields/shield-engine';

function configDir(): string {
  return process.env.BUSINESS_OS_CONFIG_DIR || getSubDir('config');
}

function auditFile(): string { return join(configDir(), 'governance-audit.json'); }
function auditTmp(): string { return join(configDir(), 'governance-audit.json.tmp'); }
const MAX_ENTRIES = 10000;

let entries: AuditEntry[] = loadAudit();

function loadAudit(): AuditEntry[] {
  try {
    if (existsSync(auditFile())) return JSON.parse(readFileSync(auditFile(), 'utf-8'));
  } catch { logger.warn('audit', 'Failed to load audit log'); }
  return [];
}

function persist(): void {
  try {
    if (entries.length > MAX_ENTRIES) entries = entries.slice(0, MAX_ENTRIES);
    const str = JSON.stringify(entries, null, 2);
    writeFileSync(auditTmp(), str, 'utf-8');
    renameSync(auditTmp(), auditFile());
  } catch (e) {
    logger.error('audit', 'Failed to save audit log', { error: e instanceof Error ? e.message : String(e) });
  }
}

function generateId(): string {
  return `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function logAudit(
  agentId: string,
  agentName: string,
  action: string,
  resource: string,
  result: AuditEntry['result'],
  reason: string,
  authorityLevel: AuthorityLevel,
): AuditEntry {
  const entry: AuditEntry = {
    id: generateId(),
    timestamp: new Date().toISOString(),
    agentId,
    agentName,
    action,
    resource,
    result,
    reason,
    authorityLevel,
  };
  entries.unshift(entry);
  if (entries.length > MAX_ENTRIES) entries = entries.slice(0, MAX_ENTRIES);
  persist();
  return entry;
}

export function getAuditLog(limit = 200, action?: string, result?: string): AuditEntry[] {
  let filtered = entries;
  if (action) filtered = filtered.filter(e => e.action === action);
  if (result) filtered = filtered.filter(e => e.result === result);
  return filtered.slice(0, limit);
}

export function clearAuditLog(): void {
  ShieldEngine.getInstance().checkSeal();
  entries = [];
  persist();
}
