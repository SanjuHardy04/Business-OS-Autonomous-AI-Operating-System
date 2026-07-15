import { randomUUID } from 'node:crypto';

export type TaskPriority = 1 | 2 | 3 | 4 | 5;
export type TaskStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface QueueTask {
  id: string;
  agentId: string;
  task: string;
  priority: TaskPriority;
  status: TaskStatus;
  enqueuedAt: string;
  startedAt?: string;
  completedAt?: string;
  result?: string;
  error?: string;
  metadata?: Record<string, unknown>;
}

export interface QueueStats {
  totalTasks: number;
  totalQueued: number;
  totalRunning: number;
  totalCompleted: number;
  totalFailed: number;
  totalCancelled: number;
  agents: number;
  perAgent: Record<string, { queued: number; running: number }>;
}

export type QueueEventType = 'enqueued' | 'started' | 'completed' | 'failed' | 'cancelled' | 'promoted';
export type QueueCallback = (event: QueueEvent) => void;

export interface QueueEvent {
  type: QueueEventType;
  task: QueueTask;
  timestamp: string;
}

const PRIORITY_ORDER: TaskPriority[] = [1, 2, 3, 4, 5];

function makeId(): string {
  return `q-${Date.now().toString(36)}-${randomUUID().slice(0, 6)}`;
}

export class AgentQueue {
  private queues = new Map<string, QueueTask[]>();
  private allTasks = new Map<string, QueueTask>();
  private listeners = new Map<string, Set<QueueCallback>>();

