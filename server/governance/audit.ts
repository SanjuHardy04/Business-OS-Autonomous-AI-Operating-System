import { existsSync, readFileSync, renameSync, writeFileSync, appendFileSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import type { AuditEntry, AuthorityLevel } from './types';

const AUDIT_FILE = join(homedir(), '.business-os', 'config', 'governance-audit.json');
const AUDIT_TMP = join(homedir(), '.business-os', 'config', 'governance-audit.json.tmp');
const MAX_ENTRIES = 10000;

let entries: AuditEntry[] = loadAudit();

function loadAudit(): AuditEntry[] {
  try {
    if (existsSync(AUDIT_FILE)) return JSON.parse(readFileSync(AUDIT_FILE, 'utf-8'));
  } catch {}
  return [];
}

function persist(): void {
  try {
    if (entries.length > MAX_ENTRIES) entries = entries.slice(0, MAX_ENTRIES);
    const str = JSON.stringify(entries, null, 2);
    writeFileSync(AUDIT_TMP, str, 'utf-8');
    renameSync(AUDIT_TMP, AUDIT_FILE);
  } catch (e) {
    console.error('Failed to save audit log:', e);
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
  entries = [];
  persist();
}
