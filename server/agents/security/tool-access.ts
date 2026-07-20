import { z } from 'zod';
import { logger } from '../../observability/logger';
import {
  setPermissionsConfig as setMcpPermsConfig,
  getPermissionsConfig as getMcpPermsConfig,
  checkToolAllowed as mcpCheckToolAllowed,
  resetRateLimitWindows,
} from '../../mcp/permissions';
import { ShieldEngine } from '../../shields/shield-engine';
import type { AgentPermission, McpPermissionsConfig, RiskLevel } from '../../mcp/types';
import { RISK_LEVEL_VALUES } from '../../mcp/types';

export const ToolAccessPolicySchema = z.object({
  agentId: z.string().min(1),
  allowedTools: z.array(z.string()).default([]),
  blockedTools: z.array(z.string()).default([]),
  allowedCategories: z.array(z.string()).default([]),
  blockedCategories: z.array(z.string()).default([]),
  allowedRiskLevels: z.array(z.enum(RISK_LEVEL_VALUES)).default([]),
  maxCallsPerMinute: z.number().int().min(1).max(1000).default(60),
});
export type ToolAccessPolicy = z.infer<typeof ToolAccessPolicySchema>;

export const ToolAccessConfigSchema = z.object({
  policies: z.array(ToolAccessPolicySchema).default([]),
  defaultMaxCallsPerMinute: z.number().int().positive().default(60),
  auditLogEnabled: z.boolean().default(true),
});
export type ToolAccessConfig = z.infer<typeof ToolAccessConfigSchema>;

export interface ToolAccessCheckOpts {
  category?: string;
  riskLevel?: string;
}

export interface ToolAccessResult {
  allowed: boolean;
  reason?: string;
}

function toAgentPermission(policy: ToolAccessPolicy): AgentPermission {
  return {
    agentId: policy.agentId,
    allowedTools: policy.allowedTools,
    blockedTools: policy.blockedTools,
    allowedServers: [],
    allowedCategories: policy.allowedCategories,
    blockedCategories: policy.blockedCategories,
    allowedRiskLevels: policy.allowedRiskLevels,
    maxCallsPerMinute: policy.maxCallsPerMinute,
  };
}

function toMcpPermissionsConfig(config: ToolAccessConfig): McpPermissionsConfig {
  return {
    permissions: config.policies.map(toAgentPermission),
    defaultMaxCallsPerMinute: config.defaultMaxCallsPerMinute,
    auditLogEnabled: config.auditLogEnabled,
  };
}

function fromMcpPermissionsConfig(mcpConfig: McpPermissionsConfig): ToolAccessConfig {
  return {
    policies: mcpConfig.permissions.map(p => ({
      agentId: p.agentId,
      allowedTools: p.allowedTools,
      blockedTools: p.blockedTools,
      allowedCategories: p.allowedCategories,
      blockedCategories: p.blockedCategories,
      allowedRiskLevels: p.allowedRiskLevels,
      maxCallsPerMinute: p.maxCallsPerMinute,
    })),
    defaultMaxCallsPerMinute: mcpConfig.defaultMaxCallsPerMinute,
    auditLogEnabled: mcpConfig.auditLogEnabled,
  };
}

export function setToolAccessConfig(newConfig: ToolAccessConfig): void {
  ShieldEngine.getInstance().checkSeal();
  setMcpPermsConfig(toMcpPermissionsConfig(newConfig));
}

export function getToolAccessConfig(): ToolAccessConfig {
  return fromMcpPermissionsConfig(getMcpPermsConfig());
}

export function updateToolAccessConfig(partial: Partial<ToolAccessConfig>): ToolAccessConfig {
  ShieldEngine.getInstance().checkSeal();
  const current = getToolAccessConfig();
  const merged = { ...current, ...partial };
  setToolAccessConfig(merged);
  return merged;
}

export function getToolAccessPolicy(agentId: string): ToolAccessPolicy {
  const config = getToolAccessConfig();
  const existing = config.policies.find(p => p.agentId === agentId);
  if (existing) return existing;
  const defaultPolicy: ToolAccessPolicy = {
    agentId,
    allowedTools: [],
    blockedTools: [],
    allowedCategories: [],
    blockedCategories: [],
    allowedRiskLevels: [],
    maxCallsPerMinute: config.defaultMaxCallsPerMinute,
  };
  config.policies.push(defaultPolicy);
  setToolAccessConfig(config);
  return defaultPolicy;
}

