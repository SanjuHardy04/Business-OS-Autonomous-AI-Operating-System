import { randomUUID } from 'crypto';
import { BaseFrameworkAdapter } from './adapter';
import type { AdapterTask, AdapterResult, AdapterInfo } from './types';

export class LangChainAdapter extends BaseFrameworkAdapter {
  readonly framework = 'langchain' as const;

  getInfo(): AdapterInfo {
    return {
      framework: 'langchain',
      displayName: 'LangChain',
      description: 'LangChain framework agent — chain-of-thought pipelines with tool integrations, memory, and retrievers',
      capabilities: [
        'chain-execution',
        'tool-integration',
        'conversation-memory',
        'retriever-chain',
        'prompt-templating',
        'output-parsing',
      ],
      version: '0.3.0',
      isAvailable: true,
      configSchema: {
        model: { type: 'string', default: 'gpt-4' },
        temperature: { type: 'number', default: 0.7 },
        maxTokens: { type: 'integer', default: 2048 },
        streaming: { type: 'boolean', default: true },
      },
    };
  }

  async run(task: AdapterTask, signal?: AbortSignal): Promise<AdapterResult> {
    const startedAt = new Date().toISOString();
    const startMs = Date.now();

    try {
      await this.simulateWork(task, signal, 60, 250, 2);

      const durationMs = Date.now() - startMs;
      const result = this.buildResult(
        task.id,
        `[LangChain] Executed chain for "${task.input}": LLM call completed with 2 tool invocations, output parsed successfully`,
        'completed',
        durationMs,
        startedAt,
        undefined,
        { chainSteps: 3, toolsUsed: 2, tokensUsed: 456 },
      );
      this.trackResult(durationMs, true);
      return result;
    } catch (e) {
      return this.handleRunError(e, task.id, startedAt);
    }
  }
}

export const langChainAdapter = new LangChainAdapter();
