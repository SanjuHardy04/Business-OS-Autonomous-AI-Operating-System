import { logger } from '../observability/logger';
import type { McpPermissionsConfig, AgentPermission, McpAuditLog } from './types';
import { isBlockedToolName, matchesBlockedPattern, validateToolArgs } from './security';

let permissionsConfig: McpPermissionsConfig = {
  permissions: [],
  defaultMaxCallsPerMinute: 30,
  auditLogEnabled: true,
};

const auditLog: McpAuditLog[] = [];
const MAX_AUDIT_LOG = 1000;

export function setPermissionsConfig(config: McpPermissionsConfig): void {
  permissionsConfig = config;
}

export function getPermissionsConfig(): McpPermissionsConfig {
  return permissionsConfig;
}

export function getAgentPermission(agentId: string): AgentPermission {
  const existing = permissionsConfig.permissions.find(p => p.agentId === agentId);
  if (existing) return existing;
  const defaultPerm: AgentPermission = {
    agentId,
    allowedTools: [],
    blockedTools: [],
    allowedServers: [],
    maxCallsPerMinute: permissionsConfig.defaultMaxCallsPerMinute,
  };
  permissionsConfig.permissions.push(defaultPerm);
  return defaultPerm;
}

export function setAgentPermission(agentId: string, perm: Partial<AgentPermission>): AgentPermission {
  const existing = permissionsConfig.permissions.find(p => p.agentId === agentId);
  if (existing) {
    Object.assign(existing, perm);
    return existing;
  }
  const newPerm: AgentPermission = {
    agentId,
    allowedTools: perm.allowedTools ?? [],
    blockedTools: perm.blockedTools ?? [],
    allowedServers: perm.allowedServers ?? [],
    maxCallsPerMinute: perm.maxCallsPerMinute ?? permissionsConfig.defaultMaxCallsPerMinute,
  };
  permissionsConfig.permissions.push(newPerm);
  return newPerm;
}

export function removeAgentPermission(agentId: string): boolean {
  const idx = permissionsConfig.permissions.findIndex(p => p.agentId === agentId);
  if (idx === -1) return false;
  permissionsConfig.permissions.splice(idx, 1);
  return true;
}

export function checkToolAllowed(args: {
  agentId?: string;
  serverId: string;
  toolName: string;
  toolArgs: Record<string, unknown>;
}): { allowed: boolean; reason?: string } {
  const nameCheck = isBlockedToolName(args.toolName);
  if (nameCheck) {
    appendAudit({ ...args, result: 'blocked_by_security', error: `Blocked tool name '${args.toolName}'` });
    return { allowed: false, reason: `Tool name '${args.toolName}' is blocked by security policy` };
  }

  const patternCheck = matchesBlockedPattern(args.toolName);
  if (patternCheck) {
    appendAudit({ ...args, result: 'blocked_by_security', error: `Matches blocked pattern '${patternCheck}'` });
    return { allowed: false, reason: `Tool '${args.toolName}' matches blocked pattern '${patternCheck}'` };
  }

  const traversalCheck = validateToolArgs(args.toolArgs);
  if (traversalCheck) {
    appendAudit({ ...args, result: 'blocked_by_security', error: traversalCheck });
    return { allowed: false, reason: traversalCheck };
  }

  if (!args.agentId) {
    appendAudit({ ...args, result: 'allowed' });
    return { allowed: true };
  }

  const perm = permissionsConfig.permissions.find(p => p.agentId === args.agentId);
  if (!perm) {
    return { allowed: true };
  }

  if (perm.allowedServers.length > 0 && !perm.allowedServers.includes(args.serverId)) {
    appendAudit({ ...args, result: 'blocked_by_permissions', error: `Server '${args.serverId}' not in allowlist` });
    return { allowed: false, reason: `Agent '${args.agentId}' is not allowed to use server '${args.serverId}'` };
  }

  if (perm.allowedTools.length > 0 && !perm.allowedTools.includes(args.toolName)) {
    appendAudit({ ...args, result: 'blocked_by_permissions', error: `Tool '${args.toolName}' not in allowlist` });
    return { allowed: false, reason: `Agent '${args.agentId}' is not allowed to use tool '${args.toolName}'` };
  }

  if (perm.blockedTools.includes(args.toolName)) {
    appendAudit({ ...args, result: 'blocked_by_permissions', error: `Tool '${args.toolName}' in blocklist` });
    return { allowed: false, reason: `Agent '${args.agentId}' blocked from using tool '${args.toolName}'` };
  }

  appendAudit({ ...args, result: 'allowed' });
  return { allowed: true };
}

function appendAudit(args: {
  agentId?: string;
  serverId: string;
  toolName: string;
  toolArgs: Record<string, unknown>;
  result: string;
  error?: string;
  durationMs?: number;
}): void {
  if (!permissionsConfig.auditLogEnabled) return;
  const entry: McpAuditLog = {
    id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: new Date().toISOString(),
    agentId: args.agentId,
    serverId: args.serverId,
    toolName: args.toolName,
    arguments: args.toolArgs,
    result: args.result,
    durationMs: args.durationMs ?? 0,
    error: args.error,
  };
  auditLog.push(entry);
  if (auditLog.length > MAX_AUDIT_LOG) {
    auditLog.splice(0, auditLog.length - MAX_AUDIT_LOG);
  }
}

export function getAuditLog(limit = 100): McpAuditLog[] {
  return auditLog.slice(-limit).reverse();
}

export function clearAuditLog(): void {
  auditLog.length = 0;
  logger.info('MCP', 'Audit log cleared');
}

export function getPermissionsHealth(): Record<string, unknown> {
  return {
    totalPermissions: permissionsConfig.permissions.length,
    auditLogSize: auditLog.length,
    auditLogEnabled: permissionsConfig.auditLogEnabled,
    defaultMaxCalls: permissionsConfig.defaultMaxCallsPerMinute,
  };
}
