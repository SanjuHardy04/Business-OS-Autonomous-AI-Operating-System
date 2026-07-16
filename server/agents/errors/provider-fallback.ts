import { isTimeoutError } from './timeout';
import { isAuthError } from './auth';

export interface ProviderExecutor<T> {
  name: string;
  execute: () => Promise<T>;
}

export interface FallbackChainOptions {
  maxRetriesPerProvider?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
}

export interface FallbackStep {
  provider: string;
  attempt: number;
  error?: string;
  errorType?: string;
}

export interface FallbackChainResult<T> {
  succeeded: boolean;
  result?: T;
  provider: string;
  attempts: FallbackStep[];
  totalTimeMs: number;
}

const DEFAULT_OPTIONS: Required<FallbackChainOptions> = {
  maxRetriesPerProvider: 2,
  baseDelayMs: 1_000,
  maxDelayMs: 30_000,
};

function isRetryableStatus(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  if (!(error instanceof Error)) return false;
  if ('status' in error) {
    const status = (error as any).status as number;
    return status === 429 || status === 502 || status === 503 || status === 504;
  }
  return false;
}

function calculateBackoff(attempt: number, baseMs: number, maxMs: number): number {
  const delay = baseMs * Math.pow(2, attempt);
  const jitter = Math.random() * 250;
  return Math.min(delay + jitter, maxMs);
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export function classifyProviderError(error: unknown): 'transient' | 'auth' | 'fatal' {
  if (isTimeoutError(error)) return 'transient';
  if (isRetryableStatus(error)) return 'transient';

  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    const networkCodes = ['econnreset', 'etimedout', 'enotfound', 'eai_again'];
    if (networkCodes.some(c => msg.includes(c))) return 'transient';
  }

  if (isAuthError(error)) return 'auth';

  return 'fatal';
}

export async function executeProviderChain<T>(
  providers: ProviderExecutor<T>[],
  options?: FallbackChainOptions,
): Promise<FallbackChainResult<T>> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const startTime = Date.now();
  const attempts: FallbackStep[] = [];

  for (const provider of providers) {
    let retriesLeft = opts.maxRetriesPerProvider;

    for (let attempt = 0; attempt <= opts.maxRetriesPerProvider; attempt++) {
      try {
        const result = await provider.execute();
        const step: FallbackStep = { provider: provider.name, attempt: attempt + 1 };
        attempts.push(step);
        return {
          succeeded: true,
          result,
          provider: provider.name,
          attempts,
          totalTimeMs: Date.now() - startTime,
        };
      } catch (err: any) {
        const errorType = classifyProviderError(err);
        const errorMsg = typeof err === 'object' && err instanceof Error ? err.message : String(err);
        const step: FallbackStep = { provider: provider.name, attempt: attempt + 1, error: errorMsg, errorType };
        attempts.push(step);
        retriesLeft--;

        if (errorType === 'auth') {
          break;
        }

        if (errorType === 'fatal') {
          return {
            succeeded: false,
            provider: provider.name,
            attempts,
            totalTimeMs: Date.now() - startTime,
          };
        }

        if (retriesLeft >= 0) {
          const delay = calculateBackoff(attempt, opts.baseDelayMs, opts.maxDelayMs);
          await sleep(delay);
        }
      }
    }
  }

  return {
    succeeded: false,
    provider: providers.length > 0 ? providers[providers.length - 1].name : '',
    attempts,
    totalTimeMs: Date.now() - startTime,
  };
}
