import { generate, generateStream } from '../../ai/router';
import type { AIResponse } from '../../ai/provider';

interface FailoverTarget {
  provider: string;
  model: string;
  label?: string;
}

interface FailoverAttempt {
  target: FailoverTarget;
  index: number;
  succeeded: boolean;
  durationMs: number;
  error?: string;
}

interface FailoverResult {
  succeeded: boolean;
  response?: AIResponse;
  attempts: FailoverAttempt[];
  finalTarget: FailoverTarget | null;
  totalDurationMs: number;
}

interface FailoverOptions {
  maxRetriesPerTarget?: number;
  baseDelayMs?: number;
  retryableErrors?: string[];
}

const DEFAULT_RETRYABLE = [
  'timeout', 'rate_limit', 'service_unavailable',
  'internal_server_error', 'bad_gateway', 'network_error',
  'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT',
];

const DEFAULT_OPTIONS: Required<FailoverOptions> = {
  maxRetriesPerTarget: 2,
  baseDelayMs: 1000,
  retryableErrors: DEFAULT_RETRYABLE,
};

function classifyError(err: unknown): { type: string; message: string } {
  const msg = String(err instanceof Error ? err.message : err);
  const lower = msg.toLowerCase();
  if (lower.includes('timeout') || lower.includes('timed out')) return { type: 'timeout', message: msg };
  if (lower.includes('rate limit') || lower.includes('429')) return { type: 'rate_limit', message: msg };
  if (lower.includes('unavailable') || lower.includes('503')) return { type: 'service_unavailable', message: msg };
  if (lower.includes('internal server') || lower.includes('500')) return { type: 'internal_server_error', message: msg };
  if (lower.includes('bad gateway') || lower.includes('502')) return { type: 'bad_gateway', message: msg };
  if (lower.includes('econnrefused')) return { type: 'ECONNREFUSED', message: msg };
  if (lower.includes('econnreset')) return { type: 'ECONNRESET', message: msg };
  if (lower.includes('etimedout')) return { type: 'ETIMEDOUT', message: msg };
  if (lower.includes('auth') || lower.includes('api key') || lower.includes('401') || lower.includes('403')) {
    return { type: 'auth', message: msg };
  }
  return { type: 'unknown', message: msg };
}

function isRetryable(errorType: string, retryable: string[]): boolean {
  return retryable.some((r) => errorType.includes(r));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class ProviderFailover {
  readonly targets: FailoverTarget[];
  private options: Required<FailoverOptions>;
  private failoverLog: FailoverAttempt[] = [];

  constructor(primary: FailoverTarget, fallbacks: FailoverTarget[], options?: FailoverOptions) {
    this.targets = [primary, ...fallbacks];
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  get log(): readonly FailoverAttempt[] {
    return [...this.failoverLog];
  }

  clearLog(): void {
    this.failoverLog = [];
  }

  async generate(
    prompt: string,
    system?: string,
    taskType?: string,
  ): Promise<FailoverResult> {
    const start = Date.now();
    const attempts: FailoverAttempt[] = [];

    for (let i = 0; i < this.targets.length; i++) {
      const target = this.targets[i];
      const maxRetries = this.options.maxRetriesPerTarget;

      for (let retry = 0; retry <= maxRetries; retry++) {
        const attemptStart = Date.now();
        try {
          const response = await generate(prompt, system, target.model, target.provider, {
            taskType: taskType as never,
            agentId: `failover-${target.provider}`,
          });

          const attempt: FailoverAttempt = {
            target,
            index: i,
            succeeded: true,
            durationMs: Date.now() - attemptStart,
          };
          attempts.push(attempt);
          this.failoverLog.push(attempt);

          return {
            succeeded: true,
            response,
            attempts,
            finalTarget: target,
            totalDurationMs: Date.now() - start,
          };
        } catch (err) {
          const classified = classifyError(err);
          const attempt: FailoverAttempt = {
            target,
            index: i,
            succeeded: false,
            durationMs: Date.now() - attemptStart,
            error: classified.message,
          };
          attempts.push(attempt);
          this.failoverLog.push(attempt);

          if (classified.type === 'auth') {
            break;
          }

          if (retry < maxRetries && isRetryable(classified.type, this.options.retryableErrors)) {
            const delay = this.options.baseDelayMs * Math.pow(2, retry);
            await sleep(delay);
          }
        }
      }
    }

    return {
      succeeded: false,
      attempts,
      finalTarget: null,
      totalDurationMs: Date.now() - start,
    };
  }

  async *generateStream(
    prompt: string,
    system?: string,
    taskType?: string,
  ): AsyncIterable<unknown> {
    for (const target of this.targets) {
      try {
        yield { type: 'failover_attempt', provider: target.provider, model: target.model };
        yield* generateStream(prompt, system, target.model, target.provider, {
          taskType: taskType as never,
          agentId: `failover-${target.provider}`,
        });
        return;
      } catch (err) {
        yield { type: 'failover_error', provider: target.provider, model: target.model, error: String(err) };
      }
    }
    yield { type: 'failover_exhausted', message: 'All providers failed' };
  }
}

export { ProviderFailover, classifyError, isRetryable, DEFAULT_RETRYABLE };
export type { FailoverTarget, FailoverAttempt, FailoverResult, FailoverOptions };
