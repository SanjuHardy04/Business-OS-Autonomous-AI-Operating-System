import { z } from 'zod';

export const TASK_STATUSES = ['pending_approval', 'next_up', 'in_progress', 'blocked', 'done', 'archived'] as const;
export type TaskStatus = typeof TASK_STATUSES[number];

export const VALID_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  pending_approval: ['next_up', 'archived'],
  next_up: ['in_progress', 'blocked', 'archived'],
  in_progress: ['blocked', 'done', 'next_up'],
  blocked: ['in_progress', 'next_up', 'archived'],
  done: ['archived'],
  archived: [],
};

export const PRIORITY_LEVELS = ['critical', 'high', 'medium', 'low'] as const;
export type PriorityLevel = typeof PRIORITY_LEVELS[number];

export const TASK_SOURCES = ['manual', 'ai_incident', 'ai_feedback', 'ai_roadmap', 'ai_sop', 'ai_general'] as const;
export type TaskSource = typeof TASK_SOURCES[number];

export const TaskSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(500),
  description: z.string().max(10000).default(''),
  status: z.enum(TASK_STATUSES).default('pending_approval'),
  source: z.enum(TASK_SOURCES).default('manual'),
  priority: z.enum(PRIORITY_LEVELS).default('medium'),
  priorityScore: z.number().min(0).max(100).default(50),
  aiSuggestedPriority: z.enum(PRIORITY_LEVELS).nullable().default(null),
  assignedTo: z.string().default('ai'),
  createdBy: z.string().default('ai'),
  projectId: z.string().nullable().default(null),
  dueDate: z.string().datetime().nullable().default(null),
  approvedAt: z.string().datetime().nullable().default(null),
  blockedReason: z.string().max(2000).default(''),
  tags: z.array(z.string().max(50)).default([]),
  metadata: z.record(z.string(), z.unknown()).nullable().default(null),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  completedAt: z.string().datetime().nullable().default(null),
  deletedAt: z.string().datetime().nullable().default(null),
});
export type Task = z.infer<typeof TaskSchema>;

export const CreateTaskSchema = z.object({
  title: z.string().min(1).max(500),
  description: z.string().max(10000).default(''),
  source: z.enum(TASK_SOURCES).default('manual'),
  priority: z.enum(PRIORITY_LEVELS).default('medium'),
  assignedTo: z.string().default('ai'),
  projectId: z.string().nullable().default(null),
  dueDate: z.string().datetime().nullable().default(null),
  tags: z.array(z.string().max(50)).default([]),
  metadata: z.record(z.string(), z.unknown()).nullable().default(null),
});
export type CreateTask = z.input<typeof CreateTaskSchema>;

export const UpdateTaskSchema = z.object({
  title: z.string().min(1).max(500).optional(),
  description: z.string().max(10000).optional(),
  status: z.enum(TASK_STATUSES).optional(),
  priority: z.enum(PRIORITY_LEVELS).optional(),
  assignedTo: z.string().optional(),
  projectId: z.string().nullable().optional(),
  dueDate: z.string().datetime().nullable().optional(),
  blockedReason: z.string().max(2000).optional(),
  tags: z.array(z.string().max(50)).optional(),
  metadata: z.record(z.string(), z.unknown()).nullable().optional(),
});
export type UpdateTask = z.input<typeof UpdateTaskSchema>;

export const TaskFilterSchema = z.object({
  status: z.enum(TASK_STATUSES).optional(),
  priority: z.enum(PRIORITY_LEVELS).optional(),
  source: z.enum(TASK_SOURCES).optional(),
  assignedTo: z.string().optional(),
  projectId: z.string().optional(),
  tag: z.string().max(50).optional(),
  search: z.string().max(200).optional(),
  overdue: z.boolean().optional(),
  needsApproval: z.boolean().optional(),
  includeDeleted: z.boolean().default(false),
  sortBy: z.enum(['createdAt', 'updatedAt', 'dueDate', 'priorityScore', 'title']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  limit: z.number().int().min(1).max(200).default(50),
  offset: z.number().int().min(0).default(0),
});
export type TaskFilter = z.input<typeof TaskFilterSchema>;

export const TaskConfigSchema = z.object({
  maxTasks: z.number().int().min(100).max(100000).default(5000),
  autoArchiveDays: z.number().int().min(1).max(365).default(90),
  priorityThresholds: z.object({
    critical: z.number().min(0).max(100).default(80),
    high: z.number().min(0).max(100).default(60),
    medium: z.number().min(0).max(100).default(40),
  }).default({ critical: 80, high: 60, medium: 40 }),
  aiGenerationModel: z.string().default('claude-sonnet-5'),
  dataDir: z.string().optional(),
});
export type TaskConfig = z.infer<typeof TaskConfigSchema>;

export const DEFAULT_TASK_CONFIG: TaskConfig = {
  maxTasks: 5000,
  autoArchiveDays: 90,
  priorityThresholds: { critical: 80, high: 60, medium: 40 },
  aiGenerationModel: 'claude-sonnet-5',
};

export const GenerateTaskSchema = z.object({
  source: z.enum(['incident', 'feedback', 'roadmap', 'sop', 'general']),
  context: z.string().min(1).max(10000),
  instructions: z.string().max(2000).default(''),
});
export type GenerateTaskInput = z.input<typeof GenerateTaskSchema>;

export const ApproveTaskSchema = z.object({
  taskIds: z.array(z.string().min(1)).min(1),
});
export type ApproveTaskInput = z.input<typeof ApproveTaskSchema>;

export const TaskStatsSchema = z.object({
  total: z.number(),
  byStatus: z.record(z.string(), z.number()),
  byPriority: z.record(z.string(), z.number()),
  bySource: z.record(z.string(), z.number()),
  overdue: z.number(),
  pendingApproval: z.number(),
  approvedToday: z.number(),
});
export type TaskStats = z.infer<typeof TaskStatsSchema>;

export function generateTaskId(): string {
  return crypto.randomUUID();
}
