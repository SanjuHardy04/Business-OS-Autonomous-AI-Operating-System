export interface TimeoutOptions {
  timeoutMs?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
}

export interface TimeoutErrorInfo {
  message: string;
  status?: number;
  attempt: number;
}

export interface TimeoutRecoveryResult<T> {
  fixed: boolean;
  result?: T;
  correctivePrompt?: string;
  attemptCount: number;
  totalTimeMs: number;
  lastError?: TimeoutErrorInfo;
}

export interface TimeoutRecoveryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  timeoutMs?: number;
}

const DEFAULT_OPTIONS: Required<TimeoutOptions> = {
  timeoutMs: 120_000,
  maxRetries: 3,
  baseDelayMs: 1_000,
  maxDelayMs: 30_000,
};

const TIMEOUT_KEYWORDS = ['timed out', 'timeout', 'timeouterror', 'abort'];
const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);
const RETRYABLE_NETWORK_CODES = ['econnreset', 'etimedout', 'enotfound', 'eai_again'];

export function isTimeoutError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;

  if (error instanceof DOMException && error.name === 'AbortError') return true;

  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    return TIMEOUT_KEYWORDS.some(k => msg.includes(k));
  }

  return false;
}

export function isRetryableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;

  if (isTimeoutError(error)) return true;

  if (error instanceof Error && 'status' in error) {
    const status = (error as any).status as number;
    if (RETRYABLE_STATUSES.has(status)) return true;
    if (status >= 400 && status < 500) return false;
  }

  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    if (RETRYABLE_NETWORK_CODES.some(c => msg.includes(c))) return true;
  }

  return false;
}

export function calculateBackoff(
  attempt: number,
  baseMs: number,
  maxMs: number = DEFAULT_OPTIONS.maxDelayMs,
): number {
  const delay = baseMs * Math.pow(2, attempt);
  const jitter = Math.random() * 250;
  return Math.min(delay + jitter, maxMs);
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function executeWithTimeout<T>(
  fn: () => Promise<T>,
  options?: TimeoutOptions,
): Promise<T> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  let lastError: unknown;

  for (let attempt = 0; attempt <= opts.maxRetries; attempt++) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), opts.timeoutMs);

      try {
        const result = await fn();
        clearTimeout(timeoutId);
        return result;
      } finally {
        clearTimeout(timeoutId);
      }
    } catch (err) {
      lastError = err;

      if (!isRetryableError(err)) {
        throw err;
      }

      if (attempt < opts.maxRetries) {
        const delay = calculateBackoff(attempt, opts.baseDelayMs, opts.maxDelayMs);
        await sleep(delay);
      }
    }
  }

  throw lastError;
}

export async function recoverTimeout<T>(
  fn: () => Promise<T>,
  options?: TimeoutRecoveryOptions,
): Promise<TimeoutRecoveryResult<T>> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const startTime = Date.now();

  let lastError: unknown;
  let attemptCount = 0;

  for (let attempt = 0; attempt <= opts.maxRetries; attempt++) {
    try {
      const result = await executeWithTimeout(fn, {
        timeoutMs: opts.timeoutMs,
        maxRetries: 0,
      });

      return {
        fixed: true,
        result,
        attemptCount,
        totalTimeMs: Date.now() - startTime,
      };
    } catch (err) {
      lastError = err;
      attemptCount = attempt + 1;

      if (!isRetryableError(err)) {
        const msg = err instanceof Error ? err.message : String(err);
        const status = err && typeof err === 'object' && 'status' in err ? (err as any).status : undefined;
        return {
          fixed: false,
          correctivePrompt: buildNonRetryablePrompt(msg, status),
          attemptCount: 0,
          totalTimeMs: Date.now() - startTime,
          lastError: { message: msg, status, attempt: 0 },
        };
      }

      if (attempt < opts.maxRetries) {
        const delay = calculateBackoff(attempt, opts.baseDelayMs, opts.maxDelayMs);
        await sleep(delay);
      }
    }
  }

  const msg = lastError instanceof Error ? lastError.message : String(lastError);
  return {
    fixed: false,
    correctivePrompt: buildRetryExhaustedPrompt(msg, attemptCount, opts.timeoutMs),
    attemptCount,
    totalTimeMs: Date.now() - startTime,
    lastError: { message: msg, attempt: attemptCount },
  };
}

function buildNonRetryablePrompt(message: string, status?: number): string {
  const statusPart = status ? ` (HTTP ${status})` : '';
  return [
    'The request failed with a non-retryable error.',
    `Error: ${message}${statusPart}`,
    'This error cannot be resolved by retrying. Check credentials, request format, or endpoint configuration.',
  ].join('\n');
}

function buildRetryExhaustedPrompt(
  message: string,
  attempts: number,
  timeoutMs: number,
): string {
  return [
    'The request failed after all retry attempts were exhausted.',
    `Attempts: ${attempts}`,
    `Timeout per attempt: ${timeoutMs}ms`,
    `Last error: ${message}`,
    'Please try again later or use a different provider.',
  ].join('\n');
}
