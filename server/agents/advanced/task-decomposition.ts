import { z } from 'zod';

// ─── Schemas ──────────────────────────────────────────────────────

export const TaskNodeSchema = z.object({
  id: z.string().min(1).max(64),
  parentId: z.string().nullable().default(null),
  description: z.string().min(1),
  status: z.enum(['pending', 'assigned', 'running', 'completed', 'failed', 'blocked']).default('pending'),
  assignedTo: z.string().optional(),
  dependencies: z.array(z.string()).default([]),
  estimatedComplexity: z.number().int().min(1).max(10).default(5),
  output: z.string().default(''),
  subtaskIds: z.array(z.string()).default([]),
  subtasks: z.array(z.lazy(() => TaskNodeSchema)).default([]),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});
export type TaskNode = z.infer<typeof TaskNodeSchema>;

export const DecompositionConfigSchema = z.object({
  maxDepth: z.number().int().min(1).max(20).default(5),
  maxSubtasksPerLevel: z.number().int().min(1).max(20).default(8),
  parallelExecution: z.boolean().default(true),
  mergeStrategy: z.enum(['auto', 'manual']).default('auto'),
  autoAssign: z.boolean().default(false),
});
export type DecompositionConfig = z.infer<typeof DecompositionConfigSchema>;

export const DecompositionPlanSchema = z.object({
  id: z.string().min(1).max(64),
  description: z.string().min(1),
  rootTask: TaskNodeSchema,
  config: DecompositionConfigSchema,
  status: z.enum(['draft', 'in_progress', 'completed']).default('draft'),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});
export type DecompositionPlan = z.infer<typeof DecompositionPlanSchema>;

export const DecompositionStatsSchema = z.object({
  totalPlans: z.number().int().nonnegative(),
  totalTasks: z.number().int().nonnegative(),
  completedTasks: z.number().int().nonnegative(),
  failedTasks: z.number().int().nonnegative(),
  blockedTasks: z.number().int().nonnegative(),
  parallelizableTasks: z.number().int().nonnegative(),
  avgDepth: z.number().nonnegative(),
  avgCompletionRate: z.number().min(0).max(100),
});
export type DecompositionStats = z.infer<typeof DecompositionStatsSchema>;

export const DecompositionHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded']),
  activePlans: z.number().int().nonnegative(),
  totalTasksTracked: z.number().int().nonnegative(),
  avgCompletionRate: z.number().min(0).max(100),
});
export type DecompositionHealth = z.infer<typeof DecompositionHealthSchema>;

// ─── Helpers ──────────────────────────────────────────────────────

let idCounter = 0;
function genId(prefix = 't'): string {
  idCounter++;
  return `${prefix}-${idCounter}-${Date.now().toString(36)}`;
}

// ─── Decomposition Logic ──────────────────────────────────────────

const SUBTASK_PATTERNS: Record<string, string[]> = {
  research: ['research', 'analyze', 'investigate', 'study', 'review', 'gather data', 'market analysis', 'competitive analysis'],
  planning: ['plan', 'strategy', 'roadmap', 'timeline', 'schedule', 'budget', 'resource allocation'],
  create: ['create', 'build', 'develop', 'write', 'design', 'generate', 'produce', 'implement'],
  quality: ['test', 'review', 'validate', 'verify', 'qa', 'audit', 'check', 'inspect'],
  deploy: ['deploy', 'launch', 'release', 'publish', 'distribute', 'ship', 'roll out'],
  communicate: ['communicate', 'present', 'report', 'document', 'notify', 'announce'],
};

function classifyTaskCategory(description: string): string[] {
  const lower = description.toLowerCase();
  const categories: string[] = [];
  for (const [cat, patterns] of Object.entries(SUBTASK_PATTERNS)) {
    if (patterns.some(p => lower.includes(p))) {
      categories.push(cat);
    }
  }
  return categories.length > 0 ? categories : ['research'];
}

function estimateComplexity(description: string): number {
  const length = description.length;
  if (length > 200) return 8;
  if (length > 100) return 6;
  if (length > 50) return 4;
  return 3;
}

