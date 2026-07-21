import { z } from 'zod';

export const AdapterFrameworkSchema = z.enum(['agno', 'crewai', 'autogen', 'langchain']);
export type AdapterFramework = z.infer<typeof AdapterFrameworkSchema>;

export const AdapterTaskSchema = z.object({
  id: z.string().min(1),
  input: z.string(),
  config: z.record(z.string(), z.unknown()).optional(),
  timeoutMs: z.number().int().positive().optional(),
});
export type AdapterTask = z.infer<typeof AdapterTaskSchema>;

export const AdapterResultSchema = z.object({
  taskId: z.string().min(1),
  framework: AdapterFrameworkSchema,
  output: z.string(),
  status: z.enum(['completed', 'failed']),
  durationMs: z.number().int().nonnegative(),
  error: z.string().optional(),
  startedAt: z.string(),
  completedAt: z.string(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export type AdapterResult = z.infer<typeof AdapterResultSchema>;

export const AdapterInfoSchema = z.object({
  framework: AdapterFrameworkSchema,
  displayName: z.string(),
  description: z.string(),
  capabilities: z.array(z.string()),
  version: z.string(),
  isAvailable: z.boolean(),
  configSchema: z.record(z.string(), z.unknown()).optional(),
});
export type AdapterInfo = z.infer<typeof AdapterInfoSchema>;

export const AdapterHealthSchema = z.object({
  framework: AdapterFrameworkSchema,
  status: z.enum(['healthy', 'degraded', 'unavailable']),
  uptimeMs: z.number().int().nonnegative(),
  totalTasks: z.number().int().nonnegative(),
  successRate: z.number().min(0).max(1),
  avgLatencyMs: z.number().nonnegative(),
  lastError: z.string().optional(),
});
export type AdapterHealth = z.infer<typeof AdapterHealthSchema>;

export const AdapterStatsSchema = z.object({
  framework: AdapterFrameworkSchema,
  totalTasks: z.number().int().nonnegative(),
  completedTasks: z.number().int().nonnegative(),
  failedTasks: z.number().int().nonnegative(),
  successRate: z.number().min(0).max(1),
  avgDurationMs: z.number().nonnegative(),
  totalDurationMs: z.number().int().nonnegative(),
});
export type AdapterStats = z.infer<typeof AdapterStatsSchema>;

export interface AdapterEvent {
  type: 'started' | 'completed' | 'failed';
  taskId: string;
  framework: AdapterFramework;
  timestamp: string;
  data?: unknown;
}

export type AdapterCallback = (event: AdapterEvent) => void;

export interface FrameworkAdapter {
  readonly framework: AdapterFramework;
  run(task: AdapterTask, signal?: AbortSignal): Promise<AdapterResult>;
  getInfo(): AdapterInfo;
  getHealth(): AdapterHealth;
  getStats(): AdapterStats;
  reset?(): void | Promise<void>;
}

export interface AethosAgentProxy {
  id: string;
  framework: AdapterFramework;
  name: string;
  run(input: string, config?: Record<string, unknown>): Promise<AdapterResult>;
  getInfo(): AdapterInfo;
  getHealth(): AdapterHealth;
}

export const AdapterRegistryConfigSchema = z.object({
  autoRegisterBuiltins: z.boolean().default(true),
  maxAdapters: z.number().int().positive().default(20),
});
export type AdapterRegistryConfig = z.infer<typeof AdapterRegistryConfigSchema>;

export const DEFAULT_ADAPTER_REGISTRY_CONFIG: AdapterRegistryConfig = {
  autoRegisterBuiltins: true,
  maxAdapters: 20,
};

export const ADAPTER_FRAMEWORK_DISPLAY_NAMES: Record<AdapterFramework, string> = {
  agno: 'Agno',
  crewai: 'CrewAI',
  autogen: 'AutoGen',
  langchain: 'LangChain',
};
