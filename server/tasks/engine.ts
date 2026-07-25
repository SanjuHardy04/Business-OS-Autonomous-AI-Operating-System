import { readFile, writeFile, appendFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  type Task, type CreateTask, type UpdateTask, type TaskFilter, type TaskConfig, type TaskStats,
  type TaskStatus, type PriorityLevel, type TaskSource,
  TaskSchema, VALID_TRANSITIONS, DEFAULT_TASK_CONFIG, TaskFilterSchema, generateTaskId,
} from './types';

const HOME_DIR = process.env.HOME || process.env.USERPROFILE || '~';
const DEFAULT_DATA_DIR = join(HOME_DIR, '.business-os', 'tasks');

export class TaskEngine {
  private tasks: Map<string, Task> = new Map();
  private config: TaskConfig;
  private dataDir: string;
  private dirty = false;
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private initPromise: Promise<void> | null = null;
  private taskMutex = new Map<string, Promise<void>>();

  constructor(config?: Partial<TaskConfig>) {
    this.config = { ...DEFAULT_TASK_CONFIG, ...config };
    this.dataDir = this.config.dataDir ?? DEFAULT_DATA_DIR;
  }

  async init(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = (async () => {
      await mkdir(this.dataDir, { recursive: true });
      await this.load();
      this.flushTimer = setInterval(() => this.flush(), 5_000);
    })();
    return this.initPromise;
  }

  async shutdown(): Promise<void> {
    if (this.flushTimer) clearInterval(this.flushTimer);
    await this.flush();
    this.tasks.clear();
    this.initPromise = null;
  }

  async createTask(input: CreateTask): Promise<Task> {
    await this.ensureInit();
    const now = new Date().toISOString();
    const task: Task = TaskSchema.parse({
      id: generateTaskId(),
      title: input.title,
      description: input.description,
      status: 'pending_approval',
      source: input.source,
      priority: input.priority,
      priorityScore: this.computePriorityScore(input.priority),
      aiSuggestedPriority: null,
      assignedTo: input.assignedTo,
      createdBy: 'ai',
      projectId: input.projectId ?? null,
      dueDate: input.dueDate ?? null,
      approvedAt: null,
      blockedReason: '',
      tags: input.tags ?? [],
      metadata: input.metadata ?? null,
      createdAt: now,
      updatedAt: now,
      completedAt: null,
      deletedAt: null,
    });
    await this.runMutex(task.id, async () => {
      this.tasks.set(task.id, task);
      this.dirty = true;
    });
    return task;
  }

  async getTask(id: string): Promise<Task | null> {
    await this.ensureInit();
    const task = this.tasks.get(id);
    if (!task || task.deletedAt) return null;
    return task;
  }

  async updateTask(id: string, input: UpdateTask): Promise<Task | null> {
    await this.ensureInit();
    return this.runMutex(id, async () => {
      const existing = this.tasks.get(id);
      if (!existing || existing.deletedAt) return null;
      const now = new Date().toISOString();
      let updated: Task = { ...existing, ...input, id: existing.id, createdAt: existing.createdAt, updatedAt: now };
      if (input.status && input.status !== existing.status) {
        const allowed = VALID_TRANSITIONS[existing.status];
        if (!allowed || !allowed.includes(input.status)) {
          throw new Error(`Invalid transition: ${existing.status} -> ${input.status}`);
        }
        if (input.status === 'done') updated.completedAt = now;
        if (input.status === 'next_up' && !updated.approvedAt) updated.approvedAt = now;
      }
      if (input.priority && input.priority !== existing.priority) {
        updated.priorityScore = this.computePriorityScore(input.priority);
      }
      this.tasks.set(id, TaskSchema.parse(updated));
      this.dirty = true;
      return this.tasks.get(id)!;
    });
  }

