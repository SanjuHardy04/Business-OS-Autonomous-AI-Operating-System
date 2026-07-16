import { z } from 'zod';
import { logger } from '../../observability/logger';
import type { Tool } from '../types';
import { getDescriptor } from '../../tools/descriptor';

const RISK_LEVEL_VALUES = ['low', 'medium', 'high', 'critical'] as const;
const RISK_RANK: Record<string, number> = { low: 0, medium: 1, high: 2, critical: 3 };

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

let config: ToolAccessConfig = {
  policies: [],
  defaultMaxCallsPerMinute: 60,
  auditLogEnabled: true,
};

const rateCounters = new Map<string, { count: number; windowStart: number }>();

export function setToolAccessConfig(newConfig: ToolAccessConfig): void {
  config = newConfig;
}

export function getToolAccessConfig(): ToolAccessConfig {
  return config;
}

export function updateToolAccessConfig(partial: Partial<ToolAccessConfig>): ToolAccessConfig {
  config = { ...config, ...partial };
  return config;
}

export function getToolAccessPolicy(agentId: string): ToolAccessPolicy {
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
  return defaultPolicy;
}

export function setToolAccessPolicy(agentId: string, policy: Partial<ToolAccessPolicy>): ToolAccessPolicy {
  const existing = config.policies.find(p => p.agentId === agentId);
  if (existing) {
    Object.assign(existing, policy);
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
  return newPolicy;
}

export function removeToolAccessPolicy(agentId: string): boolean {
  const idx = config.policies.findIndex(p => p.agentId === agentId);
  if (idx === -1) return false;
  config.policies.splice(idx, 1);
  return true;
}

function getToolMetadata(toolName: string): { category?: string; riskLevel?: string } {
  const desc = getDescriptor(toolName);
  return {
    category: desc?.availability?.category,
    riskLevel: desc?.riskLevel,
  };
}

export function checkToolAccess(
  agentId: string,
  toolName: string,
  opts?: ToolAccessCheckOpts,
): ToolAccessResult {
  opts = opts ?? getToolMetadata(toolName);

  const policy = config.policies.find(p => p.agentId === agentId);

  if (policy) {
    const explicitAllow = policy.allowedTools.length > 0 && policy.allowedTools.includes(toolName);

    if (explicitAllow) {
      if (!checkRateLimit(agentId, policy.maxCallsPerMinute)) {
        return { allowed: false, reason: `Agent '${agentId}' exceeded rate limit (${policy.maxCallsPerMinute}/min)` };
      }
      return { allowed: true };
    }

    if (policy.allowedTools.length > 0 && !policy.allowedTools.includes(toolName)) {
      return { allowed: false, reason: `Agent '${agentId}' is not allowed to use tool '${toolName}'` };
    }

    if (policy.blockedTools.includes(toolName)) {
      return { allowed: false, reason: `Agent '${agentId}' is blocked from using tool '${toolName}'` };
    }

    if (opts.category) {
      const explicitCategoryAllow = policy.allowedCategories.length > 0 && policy.allowedCategories.includes(opts.category);

      if (explicitCategoryAllow) {
        if (!checkRateLimit(agentId, policy.maxCallsPerMinute)) {
          return { allowed: false, reason: `Agent '${agentId}' exceeded rate limit (${policy.maxCallsPerMinute}/min)` };
        }
        return { allowed: true };
      }

      if (policy.allowedCategories.length > 0 && !policy.allowedCategories.includes(opts.category)) {
        return { allowed: false, reason: `Agent '${agentId}' is not allowed to use tools in category '${opts.category}'` };
      }
      if (policy.blockedCategories.includes(opts.category)) {
        return { allowed: false, reason: `Agent '${agentId}' is blocked from using tools in category '${opts.category}'` };
      }
    }

    if (opts.riskLevel && policy.allowedRiskLevels.length > 0) {
      if (!policy.allowedRiskLevels.includes(opts.riskLevel as any)) {
        return { allowed: false, reason: `Agent '${agentId}' is not allowed to use ${opts.riskLevel}-risk tools` };
      }
    }

    if (!checkRateLimit(agentId, policy.maxCallsPerMinute)) {
      return { allowed: false, reason: `Agent '${agentId}' exceeded rate limit (${policy.maxCallsPerMinute}/min)` };
    }
  }

  return { allowed: true };
}

export function enforceToolAccess(agentId: string, toolName: string, tool?: Tool): void {
  const opts = tool
    ? { category: (tool as any).category, riskLevel: (tool as any).riskLevel }
    : undefined;
  const result = checkToolAccess(agentId, toolName, opts);
  if (!result.allowed) {
    throw new Error(result.reason);
  }
}

function checkRateLimit(agentId: string, maxPerMinute: number): boolean {
  if (maxPerMinute <= 0) return false;
  const now = Date.now();
  const key = `tool-access:${agentId}`;
  let counter = rateCounters.get(key);
  if (!counter || now - counter.windowStart > 60000) {
    counter = { count: 0, windowStart: now };
    rateCounters.set(key, counter);
  }
  counter.count++;
  return counter.count <= maxPerMinute;
}

export function resetRateCounters(): void {
  rateCounters.clear();
}

export function syncAgentConfigTools(agentId: string, toolNames: string[]): ToolAccessPolicy {
  const policy = getToolAccessPolicy(agentId);
  if (toolNames.length > 0) {
    policy.allowedTools = [...new Set([...policy.allowedTools, ...toolNames])];
  }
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
  for (const pol of seedPolicies) {
    const existing = config.policies.find(p => p.agentId === pol.agentId);
    if (!existing) {
      config.policies.push(pol);
    }
  }
  logger.info('ToolAccess', `Seeded ${seedPolicies.length} default policies`);
}

export function health(): Record<string, unknown> {
  return {
    totalPolicies: config.policies.length,
    auditLogEnabled: config.auditLogEnabled,
    defaultMaxCalls: config.defaultMaxCallsPerMinute,
    rateCounterEntries: rateCounters.size,
  };
}