function generateSubtasks(description: string, parentId: string, maxSubtasks: number): TaskNode[] {
  const lower = description.toLowerCase();
  const subtasks: TaskNode[] = [];
  const now = new Date().toISOString();
  let added = 0;

  if (lower.includes('go-to-market') || lower.includes('product launch') || lower.includes('marketing')) {
    const items = [
      { desc: 'Market Research — Analyze target market size, demographics, and trends', cat: ['research'] },
      { desc: 'Competitive Analysis — Evaluate competitors strengths, weaknesses, and positioning', cat: ['research'] },
      { desc: 'Pricing Strategy — Determine optimal pricing based on value and competition', cat: ['planning'] },
      { desc: 'Channel Plan — Define distribution channels and partnership strategy', cat: ['planning'] },
      { desc: 'Campaign Creation — Develop marketing materials and messaging', cat: ['create'] },
      { desc: 'Budget & Timeline — Set milestones, budget allocation, and launch timeline', cat: ['planning'] },
      { desc: 'Launch Execution — Execute go-to-market plan across all channels', cat: ['deploy'] },
    ];
    for (const item of items) {
      if (added >= maxSubtasks) break;
      const id = genId();
      subtasks.push({
        id, parentId, description: item.desc,
        status: 'pending', dependencies: [], estimatedComplexity: estimateComplexity(item.desc),
        output: '', subtaskIds: [], subtasks: [], createdAt: now, updatedAt: now,
      });
      added++;
    }
  } else if (lower.includes('report') || lower.includes('analysis') || lower.includes('research')) {
    const items = [
      { desc: 'Data Collection — Gather raw data from relevant sources', cat: ['research'] },
      { desc: 'Data Cleaning — Validate and clean collected data', cat: ['research'] },
      { desc: 'Initial Analysis — Perform preliminary analysis and identify patterns', cat: ['research'] },
      { desc: 'Deep Dive — Conduct detailed analysis on key findings', cat: ['research'] },
      { desc: 'Visualization — Create charts and visual representations', cat: ['create'] },
      { desc: 'Report Writing — Compile findings into structured report', cat: ['create'] },
      { desc: 'Review & Revision — Peer review and incorporate feedback', cat: ['quality'] },
    ];
    for (const item of items) {
      if (added >= maxSubtasks) break;
      const id = genId();
      subtasks.push({
        id, parentId, description: item.desc,
        status: 'pending', dependencies: [], estimatedComplexity: estimateComplexity(item.desc),
        output: '', subtaskIds: [], subtasks: [], createdAt: now, updatedAt: now,
      });
      added++;
    }
  } else if (lower.includes('build') || lower.includes('develop') || lower.includes('create') || lower.includes('implement')) {
    const items = [
      { desc: 'Requirements Gathering — Define specifications and acceptance criteria', cat: ['planning'] },
      { desc: 'Architecture Design — Design system architecture and component structure', cat: ['planning'] },
      { desc: 'Implementation — Build core functionality', cat: ['create'] },
      { desc: 'Testing — Write and run tests for all components', cat: ['quality'] },
      { desc: 'Documentation — Write usage docs and API references', cat: ['communicate'] },
      { desc: 'Deployment — Deploy to target environment', cat: ['deploy'] },
    ];
    for (const item of items) {
      if (added >= maxSubtasks) break;
      const id = genId();
      subtasks.push({
        id, parentId, description: item.desc,
        status: 'pending', dependencies: [], estimatedComplexity: estimateComplexity(item.desc),
        output: '', subtaskIds: [], subtasks: [], createdAt: now, updatedAt: now,
      });
      added++;
    }
  } else {
    const cats = classifyTaskCategory(description);
    const templates: Record<string, string> = {
      research: 'Research & Analysis — Gather and analyze relevant information',
      planning: 'Planning & Strategy — Develop approach and timeline',
      create: 'Content Creation — Produce deliverable output',
      quality: 'Quality Review — Review and validate results',
      deploy: 'Deployment & Rollout — Deploy to production',
    };
    for (const cat of cats) {
      if (added >= maxSubtasks) break;
      const tpl = templates[cat] || 'Research & Analysis — Gather and analyze relevant information';
      const id = genId();
      subtasks.push({
        id, parentId, description: tpl,
        status: 'pending', dependencies: [], estimatedComplexity: estimateComplexity(tpl),
        output: '', subtaskIds: [], subtasks: [], createdAt: now, updatedAt: now,
      });
      added++;
    }
  }

  return subtasks;
}