  on(event: QueueEventType, callback: QueueCallback): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(callback);
    return () => { this.listeners.get(event)?.delete(callback); };
  }

  private emit(type: QueueEventType, task: QueueTask): void {
    const event: QueueEvent = { type, task, timestamp: new Date().toISOString() };
    this.listeners.get(type)?.forEach(cb => {
      try { cb(event); } catch { /* swallow listener errors */ }
    });
  }

  enqueue(agentId: string, task: string, priority: TaskPriority = 3, metadata?: Record<string, unknown>): QueueTask {
    const id = makeId();
    const record: QueueTask = {
      id, agentId, task, priority, metadata,
      status: 'queued',
      enqueuedAt: new Date().toISOString(),
    };
    this.allTasks.set(id, record);
    if (!this.queues.has(agentId)) {
      this.queues.set(agentId, []);
    }
    this.queues.get(agentId)!.push(record);
    this.emit('enqueued', record);
    return record;
  }

  dequeue(agentId: string): QueueTask | undefined {
    const queue = this.queues.get(agentId);
    if (!queue || queue.length === 0) return undefined;

    const idx = this.findHighestPriorityIndex(queue);
    if (idx === -1) return undefined;

    const task = queue.splice(idx, 1)[0];
    if (queue.length === 0) {
      this.queues.delete(agentId);
    }
    task.status = 'running';
    task.startedAt = new Date().toISOString();
    this.allTasks.set(task.id, task);
    this.emit('started', task);
    return task;
  }

  peek(agentId: string): QueueTask | undefined {
    const queue = this.queues.get(agentId);
    if (!queue || queue.length === 0) return undefined;
    const idx = this.findHighestPriorityIndex(queue);
    return idx === -1 ? undefined : queue[idx];
  }

  private findHighestPriorityIndex(queue: QueueTask[]): number {
    let bestIdx = -1;
    let bestPriority: TaskPriority = 5;
    for (let i = 0; i < queue.length; i++) {
      if (queue[i].status !== 'queued') continue;
      if (queue[i].priority < bestPriority) {
        bestPriority = queue[i].priority;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  complete(id: string, result: string): QueueTask | undefined {
    const task = this.allTasks.get(id);
    if (!task || task.status !== 'running') return undefined;
    task.status = 'completed';
    task.result = result;
    task.completedAt = new Date().toISOString();
    this.allTasks.set(id, task);
    this.emit('completed', task);
    return task;
  }

  fail(id: string, error: string): QueueTask | undefined {
    const task = this.allTasks.get(id);
    if (!task || (task.status !== 'running' && task.status !== 'queued')) return undefined;
    const wasQueued = task.status === 'queued';
    task.status = 'failed';
    task.error = error;
    task.completedAt = new Date().toISOString();
    this.allTasks.set(id, task);
    if (wasQueued) {
      this.removeFromQueue(task);
    }
    this.emit('failed', task);
    return task;
  }

  cancel(id: string): boolean {
    const task = this.allTasks.get(id);
    if (!task || task.status === 'completed' || task.status === 'cancelled') return false;
    const prevStatus = task.status;
    task.status = 'cancelled';
    task.completedAt = new Date().toISOString();
    this.allTasks.set(id, task);
    if (prevStatus === 'queued') {
      this.removeFromQueue(task);
    }
    this.emit('cancelled', task);
    return true;
  }

  private removeFromQueue(task: QueueTask): void {
    const queue = this.queues.get(task.agentId);
    if (!queue) return;
    const idx = queue.findIndex(t => t.id === task.id);
    if (idx !== -1) {
      queue.splice(idx, 1);
      if (queue.length === 0) {
        this.queues.delete(task.agentId);
      }
    }
  }

  promote(id: string): boolean {
    const task = this.allTasks.get(id);
    if (!task || task.status !== 'queued' || task.priority === 1) return false;
    task.priority = (task.priority - 1) as TaskPriority;
    this.allTasks.set(id, task);
    this.emit('promoted', task);
    return true;
  }

  get(id: string): QueueTask | undefined {
    return this.allTasks.get(id);
  }

  getAll(agentId?: string): QueueTask[] {
    if (agentId) {
      return Array.from(this.allTasks.values()).filter(t => t.agentId === agentId);
    }
    return Array.from(this.allTasks.values());
  }

  getQueued(agentId?: string): QueueTask[] {
    return this.getAll(agentId).filter(t => t.status === 'queued');
  }

  getRunning(agentId?: string): QueueTask[] {
    return this.getAll(agentId).filter(t => t.status === 'running');
  }

  size(agentId: string): number {
    return this.queues.get(agentId)?.filter(t => t.status === 'queued').length ?? 0;
  }

  get totalSize(): number {
    let total = 0;
    for (const [, queue] of this.queues) {
      total += queue.filter(t => t.status === 'queued').length;
    }
    return total;
  }

  hasNext(agentId: string): boolean {
    return this.size(agentId) > 0;
  }

  stats(): QueueStats {
    const allTasks = Array.from(this.allTasks.values());
    const perAgent: Record<string, { queued: number; running: number }> = {};

    for (const task of allTasks) {
      if (!perAgent[task.agentId]) {
        perAgent[task.agentId] = { queued: 0, running: 0 };
      }
      if (task.status === 'queued') perAgent[task.agentId].queued++;
      if (task.status === 'running') perAgent[task.agentId].running++;
    }

    return {
      totalTasks: allTasks.length,
      totalQueued: allTasks.filter(t => t.status === 'queued').length,
      totalRunning: allTasks.filter(t => t.status === 'running').length,
      totalCompleted: allTasks.filter(t => t.status === 'completed').length,
      totalFailed: allTasks.filter(t => t.status === 'failed').length,
      totalCancelled: allTasks.filter(t => t.status === 'cancelled').length,
      agents: Object.keys(perAgent).length,
      perAgent,
    };
  }

  clear(agentId?: string): void {
    if (agentId) {
      const queue = this.queues.get(agentId);
      if (queue) {
        for (const task of queue) {
          this.allTasks.delete(task.id);
        }
        this.queues.delete(agentId);
      }
    } else {
      this.queues.clear();
      this.allTasks.clear();
    }
  }

  clearCompleted(agentId?: string): void {
    const tasksToRemove: string[] = [];
    for (const [id, task] of this.allTasks) {
      if (task.status === 'completed' || task.status === 'failed' || task.status === 'cancelled') {
        if (!agentId || task.agentId === agentId) {
          tasksToRemove.push(id);
        }
      }
    }
    for (const id of tasksToRemove) {
      this.allTasks.delete(id);
    }
  }
}

export const agentQueue = new AgentQueue();
