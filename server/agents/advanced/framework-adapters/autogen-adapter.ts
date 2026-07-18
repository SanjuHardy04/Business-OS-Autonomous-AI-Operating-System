import { BaseFrameworkAdapter } from './adapter';
import type { AdapterTask, AdapterResult, AdapterInfo } from './types';

export class AutoGenAdapter extends BaseFrameworkAdapter {
  readonly framework = 'autogen' as const;

  getInfo(): AdapterInfo {
    return {
      framework: 'autogen',
      displayName: 'AutoGen',
      description: 'AutoGen framework agent — conversational multi-agent with code execution and tool use',
      capabilities: ['conversational-agents', 'code-execution', 'tool-use', 'multi-turn-dialogue'],
      version: '0.4.0',
      isAvailable: true,
    };
  }

  async run(task: AdapterTask, signal?: AbortSignal): Promise<AdapterResult> {
    const startedAt = new Date().toISOString();
    const startMs = Date.now();

    try {
      await this.simulateWork(task, signal, 70, 300, 1);

      const durationMs = Date.now() - startMs;
      const result = this.buildResult(
        task.id,
        `[AutoGen] Agent "${task.input}" finished: multi-turn conversation between 2 agents with code execution`,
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

export const autogenAdapter = new AutoGenAdapter();
