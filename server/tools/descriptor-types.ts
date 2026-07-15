import { z } from 'zod';
import type { Tool } from '../agents/types';

export const RISK_LEVELS = ['low', 'medium', 'high', 'critical'] as const;
export type RiskLevel = typeof RISK_LEVELS[number];

export const SANDBOX_LEVELS = ['restricted', 'standard', 'full'] as const;
export type SandboxLevel = typeof SANDBOX_LEVELS[number];

export const ENVIRONMENTS = ['development', 'staging', 'production'] as const;
export type Environment = typeof ENVIRONMENTS[number];

export interface ToolAvailability {
  requires?: string[];
  blockedEnvs?: Environment[];
  category?: string;
}

export interface ToolDescriptor extends Tool {
  availability?: ToolAvailability;
  riskLevel?: RiskLevel;
  allowedRoles?: string[];
  requiresApproval?: boolean;
  estimatedCostPerCall?: number;
  averageDurationMs?: number;
  timeoutMs?: number;
  tags?: string[];
}

export interface ToolPlanContext {
  sandbox: SandboxLevel;
  userRole: string;
  environment: Environment;
  agentId: string;
  availableCapabilities: string[];
}

export const ToolDescriptorSchema = z.object({
  name: z.string().min(1),
  description: z.string(),
  parameters: z.record(z.string(), z.unknown()),
  availability: z.object({
    requires: z.array(z.string()).optional(),
    blockedEnvs: z.array(z.enum(ENVIRONMENTS)).optional(),
    category: z.string().optional(),
  }).optional(),
  riskLevel: z.enum(RISK_LEVELS).optional(),
  allowedRoles: z.array(z.string()).optional(),
  requiresApproval: z.boolean().optional(),
  estimatedCostPerCall: z.number().nonnegative().optional(),
  averageDurationMs: z.number().nonnegative().optional(),
  timeoutMs: z.number().nonnegative().optional(),
  tags: z.array(z.string()).optional(),
});

export const ToolPlanContextSchema = z.object({
  sandbox: z.enum(SANDBOX_LEVELS),
  userRole: z.string().min(1),
  environment: z.enum(ENVIRONMENTS),
  agentId: z.string().min(1),
  availableCapabilities: z.array(z.string()),
});

export const DESCRIPTOR_CONFIG_DEFAULTS = {
  enableDescriptorSystem: true,
  strictMode: true,
  maxToolsPerPlan: 50,
  logFilteredTools: true,
} as const;