function resolveDependencies(subtasks: TaskNode[]): void {
  const categories: { id: string; cat: string[] }[] = subtasks.map(t => ({
    id: t.id,
    cat: classifyTaskCategory(t.description),
  }));

  const order: string[] = ['research', 'planning', 'create', 'quality', 'deploy', 'communicate'];

  for (const { id, cat } of categories) {
    const minIdx = Math.min(...cat.map(c => {
      const i = order.indexOf(c);
      return i === -1 ? order.length : i;
    }));
    const deps = categories.filter(({ id: oid, cat: ocat }) => {
      if (oid === id) return false;
      const oMinIdx = Math.min(...ocat.map(c => {
        const i = order.indexOf(c);
        return i === -1 ? order.length : i;
      }));
      return oMinIdx < minIdx;
    }).map(d => d.id);
    const task = subtasks.find(t => t.id === id);
    if (task) {
      task.dependencies = deps;
    }
  }
}

function getParallelBatchesFromGraph(tasks: TaskNode[]): TaskNode[][] {
  const remaining = new Set(tasks.map(t => t.id));
  const completed = new Set<string>();
  const batches: TaskNode[][] = [];
  const taskMap = new Map(tasks.map(t => [t.id, t]));

  while (remaining.size > 0) {
    const batch = tasks.filter(t =>
      remaining.has(t.id) &&
      t.dependencies.every(d => completed.has(d))
    );
    if (batch.length === 0) {
      const blocked = tasks.filter(t => remaining.has(t.id));
      batches.push(blocked);
      break;
    }
    batches.push(batch);
    for (const t of batch) {
      remaining.delete(t.id);
      completed.add(t.id);
    }
  }
  return batches;
}

function computeDepth(node: TaskNode, taskMap: Map<string, TaskNode>, depth = 1): number {
  if (node.subtaskIds.length === 0) return depth;
  let max = depth;
  for (const sid of node.subtaskIds) {
    const child = taskMap.get(sid);
    if (child) {
      max = Math.max(max, computeDepth(child, taskMap, depth + 1));
    }
  }
  return max;
}

function flattenSubtasks(node: TaskNode): TaskNode[] {
  let result: TaskNode[] = [];
  for (const child of node.subtasks) {
    result.push(child);
    result = result.concat(flattenSubtasks(child));
  }
  return result;
}

function findTaskByIdHelper(plan: DecompositionPlan, taskId: string): TaskNode | undefined {
  const queue: TaskNode[] = [plan.rootTask];
  while (queue.length > 0) {
    const node = queue.shift()!;
    if (node.id === taskId) return node;
    for (const child of node.subtasks) {
      queue.push(child);
    }
  }
  return undefined;
}

export class TaskDecompositionEngine {
  private plans: Map<string, DecompositionPlan> = new Map();

  decompose(description: string, config?: Partial<DecompositionConfig>): DecompositionPlan {
    const cfg = DecompositionConfigSchema.parse(config ?? {});
    const now = new Date().toISOString();
    const planId = genId('plan');
    const rootId = genId('root');
    const rootTask: TaskNode = {
      id: rootId, parentId: null, description,
      status: 'pending', dependencies: [], estimatedComplexity: estimateComplexity(description),
      output: '', subtaskIds: [], createdAt: now, updatedAt: now,
    };

    const subTasks = generateSubtasks(description, rootId, cfg.maxSubtasksPerLevel);
    resolveDependencies(subTasks);
    rootTask.subtasks = subTasks;
    rootTask.subtaskIds = subTasks.map(t => t.id);

    const plan: DecompositionPlan = {
      id: planId, description, rootTask,
      config: cfg, status: 'draft',
      createdAt: now, updatedAt: now,
    };

    const taskMap = this.buildTaskMap(plan);
    for (const t of subTasks) taskMap.set(t.id, t);
    plan.rootTask = rootTask;

    this.plans.set(planId, plan);
    return JSON.parse(JSON.stringify(plan));
  }

