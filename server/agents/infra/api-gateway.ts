import { agentRuntime } from '../agent-runtime';
import { steeringController } from '../steering';
import type { RunResult } from '../types';
import type { StreamEvent } from '../stream-types';

export type TaskStatus = 'running' | 'completed' | 'failed' | 'cancelled';

export interface TaskRecord {
  runId: string;
  agentId: string;
  task: string;
  status: TaskStatus;
  startedAt: string;
  completedAt?: string;
  durationMs?: number;
  error?: string;
}

export interface RunInput {
  agentId: string;
  task: string;
  model?: string;
  maxIterations?: number;
  systemPrompt?: string;
}

export interface RunHandle {
  runId: string;
  promise: Promise<RunResult>;
  abort: () => void;
}

export class GatewayEngine {
  private tasks = new Map<string, TaskRecord>();

  runAgentStream(input: RunInput, onEvent: (event: StreamEvent) => void, abortSignal?: AbortSignal): RunHandle {
    const runId = `run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const record: TaskRecord = { runId, agentId: input.agentId, task: input.task, status: 'running', startedAt: new Date().toISOString() };
    this.tasks.set(runId, record);
    const startTime = Date.now();

    const abort = () => {
      const r = this.tasks.get(runId);
      if (!r || r.status !== 'running') return;
      steeringController.setSignal(input.agentId, 'STOP', 'Gateway cancel');
      r.status = 'cancelled';
      r.completedAt = new Date().toISOString();
    };

    if (abortSignal) {
      abortSignal.addEventListener('abort', abort, { once: true });
    }

    const promise = agentRuntime.run({
      agentId: input.agentId,
      task: input.task,
      model: input.model,
      maxIterations: input.maxIterations,
      systemPrompt: input.systemPrompt,
      onEvent,
    }).then((result) => {
      const r = this.tasks.get(runId);
      if (r && r.status === 'cancelled') return result;
      if (r) {
        r.status = result.stoppedReason === 'steering_stop' ? 'cancelled' : 'completed';
        r.completedAt = new Date().toISOString();
        r.durationMs = Date.now() - startTime;
      }
      return result;
    }).catch((err: unknown) => {
      const r = this.tasks.get(runId);
      if (r) {
        r.status = 'failed';
        r.completedAt = new Date().toISOString();
        r.error = (err as Error)?.message || String(err);
      }
      throw err;
    }).finally(() => {
      steeringController.clear(input.agentId);
    });

    return { runId, promise, abort };
  }

  getTask(runId: string): TaskRecord | undefined {
    return this.tasks.get(runId);
  }

  cancelTask(runId: string): boolean {
    const record = this.tasks.get(runId);
    if (!record || record.status !== 'running') return false;
    steeringController.setSignal(record.agentId, 'STOP', 'Gateway cancel');
    record.status = 'cancelled';
    record.completedAt = new Date().toISOString();
    return true;
  }

  getStats() {
    const values = [...this.tasks.values()];
    return {
      totalTasks: values.length,
      activeTasks: values.filter(t => t.status === 'running').length,
      completedTasks: values.filter(t => t.status === 'completed').length,
      failedTasks: values.filter(t => t.status === 'failed').length,
      cancelledTasks: values.filter(t => t.status === 'cancelled').length,
    };
  }
}

export const gatewayEngine = new GatewayEngine();
