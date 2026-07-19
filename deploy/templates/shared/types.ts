import type { AgentConfig } from '@/server/agents/agent-config-types';
import type { DepartmentId } from '@/server/types';

export type AgentArchetype = 'analyst' | 'writer' | 'coder' | 'support';

export interface ArchetypeDefaults {
  department: DepartmentId;
  budget: number;
  personalityId: string;
  model: string;
  rateLimit: number;
  tools: string[];
  autonomyLevel: 1 | 2 | 3;
}

export interface GuardrailsConfig {
  rateLimit: number;
  maxTokensPerRequest: number;
  maxConcurrentRequests: number;
  allowedDomains: string[];
  blockedPatterns: string[];
  requireApproval: boolean;
  maxContextWindow?: number;
  requestTimeoutMs?: number;
  allowExternalData?: boolean;
  requireHumanReviewForActions?: string[];
}

export interface ObservabilityConfig {
  tracing: boolean;
  otlpEndpoint: string;
  serviceName: string;
  sampleRate: number;
  langSmithProject?: string;
  metrics: boolean;
  logging: 'debug' | 'info' | 'warn' | 'error';
}

export interface DeploymentTemplate {
  archetype: AgentArchetype;
  manifest: AgentConfig;
  compose: string;
  endpoints: string;
  guardrails: GuardrailsConfig;
  observability: ObservabilityConfig;
}