  getPlan(id: string): DecompositionPlan | undefined {
    const plan = this.plans.get(id);
    return plan ? JSON.parse(JSON.stringify(plan)) : undefined;
  }

  listPlans(): DecompositionPlan[] {
    return Array.from(this.plans.values()).map(p => JSON.parse(JSON.stringify(p)));
  }

  updateTaskStatus(planId: string, taskId: string, status: TaskNode['status']): TaskNode {
    const plan = this.plans.get(planId);
    if (!plan) throw new Error(`Plan ${planId} not found`);
    const task = this.findTask(plan, taskId);
    if (!task) throw new Error(`Task ${taskId} not found in plan ${planId}`);
    task.status = status;
    task.updatedAt = new Date().toISOString();

    const allDone = this.allDescendantsComplete(plan, plan.rootTask);
    if (allDone && status === 'completed') {
      plan.status = 'completed';
      plan.updatedAt = new Date().toISOString();
    } else if (plan.status === 'draft' && status !== 'pending') {
      plan.status = 'in_progress';
      plan.updatedAt = new Date().toISOString();
    }

    return JSON.parse(JSON.stringify(task));
  }

  private allDescendantsComplete(plan: DecompositionPlan, node: TaskNode): boolean {
    if (node.subtasks.length === 0) {
      return node.status === 'completed' || node.status === 'failed';
    }
    for (const child of node.subtasks) {
      if (!this.allDescendantsComplete(plan, child)) return false;
    }
    return node.subtasks.every(child => {
      return child.status === 'completed' || child.status === 'failed';
    });
  }

  getPendingTasks(planId?: string): TaskNode[] {
    let allPlans: DecompositionPlan[];
    if (planId) {
      const p = this.plans.get(planId);
      allPlans = p ? [p] : [];
    } else {
      allPlans = Array.from(this.plans.values());
    }
    const result: TaskNode[] = [];
    for (const plan of allPlans) {
      const tasks = this.getAllTasks(plan);
      for (const t of tasks) {
        if (t.status === 'pending') result.push(t);
      }
    }
    return result;
  }

  getTasksReadyForExecution(planId: string): TaskNode[] {
    const plan = this.plans.get(planId);
    if (!plan) return [];
    const tasks = this.getAllTasks(plan);
    const completed = new Set(
      tasks.filter(t => t.status === 'completed' || t.status === 'failed').map(t => t.id)
    );
    return tasks.filter(t =>
      (t.status === 'pending' || t.status === 'assigned') &&
      t.dependencies.every(d => completed.has(d))
    );
  }

  getParallelBatches(planId: string): TaskNode[][] {
    const plan = this.plans.get(planId);
    if (!plan) return [];
    const tasks = this.getAllTasks(plan);
    return getParallelBatchesFromGraph(tasks);
  }

  assignTask(planId: string, taskId: string, agentId: string): TaskNode {
    const plan = this.plans.get(planId);
    if (!plan) throw new Error(`Plan ${planId} not found`);
    const task = this.findTask(plan, taskId);
    if (!task) throw new Error(`Task ${taskId} not found in plan ${planId}`);
    task.assignedTo = agentId;
    task.status = 'assigned';
    task.updatedAt = new Date().toISOString();
    return JSON.parse(JSON.stringify(task));
  }

  getCriticalPath(planId: string): string[] {
    const plan = this.plans.get(planId);
    if (!plan) return [];
    const tasks = this.getAllTasks(plan);
    if (tasks.length === 0) return [];

    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const longest: { path: string[]; weight: number } = { path: [], weight: 0 };

    function dfs(currentId: string, path: string[], weight: number): void {
      const current = taskMap.get(currentId);
      if (!current) return;
      const newPath = [...path, current.id];
      const newWeight = weight + current.estimatedComplexity;

      const dependents = tasks.filter(t => t.dependencies.includes(current.id));
      if (dependents.length === 0) {
        if (newWeight > longest.weight) {
          longest.path = newPath;
          longest.weight = newWeight;
        }
        return;
      }
      for (const dep of dependents) {
        dfs(dep.id, newPath, newWeight);
      }
    }

    const roots = tasks.filter(t => t.dependencies.length === 0);
    for (const root of roots) {
      dfs(root.id, [], 0);
    }

    return longest.path;
  }

