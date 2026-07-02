import { z } from 'zod';

export const SopStepSchema = z.object({
  order: z.number().int().positive(),
  action: z.string().min(1),
  agentId: z.string().optional(),
  tools: z.array(z.string()).default([]),
  condition: z.string().optional(),
  expectedOutput: z.string().optional(),
  retryCount: z.number().int().min(0).default(1),
  timeout: z.number().int().positive().default(300),
});

export const SopTriggerSchema = z.object({
  type: z.enum(['manual', 'schedule', 'event', 'threshold', 'chain']),
  value: z.string().default(''),
});

export const CreateSopSchema = z.object({
  name: z.string().min(1),
  departmentId: z.string().min(1),
  description: z.string().default(''),
  trigger: SopTriggerSchema.default({ type: 'manual', value: '' }),
  priority: z.number().int().min(1).max(5).default(3),
  steps: z.array(SopStepSchema).min(1),
  tags: z.array(z.string()).default([]),
  enabled: z.boolean().default(true),
});

export const UpdateSopSchema = CreateSopSchema.partial();

export interface SopStep {
  order: number;
  action: string;
  agentId?: string;
  tools: string[];
  condition?: string;
  expectedOutput?: string;
  retryCount: number;
  timeout: number;
}

export interface SopTrigger {
  type: 'manual' | 'schedule' | 'event' | 'threshold' | 'chain';
  value: string;
}

export interface Sop {
  id: string;
  name: string;
  departmentId: string;
  description: string;
  trigger: SopTrigger;
  priority: number;
  steps: SopStep[];
  tags: string[];
  enabled: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface SopExecution {
  id: string;
  sopId: string;
  sopName: string;
  status: 'running' | 'completed' | 'failed' | 'cancelled';
  currentStep: number;
  totalSteps: number;
  startedAt: string;
  completedAt?: string;
  error?: string;
  stepResults: SopStepResult[];
}

export interface SopStepResult {
  order: number;
  action: string;
  status: 'pending' | 'running' | 'success' | 'failed' | 'skipped';
  startedAt?: string;
  completedAt?: string;
  output?: string;
  error?: string;
  retries: number;
}
