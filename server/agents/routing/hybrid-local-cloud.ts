import { generate, generateStream } from '../../ai/router';
import type { AIResponse } from '../../ai/provider';
import type { TaskType } from '../../ai/token-budgets';

interface HybridTarget {
  provider: string;
  model: string;
  label: string;
}

interface HybridConfig {
  local: HybridTarget;
  cloud: HybridTarget;
  maxPromptLength?: number;
  escalationTaskTypes?: TaskType[];
  autoEscalate?: boolean;
}

const ESCALATION_TASK_TYPES: TaskType[] = ['complex', 'long'];

const DEFAULT_CONFIG: Required<Omit<HybridConfig, 'local' | 'cloud'>> = {
  maxPromptLength: 4000,
  escalationTaskTypes: ESCALATION_TASK_TYPES,
  autoEscalate: true,
};

interface EscalationDecision {
  escalated: boolean;
  reason: string;
  targetModel: string;
}

interface HybridResult {
  response: AIResponse;
  usedLocal: boolean;
  usedCloud: boolean;
  escalation?: EscalationDecision;
}

class HybridLocalCloud {
  readonly local: HybridTarget;
  readonly cloud: HybridTarget;
  private config: Required<Omit<HybridConfig, 'local' | 'cloud'>>;

  constructor(config: HybridConfig) {
    this.local = config.local;
    this.cloud = config.cloud;
    this.config = {
      maxPromptLength: config.maxPromptLength ?? DEFAULT_CONFIG.maxPromptLength,
      escalationTaskTypes: config.escalationTaskTypes ?? DEFAULT_CONFIG.escalationTaskTypes,
      autoEscalate: config.autoEscalate ?? DEFAULT_CONFIG.autoEscalate,
    };
  }

  get maxPromptLength(): number {
    return this.config.maxPromptLength;
  }

  set maxPromptLength(n: number) {
    this.config.maxPromptLength = n;
  }

  shouldEscalate(prompt: string, taskType?: TaskType): EscalationDecision {
    if (taskType && this.config.escalationTaskTypes.includes(taskType)) {
      return {
        escalated: true,
        reason: `Task type "${taskType}" requires cloud model`,
        targetModel: this.cloud.model,
      };
    }
    if (prompt.length > this.config.maxPromptLength) {
      return {
        escalated: true,
        reason: `Prompt length ${prompt.length} exceeds threshold ${this.config.maxPromptLength}`,
        targetModel: this.cloud.model,
      };
    }
    return {
      escalated: false,
      reason: 'Local model sufficient',
      targetModel: this.local.model,
    };
  }

  async generate(
    prompt: string,
    system?: string,
    taskType?: TaskType,
  ): Promise<HybridResult> {
    const decision = this.shouldEscalate(prompt, taskType);

    if (this.config.autoEscalate && decision.escalated) {
      const response = await generate(prompt, system, this.cloud.model, this.cloud.provider, {
        taskType: taskType as never,
        agentId: `hybrid-${this.cloud.label}`,
      });
      return { response, usedLocal: false, usedCloud: true, escalation: decision };
    }

    try {
      const response = await generate(prompt, system, this.local.model, this.local.provider, {
        taskType: taskType as never,
        agentId: `hybrid-${this.local.label}`,
      });
      return { response, usedLocal: true, usedCloud: false };
    } catch (localErr) {
      try {
        const response = await generate(prompt, system, this.cloud.model, this.cloud.provider, {
          taskType: taskType as never,
          agentId: `hybrid-${this.cloud.label}`,
        });
        return {
          response,
          usedLocal: true,
          usedCloud: true,
          escalation: {
            escalated: true,
            reason: `Local provider failed: ${localErr instanceof Error ? localErr.message : String(localErr)}`,
            targetModel: this.cloud.model,
          },
        };
      } catch (cloudErr) {
        throw new Error(`All providers failed: local=${localErr instanceof Error ? localErr.message : String(localErr)}, cloud=${cloudErr instanceof Error ? cloudErr.message : String(cloudErr)}`);
      }
    }
  }

  async *generateStream(
    prompt: string,
    system?: string,
    taskType?: TaskType,
  ): AsyncIterable<unknown> {
    const decision = this.shouldEscalate(prompt, taskType);

    if (this.config.autoEscalate && decision.escalated) {
      yield { type: 'hybrid_escalated', reason: decision.reason, target: this.cloud.model };
      yield* generateStream(prompt, system, this.cloud.model, this.cloud.provider, {
        taskType: taskType as never,
        agentId: `hybrid-${this.cloud.label}`,
      });
      return;
    }

    yield { type: 'hybrid_local_start', model: this.local.model };
    let localFailed = false;
    try {
      for await (const event of generateStream(prompt, system, this.local.model, this.local.provider, {
        taskType: taskType as never,
        agentId: `hybrid-${this.local.label}`,
      })) {
        if ((event as any).type === 'error') {
          localFailed = true;
          break;
        }
        yield event;
      }
    } catch (streamErr) {
      localFailed = true;
      yield { type: 'error', message: `Local stream failed: ${streamErr instanceof Error ? streamErr.message : String(streamErr)}`, fatal: true };
    }

    if (localFailed) {
      yield { type: 'hybrid_local_failed', model: this.local.model };
      yield { type: 'hybrid_escalated', reason: 'Local provider failed, escalating to cloud', target: this.cloud.model };
      yield* generateStream(prompt, system, this.cloud.model, this.cloud.provider, {
        taskType: taskType as never,
        agentId: `hybrid-${this.cloud.label}`,
      });
    }
  }
}

export { HybridLocalCloud, ESCALATION_TASK_TYPES, DEFAULT_CONFIG };
export type { HybridConfig, HybridTarget, EscalationDecision, HybridResult };