  async deleteTask(id: string, permanent = false): Promise<boolean> {
    await this.ensureInit();
    return this.runMutex(id, async () => {
      const existing = this.tasks.get(id);
      if (!existing) return false;
      if (permanent) {
        this.tasks.delete(id);
      } else {
        this.tasks.set(id, { ...existing, deletedAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
      }
      this.dirty = true;
      return true;
    });
  }

  async approveTasks(taskIds: string[]): Promise<Task[]> {
    await this.ensureInit();
    const approved: Task[] = [];
    for (const id of taskIds) {
      const task = await this.updateTask(id, { status: 'next_up' });
      if (task) approved.push(task);
    }
    return approved;
  }

  async approveSuggested(taskId: string): Promise<Task | null> {
    await this.ensureInit();
    return this.updateTask(taskId, { status: 'next_up' });
  }

  async assignTask(taskId: string, assignee: string): Promise<Task | null> {
    return this.updateTask(taskId, { assignedTo: assignee });
  }

  async reorderTask(taskId: string, newPriority: PriorityLevel): Promise<Task | null> {
    return this.updateTask(taskId, { priority: newPriority });
  }

  async listTasks(filter?: Partial<TaskFilter>): Promise<{ tasks: Task[]; total: number }> {
    await this.ensureInit();
    const parsed = TaskFilterSchema.parse({
      sortBy: 'createdAt',
      sortOrder: 'desc',
      limit: 50,
      offset: 0,
      includeDeleted: false,
      ...filter,
    });
    let all = Array.from(this.tasks.values());
    if (!parsed.includeDeleted) all = all.filter(t => !t.deletedAt);
    if (parsed.status) all = all.filter(t => t.status === parsed.status);
    if (parsed.priority) all = all.filter(t => t.priority === parsed.priority);
    if (parsed.source) all = all.filter(t => t.source === parsed.source);
    if (parsed.assignedTo) all = all.filter(t => t.assignedTo === parsed.assignedTo);
    if (parsed.projectId) all = all.filter(t => t.projectId === parsed.projectId);
    if (parsed.tag) all = all.filter(t => t.tags.includes(parsed.tag!));
    if (parsed.search) {
      const q = parsed.search.toLowerCase();
      all = all.filter(t => t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q));
    }
    if (parsed.overdue) {
      const now = new Date();
      all = all.filter(t => t.dueDate && new Date(t.dueDate) < now && t.status !== 'done');
    }
    if (parsed.needsApproval) all = all.filter(t => t.status === 'pending_approval');
    all.sort((a, b) => {
      const dir = parsed.sortOrder === 'asc' ? 1 : -1;
      const aVal = a[parsed.sortBy];
      const bVal = b[parsed.sortBy];
      if (aVal == null) return 1;
      if (bVal == null) return -1;
      if (aVal < bVal) return -1 * dir;
      if (aVal > bVal) return dir;
      return 0;
    });
    const total = all.length;
    const tasks = all.slice(parsed.offset, parsed.offset + parsed.limit);
    return { tasks, total };
  }

  async getStats(): Promise<TaskStats> {
    await this.ensureInit();
    const all = Array.from(this.tasks.values()).filter(t => !t.deletedAt);
    const byStatus: Record<string, number> = {};
    const byPriority: Record<string, number> = {};
    const bySource: Record<string, number> = {};
    let overdue = 0;
    const now = new Date();
    for (const t of all) {
      byStatus[t.status] = (byStatus[t.status] || 0) + 1;
      byPriority[t.priority] = (byPriority[t.priority] || 0) + 1;
      bySource[t.source] = (bySource[t.source] || 0) + 1;
      if (t.dueDate && new Date(t.dueDate) < now && t.status !== 'done') overdue++;
    }
    const today = new Date().toISOString().slice(0, 10);
    const approvedToday = all.filter(t => t.approvedAt?.startsWith(today)).length;
    return {
      total: all.length,
      byStatus,
      byPriority,
      bySource,
      overdue,
      pendingApproval: byStatus.pending_approval || 0,
      approvedToday,
    };
  }

  async generateTasks(source: string, context: string, instructions?: string): Promise<Task[]> {
    await this.ensureInit();
    const generated: Task[] = [];
    const parsedSources: TaskSource[] = ['ai_incident', 'ai_feedback', 'ai_roadmap', 'ai_sop', 'ai_general'];
    const taskSource = parsedSources[['incident', 'feedback', 'roadmap', 'sop', 'general'].indexOf(source)] || 'ai_general';
    const lines = context.split('\n').filter(l => l.trim()).slice(0, 10);
    for (const line of lines) {
      if (this.tasks.size >= this.config.maxTasks) break;
      const task = await this.createTask({
        title: line.length > 100 ? line.slice(0, 100) + '…' : line,
        description: instructions ? `${instructions}\n\n${line}` : line,
        source: taskSource,
        priority: 'medium',
      });
      generated.push(task);
    }
    return generated;
  }

  async autoArchive(): Promise<number> {
    await this.ensureInit();
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - this.config.autoArchiveDays);
    let archived = 0;
    for (const [id, task] of this.tasks) {
      if (task.deletedAt) continue;
      if (task.status === 'done' || task.status === 'archived') {
        const updated = new Date(task.updatedAt);
        if (updated < cutoff) {
          this.tasks.set(id, { ...task, status: 'archived', deletedAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
          archived++;
        }
      }
    }
    if (archived > 0) this.dirty = true;
    return archived;
  }

  async prune(maxTasks?: number): Promise<number> {
    await this.ensureInit();
    const limit = maxTasks ?? this.config.maxTasks;
    if (this.tasks.size <= limit) return 0;
    const sorted = Array.from(this.tasks.entries())
      .filter(([, t]) => !t.deletedAt)
      .sort((a, b) => new Date(a[1].updatedAt).getTime() - new Date(b[1].updatedAt).getTime());
    const toRemove = sorted.slice(0, sorted.length - limit);
    for (const [id] of toRemove) this.tasks.delete(id);
    this.dirty = true;
    return toRemove.length;
  }

  async getTimeline(taskId: string): Promise<Task[]> {
    await this.ensureInit();
    const task = this.tasks.get(taskId);
    if (!task) return [];
    return [task];
  }

  computePriorityScore(priority: PriorityLevel): number {
    const base: Record<PriorityLevel, number> = { critical: 85, high: 70, medium: 50, low: 30 };
    return base[priority] ?? 50;
  }

  private async load(): Promise<void> {
    const path = join(this.dataDir, 'tasks.jsonl');
    if (!existsSync(path)) return;
    const content = await readFile(path, 'utf-8');
    const lines = content.split('\n').filter(l => l.trim());
    for (const line of lines) {
      try {
        const parsed = JSON.parse(line);
        const task = TaskSchema.parse(parsed);
        this.tasks.set(task.id, task);
      } catch { /* skip malformed lines */ }
    }
  }

  private async flush(): Promise<void> {
    if (!this.dirty) return;
    this.dirty = false;
    const path = join(this.dataDir, 'tasks.jsonl');
    const lines: string[] = [];
    for (const task of this.tasks.values()) lines.push(JSON.stringify(task));
    await writeFile(path, lines.join('\n') + '\n', 'utf-8');
  }

  private async ensureInit(): Promise<void> {
    if (!this.initPromise) await this.init();
    else await this.initPromise;
  }

  private async runMutex<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const existing = this.taskMutex.get(key) || Promise.resolve();
    const next = existing.then(fn, fn);
    this.taskMutex.set(key, next.then(() => {}, () => {}));
    return next;
  }
}
