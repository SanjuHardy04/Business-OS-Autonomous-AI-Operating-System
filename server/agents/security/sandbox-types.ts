import { z } from 'zod';

export const SandboxConfigSchema = z.object({
  enabled: z.boolean().default(false),
  maxFileBytes: z.number().int().positive().default(10 * 1024 * 1024),
  maxProcessDurationMs: z.number().int().positive().default(30_000),
  maxOutputBytes: z.number().int().positive().default(1 * 1024 * 1024),
  allowedEnvVars: z.array(z.string()).default([]),
  blockPrivateNetwork: z.boolean().default(true),
  allowedDomains: z.array(z.string()).default([]),
  quotaMaxBytes: z.number().int().positive().default(100 * 1024 * 1024),
});
export type SandboxConfig = z.infer<typeof SandboxConfigSchema>;

export const DEFAULT_SANDBOX_CONFIG: SandboxConfig = {
  enabled: false,
  maxFileBytes: 10 * 1024 * 1024,
  maxProcessDurationMs: 30_000,
  maxOutputBytes: 1 * 1024 * 1024,
  allowedEnvVars: [],
  blockPrivateNetwork: true,
  allowedDomains: [],
  quotaMaxBytes: 100 * 1024 * 1024,
};

export interface SandboxContext {
  agentId: string;
  sandboxRoot: string;
  config: SandboxConfig;
}

export type SandboxViolationType =
  | 'path_traversal'
  | 'injection'
  | 'timeout'
  | 'quota_exceeded'
  | 'cross_agent'
  | 'private_network';

export interface SandboxViolation {
  id: string;
  agentId: string;
  type: SandboxViolationType;
  detail: string;
  toolName: string;
  timestamp: string;
}

export class SandboxViolationError extends Error {
  constructor(
    public readonly type: SandboxViolationType,
    message: string,
    public readonly toolName: string,
    public readonly agentId: string,
  ) {
    super(message);
    this.name = 'SandboxViolationError';
  }
}

export const DATA_DIR = process.env.DATA_DIR ?? './data';
