import { z } from 'zod';

// ─── Zod Schemas ──────────────────────────────────────────────────

export const MeshNodeCapabilitySchema = z.enum(['react', 'embeddings', 'tools']);
export type MeshNodeCapability = z.infer<typeof MeshNodeCapabilitySchema>;

export const MeshNodeStatusSchema = z.enum(['online', 'offline', 'busy']);
export type MeshNodeStatus = z.infer<typeof MeshNodeStatusSchema>;

export const MeshNodeSchema = z.object({
  id: z.string().min(1).max(64),
  label: z.string().min(1).max(128),
  capabilities: z.array(MeshNodeCapabilitySchema).min(1),
  status: MeshNodeStatusSchema.default('online'),
  address: z.string().min(1),
  connectedAt: z.string(),
  lastHeartbeat: z.string(),
  version: z.string().default('1.0.0'),
  load: z.number().min(0).max(100).default(0),
  maxConcurrentTasks: z.number().int().positive().default(5),
  activeTaskCount: z.number().int().min(0).default(0),
});
export type MeshNode = z.infer<typeof MeshNodeSchema>;

export const MeshTaskStatusSchema = z.enum(['pending', 'assigned', 'in_progress', 'completed', 'failed']);
export type MeshTaskStatus = z.infer<typeof MeshTaskStatusSchema>;

export const MeshTaskSchema = z.object({
  id: z.string().min(1),
  type: MeshNodeCapabilitySchema,
  payload: z.record(z.string(), z.unknown()).default({}),
  status: MeshTaskStatusSchema.default('pending'),
  assignedTo: z.string().optional(),
  createdAt: z.string(),
  assignedAt: z.string().optional(),
  completedAt: z.string().optional(),
  result: z.unknown().optional(),
  error: z.string().optional(),
  priority: z.number().int().min(1).max(5).default(3),
});
export type MeshTask = z.infer<typeof MeshTaskSchema>;

export const MeshMessageSchema = z.object({
  type: z.enum(['heartbeat', 'task_assignment', 'task_result', 'task_failed', 'node_ready', 'node_leaving']),
  nodeId: z.string(),
  payload: z.record(z.string(), z.unknown()).default({}),
  timestamp: z.string(),
});
export type MeshMessage = z.infer<typeof MeshMessageSchema>;

export const MeshConfigSchema = z.object({
  heartbeatIntervalMs: z.number().int().positive().default(30000),
  heartbeatTimeoutMs: z.number().int().positive().default(90000),
  maxNodes: z.number().int().positive().default(50),
  maxTasksPerNode: z.number().int().positive().default(10),
  taskTimeoutMs: z.number().int().positive().default(300000),
  enableAutoRecovery: z.boolean().default(true),
});
export type MeshConfig = z.infer<typeof MeshConfigSchema>;

export const DelegateTaskInputSchema = z.object({
  type: MeshNodeCapabilitySchema,
  payload: z.record(z.string(), z.unknown()).default({}),
  priority: z.number().int().min(1).max(5).default(3),
  preferredNodeId: z.string().optional(),
});
export type DelegateTaskInput = z.infer<typeof DelegateTaskInputSchema>;

export const RegisterNodeInputSchema = z.object({
  id: z.string().min(1).max(64),
  label: z.string().min(1).max(128),
  capabilities: z.array(MeshNodeCapabilitySchema).min(1),
  address: z.string().min(1),
  version: z.string().optional().default('1.0.0'),
  maxConcurrentTasks: z.number().int().positive().optional().default(5),
});
export type RegisterNodeInput = z.infer<typeof RegisterNodeInputSchema>;

export const MeshHealthSchema = z.object({
  status: z.string(),
  nodeCount: z.number().int().nonnegative(),
  onlineNodes: z.number().int().nonnegative(),
  activeTasks: z.number().int().nonnegative(),
  pendingTasks: z.number().int().nonnegative(),
  uptime: z.number().nonnegative(),
});
export type MeshHealth = z.infer<typeof MeshHealthSchema>;

export const MeshStatsSchema = z.object({
  totalNodes: z.number().int().nonnegative(),
  onlineNodes: z.number().int().nonnegative(),
  totalTasksDelegated: z.number().int().nonnegative(),
  completedTasks: z.number().int().nonnegative(),
  failedTasks: z.number().int().nonnegative(),
  averageCompletionTimeMs: z.number().nonnegative(),
  capabilities: z.record(z.string(), z.number().int().nonnegative()),
});
export type MeshStats = z.infer<typeof MeshStatsSchema>;

// ─── MeshEngine ───────────────────────────────────────────────────

