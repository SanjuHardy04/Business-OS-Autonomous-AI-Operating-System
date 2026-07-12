import { z } from 'zod';

export const StepSchema = z.object({
  id: z.string().min(1),
  agent: z.string().min(1),
  action: z.enum(['call.tool', 'chain', 'send.message', 'shell.run', 'approval.gate']),
  tool: z.string().optional(),
  prompt: z.string().optional(),
  channel: z.string().optional(),
  depends_on: z.array(z.string()).default([]),
  timeout: z.number().int().min(1000).max(300000).default(30000),
  retry: z.number().int().min(0).max(10).default(3),
  retry_backoff: z.number().int().min(100).max(60000).default(1000),
  fallback_step: z.string().optional(),
  on_failed: z.enum(['notify', 'skip', 'pause']).default('notify'),
  input_map: z.record(z.string(), z.string()).optional(),
  output_filter: z.array(z.string()).optional(),
});

export type Step = z.infer<typeof StepSchema>;

export const FlowSchema = z.object({
  id: z.string().min(1).regex(/^[a-zA-Z0-9_-]+$/, 'Flow ID must be alphanumeric, dash, or underscore'),
  label: z.string().min(1).max(200),
  description: z.string().default(''),
  steps: z.array(StepSchema).min(1, 'Flow must have at least one step'),
  schedule: z.string().optional(),
  trigger_on: z.string().optional(),
  trigger_on_flow: z.string().optional(),
  max_runtime: z.number().int().min(60000).max(86400000).default(3600000),
  max_concurrent: z.number().int().min(1).max(100).default(1),
  tags: z.array(z.string()).default([]),
  enabled: z.boolean().default(true),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});

export type Flow = z.infer<typeof FlowSchema>;

export const FlowCreateSchema = z.object({
  id: z.string().min(1).regex(/^[a-zA-Z0-9_-]+$/),
  label: z.string().min(1).max(200),
  description: z.string().default(''),
  steps: z.array(StepSchema).min(1),
  schedule: z.string().optional(),
  trigger_on: z.string().optional(),
  trigger_on_flow: z.string().optional(),
  max_runtime: z.number().int().min(60000).max(86400000).default(3600000),
  max_concurrent: z.number().int().min(1).max(100).default(1),
  tags: z.array(z.string()).default([]),
  enabled: z.boolean().default(true),
});

export type StepStatus = 'pending' | 'running' | 'completed' | 'skipped' | 'failed' | 'timed_out';

export interface StepExecution {
  stepId: string;
  status: StepStatus;
  startedAt: string | null;
  completedAt: string | null;
  duration: number;
  retries: number;
  error: string | null;
  output: Record<string, unknown> | null;
}

export type FlowStatus = 'pending' | 'running' | 'completed' | 'failed' | 'timed_out' | 'paused' | 'skipped';

export interface FlowExecution {
  flowId: string;
  runId: string;
  trigger: string;
  startedAt: string;
  completedAt: string | null;
  status: FlowStatus;
  steps: Record<string, StepExecution>;
  totalDuration: number;
  error: string | null;
  checkpoint: string | null;
}

export interface FlowCheckpoint {
  flowId: string;
  runId: string;
  completedStepIds: string[];
  currentStepId: string | null;
  steps: Record<string, StepExecution>;
  startedAt: string;
  trigger: string;
}

export interface TriggerDefinition {
  type: 'cron' | 'event' | 'flow_completion' | 'manual';
  pattern: string;
  flowId: string;
  enabled: boolean;
  lastFired: string | null;
}

export const MAX_CONCURRENT_FLOWS = 10;
export const DEFAULT_STEP_TIMEOUT = 30000;
export const MAX_PIPELINE_RUNTIME = 3600000;
export const RETRY_MAX = 3;
export const RETRY_BACKOFF_BASE = 1000;
export const QUEUE_BATCH_RATE = 10;
export const HISTORY_RETENTION_DAYS = 90;
export const MAX_DEFINITIONS = 500;
export const MAX_HISTORY_RECORDS = 10000;
export const FLOWS_DIR = 'flows';
export const REPO_DIR = 'flows';

export interface FlowStore {
  listFlows(): Flow[];
  getFlow(id: string): Flow | undefined;
  saveFlow(flow: Flow): boolean;
  deleteFlow(id: string): boolean;
  health(): Record<string, unknown>;
}

export interface HistoryStore {
  append(execution: FlowExecution): boolean;
  list(flowId?: string, limit?: number): FlowExecution[];
  get(runId: string): FlowExecution | undefined;
  health(): Record<string, unknown>;
}