export function setToolAccessPolicy(agentId: string, policy: Partial<ToolAccessPolicy>): ToolAccessPolicy {
  ShieldEngine.getInstance().checkSeal();
  const config = getToolAccessConfig();
  const existing = config.policies.find(p => p.agentId === agentId);
  if (existing) {
    Object.assign(existing, policy);
    setToolAccessConfig(config);
    return existing;
  }
  const newPolicy: ToolAccessPolicy = {
    agentId,
    allowedTools: policy.allowedTools ?? [],
    blockedTools: policy.blockedTools ?? [],
    allowedCategories: policy.allowedCategories ?? [],
    blockedCategories: policy.blockedCategories ?? [],
    allowedRiskLevels: policy.allowedRiskLevels ?? [],
    maxCallsPerMinute: policy.maxCallsPerMinute ?? config.defaultMaxCallsPerMinute,
  };
  config.policies.push(newPolicy);
  setToolAccessConfig(config);
  return newPolicy;
}

export function removeToolAccessPolicy(agentId: string): boolean {
  ShieldEngine.getInstance().checkSeal();
  const config = getToolAccessConfig();
  const idx = config.policies.findIndex(p => p.agentId === agentId);
  if (idx === -1) return false;
  config.policies.splice(idx, 1);
  setToolAccessConfig(config);
  return true;
}

export function checkToolAccess(
  agentId: string,
  toolName: string,
  opts?: ToolAccessCheckOpts,
): ToolAccessResult {
  return mcpCheckToolAllowed({
    agentId,
    serverId: '_local',
    toolName,
    toolArgs: {},
    category: opts?.category,
    riskLevel: opts?.riskLevel,
  });
}

export function enforceToolAccess(agentId: string, toolName: string, tool?: { category?: string; riskLevel?: string }): void {
  const result = checkToolAccess(agentId, toolName, { category: tool?.category, riskLevel: tool?.riskLevel });
  if (!result.allowed) {
    throw new Error(result.reason);
  }
}

export function resetRateCounters(): void {
  ShieldEngine.getInstance().checkSeal();
  resetRateLimitWindows();
}

export function syncAgentConfigTools(agentId: string, toolNames: string[]): ToolAccessPolicy {
  ShieldEngine.getInstance().checkSeal();
  const policy = getToolAccessPolicy(agentId);
  if (toolNames.length > 0) {
    policy.allowedTools = [...new Set([...policy.allowedTools, ...toolNames])];
  }
  setToolAccessPolicy(agentId, policy);
  return policy;
}

export function seedDefaultPolicies(): void {
  const seedPolicies: ToolAccessPolicy[] = [
    {
      agentId: 'ceo-ai',
      allowedTools: [],
      blockedTools: ['delete_database', 'drop_table', 'truncate_table', 'rm_rf', 'shutdown_server'],
      allowedCategories: [],
      blockedCategories: [],
      allowedRiskLevels: ['low', 'medium', 'high'],
      maxCallsPerMinute: 120,
    },
    {
      agentId: 'junior-analyst',
      allowedTools: ['search_web', 'read_file', 'list_files', 'get_weather', 'get_time', 'calculate'],
      blockedTools: [],
      allowedCategories: [],
      blockedCategories: ['admin', 'infrastructure'],
      allowedRiskLevels: ['low'],
      maxCallsPerMinute: 30,
    },
  ];
  const config = getToolAccessConfig();
  for (const pol of seedPolicies) {
    const existing = config.policies.find(p => p.agentId === pol.agentId);
    if (!existing) {
      config.policies.push(pol);
    }
  }
  setToolAccessConfig(config);
  logger.info('ToolAccess', `Seeded ${seedPolicies.length} default policies`);
}

export function health(): Record<string, unknown> {
  const config = getToolAccessConfig();
  return {
    totalPolicies: config.policies.length,
    auditLogEnabled: config.auditLogEnabled,
    defaultMaxCalls: config.defaultMaxCallsPerMinute,
  };
}