  removePlan(id: string): boolean {
    return this.plans.delete(id);
  }

  clear(): void {
    this.plans.clear();
  }

  getStats(): DecompositionStats {
    const allPlans = Array.from(this.plans.values());
    let totalTasks = 0;
    let completedTasks = 0;
    let failedTasks = 0;
    let blockedTasks = 0;
    let totalDepth = 0;
    let completions = 0;

    for (const plan of allPlans) {
      const taskMap = this.buildTaskMap(plan);
      const tasks = Array.from(taskMap.values());
      totalTasks += tasks.length;

      for (const t of tasks) {
        if (t.status === 'completed') completedTasks++;
        if (t.status === 'failed') failedTasks++;
        if (t.status === 'blocked') blockedTasks++;
      }

      const depth = computeDepth(plan.rootTask, taskMap);
      totalDepth += depth;
    }

    const parallelizableTasks = this.countParallelizable(allPlans);

    const avgDepth = allPlans.length > 0 ? totalDepth / allPlans.length : 0;
    const completionRate = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;

    return {
      totalPlans: allPlans.length,
      totalTasks,
      completedTasks,
      failedTasks,
      blockedTasks,
      parallelizableTasks,
      avgDepth,
      avgCompletionRate: completionRate,
    };
  }

  getHealth(): DecompositionHealth {
    const allPlans = Array.from(this.plans.values());
    const activePlans = allPlans.filter(p => p.status === 'in_progress').length;
    let totalTasks = 0;
    let completedTasks = 0;

    for (const plan of allPlans) {
      const tasks = this.getAllTasks(plan);
      totalTasks += tasks.length;
      completedTasks += tasks.filter(t => t.status === 'completed').length;
    }

    const rate = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 100;
    return {
      status: allPlans.length > 0 ? 'healthy' : 'degraded',
      activePlans,
      totalTasksTracked: totalTasks,
      avgCompletionRate: rate,
    };
  }

  exportData(): { plans: DecompositionPlan[] } {
    return { plans: Array.from(this.plans.values()).map(p => JSON.parse(JSON.stringify(p))) };
  }

  importData(data: { plans?: DecompositionPlan[] }): { imported: number } {
    let imported = 0;
    if (data.plans) {
      for (const p of data.plans) {
        const parsed = DecompositionPlanSchema.parse(p);
        if (!this.plans.has(parsed.id)) {
          this.plans.set(parsed.id, parsed);
          imported++;
        }
      }
    }
    return { imported };
  }

  // ─── Private Helpers ───────────────────────────────────────────

  private buildTaskMap(plan: DecompositionPlan): Map<string, TaskNode> {
    const map = new Map<string, TaskNode>();
    const walk = (node: TaskNode) => {
      map.set(node.id, node);
      for (const child of node.subtasks) {
        walk(child);
      }
    };
    walk(plan.rootTask);
    return map;
  }

  private findTask(plan: DecompositionPlan, taskId: string): TaskNode | undefined {
    return findTaskByIdHelper(plan, taskId);
  }

  private getAllTasks(plan: DecompositionPlan): TaskNode[] {
    const taskMap = this.buildTaskMap(plan);
    return Array.from(taskMap.values()).filter(t => t.id !== plan.rootTask.id);
  }

  private countParallelizable(allPlans: DecompositionPlan[]): number {
    let count = 0;
    for (const plan of allPlans) {
      const batches = this.getParallelBatches(plan.id);
      for (const batch of batches) {
        if (batch.length > 1) count += batch.length;
      }
    }
    return count;
  }
}

export const taskDecompositionEngine = new TaskDecompositionEngine();