const DEFAULT_CONFIG: MeshConfig = {
  heartbeatIntervalMs: 30000,
  heartbeatTimeoutMs: 90000,
  maxNodes: 50,
  maxTasksPerNode: 10,
  taskTimeoutMs: 300000,
  enableAutoRecovery: true,
};

export class MeshEngine {
  private nodes = new Map<string, MeshNode>();
  private tasks = new Map<string, MeshTask>();
  private config: MeshConfig;
  private startTime = Date.now();
  private nextTaskId = 1;

  constructor(config?: Partial<MeshConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  // ─── Config ───────────────────────────────────────────────────────

  getConfig(): MeshConfig {
    return { ...this.config };
  }

  updateConfig(partial: Partial<MeshConfig>): MeshConfig {
    this.config = { ...this.config, ...partial };
    return this.getConfig();
  }

  // ─── Node Management ───────────────────────────────────────────────

  registerNode(input: RegisterNodeInput): MeshNode {
    const now = new Date().toISOString();
    const existing = this.nodes.get(input.id);
    if (existing) {
      const updated: MeshNode = {
        ...existing,
        label: input.label,
        capabilities: input.capabilities,
        address: input.address,
        version: input.version ?? existing.version,
        maxConcurrentTasks: input.maxConcurrentTasks ?? existing.maxConcurrentTasks,
        status: 'online',
        lastHeartbeat: now,
      };
      this.nodes.set(input.id, updated);
      return updated;
    }
    if (this.nodes.size >= this.config.maxNodes) {
      throw new Error(`Mesh at capacity (max ${this.config.maxNodes} nodes)`);
    }
    const node: MeshNode = {
      id: input.id,
      label: input.label,
      capabilities: [...input.capabilities],
      status: 'online',
      address: input.address,
      connectedAt: now,
      lastHeartbeat: now,
      version: input.version ?? '1.0.0',
      load: 0,
      maxConcurrentTasks: input.maxConcurrentTasks ?? 5,
      activeTaskCount: 0,
    };
    this.nodes.set(input.id, node);
    return node;
  }

  unregisterNode(nodeId: string): boolean {
    return this.nodes.delete(nodeId);
  }

  getNode(nodeId: string): MeshNode | undefined {
    return this.nodes.get(nodeId);
  }

  listNodes(status?: MeshNodeStatus): MeshNode[] {
    const all = Array.from(this.nodes.values());
    if (status) return all.filter((n) => n.status === status);
    return all;
  }

  updateHeartbeat(nodeId: string): boolean {
    const node = this.nodes.get(nodeId);
    if (!node) return false;
    node.lastHeartbeat = new Date().toISOString();
    node.status = 'online';
    return true;
  }

  markNodeOffline(nodeId: string): boolean {
    const node = this.nodes.get(nodeId);
    if (!node) return false;
    node.status = 'offline';
    return true;
  }

  getStaleNodes(timeoutMs?: number): MeshNode[] {
    const timeout = timeoutMs ?? this.config.heartbeatTimeoutMs;
    const cutoff = Date.now() - timeout;
    return Array.from(this.nodes.values()).filter(
      (n) => n.status === 'online' && new Date(n.lastHeartbeat).getTime() < cutoff,
    );
  }

  pruneStaleNodes(): number {
    const stale = this.getStaleNodes();
    for (const node of stale) {
      this.markNodeOffline(node.id);
    }
    return stale.length;
  }

  // ─── Capability Matching ───────────────────────────────────────────

  findNodeForCapability(capability: MeshNodeCapability, excludeNodeIds?: Set<string>): MeshNode | undefined {
    return Array.from(this.nodes.values()).find(
      (n) =>
        n.status === 'online' &&
        n.capabilities.includes(capability) &&
        n.activeTaskCount < n.maxConcurrentTasks &&
        !excludeNodeIds?.has(n.id),
    );
  }

  countByCapability(): Record<string, number> {
    const counts: Record<string, number> = { react: 0, embeddings: 0, tools: 0 };
    for (const node of this.nodes.values()) {
      for (const cap of node.capabilities) {
        counts[cap] = (counts[cap] ?? 0) + 1;
      }
    }
    return counts;
  }

  // ─── Task Delegation ──────────────────────────────────────────────

  delegateTask(input: DelegateTaskInput): MeshTask {
    const id = `mesh-task-${this.nextTaskId++}`;
    const now = new Date().toISOString();

    let targetNode: MeshNode | undefined;
    if (input.preferredNodeId) {
      targetNode = this.nodes.get(input.preferredNodeId);
      if (!targetNode || targetNode.status !== 'online') {
        throw new Error(`Preferred node ${input.preferredNodeId} is not available`);
      }
      if (!targetNode.capabilities.includes(input.type)) {
        throw new Error(`Preferred node ${input.preferredNodeId} does not support capability ${input.type}`);
      }
      if (targetNode.activeTaskCount >= targetNode.maxConcurrentTasks) {
        throw new Error(`Preferred node ${input.preferredNodeId} is at capacity`);
      }
    } else {
      targetNode = this.findNodeForCapability(input.type);
      if (!targetNode) {
        throw new Error(`No available node found for capability ${input.type}`);
      }
    }

    const task: MeshTask = {
      id,
      type: input.type,
      payload: input.payload,
      status: 'assigned',
      assignedTo: targetNode.id,
      createdAt: now,
      assignedAt: now,
      priority: input.priority ?? 3,
    };

    targetNode.activeTaskCount++;
    this.tasks.set(id, task);
    return task;
  }

  completeTask(taskId: string, result: unknown): MeshTask | undefined {
    const task = this.tasks.get(taskId);
    if (!task) return undefined;
    if (task.status === 'completed' || task.status === 'failed') return task;

    task.status = 'completed';
    task.completedAt = new Date().toISOString();
    task.result = result;

    if (task.assignedTo) {
      const node = this.nodes.get(task.assignedTo);
      if (node) node.activeTaskCount = Math.max(0, node.activeTaskCount - 1);
    }
    return task;
  }

  failTask(taskId: string, error: string): MeshTask | undefined {
    const task = this.tasks.get(taskId);
    if (!task) return undefined;
    if (task.status === 'completed' || task.status === 'failed') return task;

    task.status = 'failed';
    task.completedAt = new Date().toISOString();
    task.error = error;

    if (task.assignedTo) {
      const node = this.nodes.get(task.assignedTo);
      if (node) node.activeTaskCount = Math.max(0, node.activeTaskCount - 1);
    }
    return task;
  }

  getTask(taskId: string): MeshTask | undefined {
    return this.tasks.get(taskId);
  }

  listTasks(status?: MeshTaskStatus): MeshTask[] {
    const all = Array.from(this.tasks.values());
    if (status) return all.filter((t) => t.status === status);
    return all;
  }

  // ─── Health & Stats ──────────────────────────────────────────────

  getHealth(): MeshHealth {
    const allNodes = this.nodes.size;
    const online = this.listNodes('online').length;
    const active = this.listTasks('assigned').length + this.listTasks('in_progress').length;
    const pending = this.listTasks('pending').length;
    return {
      status: online > 0 ? 'healthy' : 'degraded',
      nodeCount: allNodes,
      onlineNodes: online,
      activeTasks: active,
      pendingTasks: pending,
      uptime: Date.now() - this.startTime,
    };
  }

  getStats(): MeshStats {
    const all = Array.from(this.tasks.values());
    const completed = all.filter((t) => t.status === 'completed');
    const failed = all.filter((t) => t.status === 'failed');

    let avgTime = 0;
    if (completed.length > 0) {
      const total = completed.reduce((sum, t) => {
        const start = new Date(t.assignedAt ?? t.createdAt).getTime();
        const end = new Date(t.completedAt ?? start).getTime();
        return sum + (end - start);
      }, 0);
      avgTime = Math.round(total / completed.length);
    }

    return {
      totalNodes: this.nodes.size,
      onlineNodes: this.listNodes('online').length,
      totalTasksDelegated: all.length,
      completedTasks: completed.length,
      failedTasks: failed.length,
      averageCompletionTimeMs: avgTime,
      capabilities: this.countByCapability(),
    };
  }

  // ─── Export / Import / Clear ─────────────────────────────────────

  exportData(): { nodes: [string, MeshNode][]; tasks: [string, MeshTask][]; config: MeshConfig } {
    return {
      nodes: Array.from(this.nodes.entries()),
      tasks: Array.from(this.tasks.entries()),
      config: this.getConfig(),
    };
  }

  importData(data: { nodes?: [string, MeshNode][]; tasks?: [string, MeshTask][]; config?: Partial<MeshConfig> }): {
    nodesImported: number;
    tasksImported: number;
  } {
    let nodeCount = 0;
    if (data.nodes) {
      for (const [k, v] of data.nodes) {
        const parsed = MeshNodeSchema.safeParse(v);
        if (parsed.success) { this.nodes.set(k, parsed.data); nodeCount++; }
      }
    }
    let taskCount = 0;
    if (data.tasks) {
      for (const [k, v] of data.tasks) {
        const parsed = MeshTaskSchema.safeParse(v);
        if (parsed.success) { this.tasks.set(k, parsed.data); taskCount++; }
      }
    }
    if (data.config) this.updateConfig(data.config);
    return { nodesImported: nodeCount, tasksImported: taskCount };
  }

  clear(): void {
    this.nodes.clear();
    this.tasks.clear();
  }
}

export const agentMesh = new MeshEngine();
