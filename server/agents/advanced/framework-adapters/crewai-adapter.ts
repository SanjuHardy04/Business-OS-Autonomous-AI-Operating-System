import { BaseFrameworkAdapter } from './adapter';
import type { AdapterTask, AdapterResult, AdapterInfo } from './types';

export class CrewAiAdapter extends BaseFrameworkAdapter {
  readonly framework = 'crewai' as const;

  getInfo(): AdapterInfo {
    return {
      framework: 'crewai',
      displayName: 'CrewAI',
      description: 'CrewAI framework agent — role-based multi-agent crew with collaborative execution',
      capabilities: ['role-based-crew', 'collaborative-execution', 'task-delegation'],
      version: '0.30.0',
      isAvailable: true,
    };
  }

  async run(task: AdapterTask, signal?: AbortSignal): Promise<AdapterResult> {
    const startedAt = new Date().toISOString();
    const startMs = Date.now();

    try {
      await this.simulateWork(task, signal, 60, 250, 1);

      const durationMs = Date.now() - startMs;
      const result = this.buildResult(
        task.id,
        `[CrewAI] Task "${task.input}" completed: 2 agents collaborated with manager oversight`,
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

export const crewAiAdapter = new CrewAiAdapter();
