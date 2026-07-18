import { BaseFrameworkAdapter } from './adapter';
import type { AdapterTask, AdapterResult, AdapterInfo } from './types';

export class AgnoAdapter extends BaseFrameworkAdapter {
  readonly framework = 'agno' as const;

  getInfo(): AdapterInfo {
    return {
      framework: 'agno',
      displayName: 'Agno',
      description: 'Agno framework agent — lightweight task-focused execution with sub-agent delegation',
      capabilities: ['task-execution', 'sub-agent-delegation', 'parallel-processing'],
      version: '1.0.0',
      isAvailable: true,
    };
  }

  async run(task: AdapterTask, signal?: AbortSignal): Promise<AdapterResult> {
    const startedAt = new Date().toISOString();
    const startMs = Date.now();

    try {
      await this.simulateWork(task, signal, 50, 200, 3);

      const durationMs = Date.now() - startMs;
      const result = this.buildResult(
        task.id,
        `[Agno] Processed task "${task.input}": analysis complete with 3 sub-agent passes`,
        'completed',
        durationMs,
        startedAt,
      );
      this.trackResult(durationMs, true);
      return result;
    } catch (e) {
      return this.handleRunError(e, task.id, startedAt);
    }
  }
}

export const agnoAdapter = new AgnoAdapter();
