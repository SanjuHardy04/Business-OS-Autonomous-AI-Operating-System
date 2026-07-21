import { randomUUID } from 'crypto';
import { z } from 'zod';

export type FrameworkType = 'agno' | 'crewai' | 'autogen' | 'langchain';

export const FrameworkTypeSchema = z.enum(['agno', 'crewai', 'autogen', 'langchain']);

export const DelegateTaskSchema = z.object({
  id: z.string().min(1),
  input: z.string().min(1),
  config: z.record(z.string(), z.unknown()).optional(),
});
export type DelegateTask = z.infer<typeof DelegateTaskSchema>;

export type DelegateStatus = 'idle' | 'running' | 'completed' | 'failed';
export type DelegateEventType = 'started' | 'completed' | 'failed';

export interface DelegateEvent {
  type: DelegateEventType;
  taskId: string;
  framework: FrameworkType;
  timestamp: string;
  data?: unknown;
}

export type DelegateCallback = (event: DelegateEvent) => void;

export interface DelegateInfo {
  framework: FrameworkType;
  description: string;
  capabilities: string[];
  isAvailable: boolean;
}

export interface FrameworkDelegate {
  readonly framework: FrameworkType;
  run(task: DelegateTask, signal?: AbortSignal): Promise<DelegateResult>;
  getInfo(): DelegateInfo;
}

export const DelegateResultSchema = z.object({
  taskId: z.string().min(1),
  framework: FrameworkTypeSchema,
  output: z.string(),
  status: z.enum(['completed', 'failed']),
  durationMs: z.number().int().nonnegative(),
  error: z.string().optional(),
  startedAt: z.string(),
  completedAt: z.string(),
});
export type DelegateResult = z.infer<typeof DelegateResultSchema>;

export const PipelineStepSchema = z.object({
  framework: FrameworkTypeSchema,
  description: z.string().optional(),
  timeoutMs: z.number().int().positive().optional(),
});
export type PipelineStep = z.infer<typeof PipelineStepSchema>;

export const CrossFrameworkConfigSchema = z.object({
  maxConcurrentTasks: z.number().int().positive().default(10),
  defaultTimeoutMs: z.number().int().positive().default(30000),
  maxResultsPerFramework: z.number().int().positive().default(500),
});
export type CrossFrameworkConfig = z.infer<typeof CrossFrameworkConfigSchema>;

export const BridgeStatsSchema = z.object({
  totalTasks: z.number().int().nonnegative(),
  completedTasks: z.number().int().nonnegative(),
  failedTasks: z.number().int().nonnegative(),
  runningTasks: z.number().int().nonnegative(),
  registeredFrameworks: z.number().int().nonnegative(),
  frameworks: z.array(z.string()),
  resultsByFramework: z.record(z.string(), z.number().int().nonnegative()),
  avgDurationMs: z.number().nonnegative(),
});
export type BridgeStats = z.infer<typeof BridgeStatsSchema>;

export const BridgeHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'critical']),
  registeredFrameworks: z.number().int().nonnegative(),
  availableFrameworks: z.number().int().nonnegative(),
  totalTasks: z.number().int().nonnegative(),
  successRate: z.number().min(0).max(1),
  runningTasks: z.number().int().nonnegative(),
});
export type BridgeHealth = z.infer<typeof BridgeHealthSchema>;

export const DEFAULT_CROSS_FRAMEWORK_CONFIG: CrossFrameworkConfig = {
  maxConcurrentTasks: 10,
  defaultTimeoutMs: 30000,
  maxResultsPerFramework: 500,
};

export class AgnoDelegate implements FrameworkDelegate {
  readonly framework: FrameworkType = 'agno';

  async run(task: DelegateTask, signal?: AbortSignal): Promise<DelegateResult> {
    const startedAt = new Date().toISOString();
    const startMs = Date.now();

    await this.simulateWork(task, signal);

    const durationMs = Date.now() - startMs;
    return {
      taskId: task.id,
      framework: 'agno',
      output: `[Agno] Processed task "${task.input}": analysis complete with 3 sub-agent passes`,
      status: 'completed',
      durationMs,
      startedAt,
      completedAt: new Date().toISOString(),
    };
  }

  private async simulateWork(task: DelegateTask, signal?: AbortSignal): Promise<void> {
    const delay = Math.min(50 + Math.floor(Math.random() * 80), 200);
    for (let i = 0; i < 3; i++) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      await new Promise<void>(r => setTimeout(r, Math.floor(delay / 3)));
    }
  }

  getInfo(): DelegateInfo {
    return {
      framework: 'agno',
      description: 'Agno framework agent — lightweight task-focused execution with sub-agent delegation',
      capabilities: ['task-execution', 'sub-agent-delegation', 'parallel-processing'],
      isAvailable: true,
    };
  }
}

export class CrewAiDelegate implements FrameworkDelegate {
  readonly framework: FrameworkType = 'crewai';

  async run(task: DelegateTask, signal?: AbortSignal): Promise<DelegateResult> {
    const startedAt = new Date().toISOString();
    const startMs = Date.now();

    await this.simulateWork(task, signal);

    const durationMs = Date.now() - startMs;
    return {
      taskId: task.id,
      framework: 'crewai',
      output: `[CrewAI] Task "${task.input}" completed: 2 agents collaborated with manager oversight`,
      status: 'completed',
      durationMs,
      startedAt,
      completedAt: new Date().toISOString(),
    };
  }

  private async simulateWork(task: DelegateTask, signal?: AbortSignal): Promise<void> {
    const delay = Math.min(60 + Math.floor(Math.random() * 100), 250);
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    await new Promise<void>(r => setTimeout(r, delay));
  }

  getInfo(): DelegateInfo {
    return {
      framework: 'crewai',
      description: 'CrewAI framework agent — role-based multi-agent crew with collaborative execution',
      capabilities: ['role-based-crew', 'collaborative-execution', 'task-delegation'],
      isAvailable: true,
    };
  }
}

export class AutoGenDelegate implements FrameworkDelegate {
  readonly framework: FrameworkType = 'autogen';

  async run(task: DelegateTask, signal?: AbortSignal): Promise<DelegateResult> {
    const startedAt = new Date().toISOString();
    const startMs = Date.now();

    await this.simulateWork(task, signal);

    const durationMs = Date.now() - startMs;
    return {
      taskId: task.id,
      framework: 'autogen',
      output: `[AutoGen] Agent "${task.input}" finished: multi-turn conversation between 2 agents with code execution`,
      status: 'completed',
      durationMs,
      startedAt,
      completedAt: new Date().toISOString(),
    };
  }

  private async simulateWork(task: DelegateTask, signal?: AbortSignal): Promise<void> {
    const delay = Math.min(70 + Math.floor(Math.random() * 120), 300);
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    await new Promise<void>(r => setTimeout(r, delay));
  }

  getInfo(): DelegateInfo {
    return {
      framework: 'autogen',
      description: 'AutoGen framework agent — conversational multi-agent with code execution and tool use',
      capabilities: ['conversational-agents', 'code-execution', 'tool-use', 'multi-turn-dialogue'],
      isAvailable: true,
    };
  }
}

export interface PipelineResult {
  taskId: string;
  steps: {
    framework: FrameworkType;
    description?: string;
    result: DelegateResult;
  }[];
  overallStatus: 'completed' | 'failed';
  totalDurationMs: number;
}

export class CrossFrameworkBridge {
  private delegates = new Map<FrameworkType, FrameworkDelegate>();
  private results = new Map<string, DelegateResult>();
  private runningTasks = new Map<string, AbortController>();
  private config: CrossFrameworkConfig;
  private listeners = new Set<DelegateCallback>();

  constructor(config?: Partial<CrossFrameworkConfig>) {
    this.config = CrossFrameworkConfigSchema.parse(config ?? {});
  }

  getConfig(): CrossFrameworkConfig {
    return { ...this.config };
  }

  updateConfig(partial: Partial<CrossFrameworkConfig>): CrossFrameworkConfig {
    this.config = CrossFrameworkConfigSchema.parse({ ...this.config, ...partial });
    return this.getConfig();
  }

  on(callback: DelegateCallback): () => void {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  private emit(event: DelegateEvent): void {
    for (const cb of this.listeners) {
      try { cb(event); } catch { /* ignore listener errors */ }
    }
  }

  registerDelegate(delegate: FrameworkDelegate): void {
    this.delegates.set(delegate.framework, delegate);
  }

  unregisterDelegate(framework: FrameworkType): boolean {
    return this.delegates.delete(framework);
  }

  hasDelegate(framework: FrameworkType): boolean {
    return this.delegates.has(framework);
  }

  getDelegate(framework: FrameworkType): FrameworkDelegate | undefined {
    return this.delegates.get(framework);
  }

  getRegisteredFrameworks(): FrameworkType[] {
    return Array.from(this.delegates.keys());
  }

  getDelegateInfo(framework: FrameworkType): DelegateInfo | null {
    return this.delegates.get(framework)?.getInfo() ?? null;
  }

  getAllDelegateInfo(): DelegateInfo[] {
    return Array.from(this.delegates.values()).map(d => d.getInfo());
  }

  async runTask(framework: FrameworkType, input: string, config?: Record<string, unknown>): Promise<DelegateResult> {
    const delegate = this.delegates.get(framework);
    if (!delegate) throw new Error(`No delegate registered for framework "${framework}"`);

    if (this.runningTasks.size >= this.config.maxConcurrentTasks) {
      throw new Error(`Max concurrent tasks reached (${this.config.maxConcurrentTasks})`);
    }

    const taskId = randomUUID();
    const task: DelegateTask = { id: taskId, input, config };
    const controller = new AbortController();
    this.runningTasks.set(taskId, controller);

    const timeout = setTimeout(() => controller.abort(), this.config.defaultTimeoutMs);

    this.emit({ type: 'started', taskId, framework, timestamp: new Date().toISOString(), data: { input } });

    try {
      const result = await delegate.run(task, controller.signal);
      this.results.set(taskId, result);
      this.emit({ type: 'completed', taskId, framework, timestamp: result.completedAt, data: result });
      return result;
    } catch (e: any) {
      const failedResult: DelegateResult = {
        taskId,
        framework,
        output: '',
        status: 'failed',
        durationMs: 0,
        error: e.name === 'AbortError' ? 'Task timed out' : e.message ?? String(e),
        startedAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
      };
      this.results.set(taskId, failedResult);
      this.emit({ type: 'failed', taskId, framework, timestamp: failedResult.completedAt, data: failedResult });
      return failedResult;
    } finally {
      clearTimeout(timeout);
      this.runningTasks.delete(taskId);
      this.pruneResults();
    }
  }

  async runAll(input: string, config?: Record<string, unknown>): Promise<DelegateResult[]> {
    const frameworks = this.getRegisteredFrameworks();
    const tasks = frameworks.map(fw => this.runTask(fw, input, config));
    return Promise.all(tasks);
  }

  async runPipeline(input: string, steps: PipelineStep[]): Promise<PipelineResult> {
    const taskId = randomUUID();
    const stepResults: PipelineResult['steps'] = [];
    let currentInput = input;
    const overallStart = Date.now();

    for (const step of steps) {
      const delegate = this.delegates.get(step.framework);
      if (!delegate) {
        stepResults.push({
          framework: step.framework,
          description: step.description,
          result: {
            taskId: `${taskId}-${step.framework}`,
            framework: step.framework,
            output: '',
            status: 'failed',
            durationMs: 0,
            error: `No delegate registered for framework "${step.framework}"`,
            startedAt: new Date().toISOString(),
            completedAt: new Date().toISOString(),
          },
        });
        return { taskId, steps: stepResults, overallStatus: 'failed', totalDurationMs: Date.now() - overallStart };
      }

      const stepTaskId = `${taskId}-${step.framework}`;
      const stepTask: DelegateTask = { id: stepTaskId, input: currentInput, config: {} };
      const controller = new AbortController();
      this.runningTasks.set(stepTaskId, controller);
      const timeout = setTimeout(() => controller.abort(), step.timeoutMs ?? this.config.defaultTimeoutMs);

      this.emit({ type: 'started', taskId: stepTaskId, framework: step.framework, timestamp: new Date().toISOString(), data: { input: currentInput } });

      try {
        const result = await delegate.run(stepTask, controller.signal);
        this.results.set(stepTaskId, result);
        stepResults.push({ framework: step.framework, description: step.description, result });
        this.emit({ type: 'completed', taskId: stepTaskId, framework: step.framework, timestamp: result.completedAt, data: result });

        if (result.status === 'failed') {
          return { taskId, steps: stepResults, overallStatus: 'failed', totalDurationMs: Date.now() - overallStart };
        }

        currentInput = result.output;
      } catch (e: any) {
        const failedResult: DelegateResult = {
          taskId: stepTaskId,
          framework: step.framework,
          output: '',
          status: 'failed',
          durationMs: 0,
          error: e.message ?? String(e),
          startedAt: new Date().toISOString(),
          completedAt: new Date().toISOString(),
        };
        this.results.set(stepTaskId, failedResult);
        stepResults.push({ framework: step.framework, description: step.description, result: failedResult });
        this.emit({ type: 'failed', taskId: stepTaskId, framework: step.framework, timestamp: failedResult.completedAt, data: failedResult });
        return { taskId, steps: stepResults, overallStatus: 'failed', totalDurationMs: Date.now() - overallStart };
      } finally {
        clearTimeout(timeout);
        this.runningTasks.delete(stepTaskId);
        this.pruneResults();
      }
    }

    return { taskId, steps: stepResults, overallStatus: 'completed', totalDurationMs: Date.now() - overallStart };
  }

  getResult(taskId: string): DelegateResult | undefined {
    return this.results.get(taskId);
  }

  getAllResults(): DelegateResult[] {
    return Array.from(this.results.values());
  }

  getResultsByFramework(framework: FrameworkType): DelegateResult[] {
    return Array.from(this.results.values()).filter(r => r.framework === framework);
  }

  getRunningTasks(): string[] {
    return Array.from(this.runningTasks.keys());
  }

  cancelTask(taskId: string): boolean {
    const controller = this.runningTasks.get(taskId);
    if (!controller) return false;
    controller.abort();
    return true;
  }

  cancelAll(): number {
    let count = 0;
    for (const controller of this.runningTasks.values()) {
      controller.abort();
      count++;
    }
    this.runningTasks.clear();
    return count;
  }

  clearResults(): void {
    this.results.clear();
  }

  getStats(): BridgeStats {
    const allResults = Array.from(this.results.values());
    const frameworks = Array.from(this.delegates.keys());
    const resultsByFramework: Record<string, number> = {};

    for (const fw of frameworks) {
      resultsByFramework[fw] = allResults.filter(r => r.framework === fw).length;
    }

    const completedTasks = allResults.filter(r => r.status === 'completed').length;
    const failedTasks = allResults.filter(r => r.status === 'failed').length;
    const totalDuration = allResults.reduce((sum, r) => sum + r.durationMs, 0);
    const avgDurationMs = allResults.length > 0 ? totalDuration / allResults.length : 0;

    return {
      totalTasks: allResults.length,
      completedTasks,
      failedTasks,
      runningTasks: this.runningTasks.size,
      registeredFrameworks: frameworks.length,
      frameworks: frameworks.map(String),
      resultsByFramework,
      avgDurationMs,
    };
  }

  getHealth(): BridgeHealth {
    const stats = this.getStats();
    const totalFinished = stats.completedTasks + stats.failedTasks;
    const successRate = totalFinished > 0 ? stats.completedTasks / totalFinished : 1;
    const availableFrameworks = Array.from(this.delegates.values()).filter(d => d.getInfo().isAvailable).length;

    const status: BridgeHealth['status'] =
      stats.registeredFrameworks === 0 ? 'critical' :
      availableFrameworks === 0 ? 'critical' :
      successRate < 0.5 ? 'critical' :
      successRate < 0.8 ? 'degraded' : 'healthy';

    return {
      status,
      registeredFrameworks: stats.registeredFrameworks,
      availableFrameworks,
      totalTasks: stats.totalTasks,
      successRate,
      runningTasks: stats.runningTasks,
    };
  }

  private pruneResults(): void {
    for (const fw of this.delegates.keys()) {
      const fwResults = this.getResultsByFramework(fw);
      if (fwResults.length > this.config.maxResultsPerFramework) {
        fwResults.slice(0, fwResults.length - this.config.maxResultsPerFramework).forEach(r => this.results.delete(r.taskId));
      }
    }
  }

  exportData(): {
    results: DelegateResult[];
    config: CrossFrameworkConfig;
  } {
    return {
      results: Array.from(this.results.values()).map(r => ({ ...r })),
      config: { ...this.config },
    };
  }

  importData(data: ReturnType<typeof this.exportData>): number {
    let count = 0;
    for (const result of data.results) {
      if (this.results.has(result.taskId)) continue;
      const parsed = DelegateResultSchema.parse(result);
      this.results.set(result.taskId, parsed);
      count++;
    }
    return count;
  }
}

export const crossFrameworkBridge = new CrossFrameworkBridge();
crossFrameworkBridge.registerDelegate(new AgnoDelegate());
crossFrameworkBridge.registerDelegate(new CrewAiDelegate());
crossFrameworkBridge.registerDelegate(new AutoGenDelegate());
