# Spec: #25 Network Timeout Recovery

## Objective
Network timeouts and transient errors are inevitable in LLM calls. Currently, `router.ts` has no retry logic for timeouts — it escalates to the next model tier but never retries the same provider. Stream timeouts are non-fatal but effectively terminal since nothing retries them. Tool execution has no timeout at all. This module adds timeouts + retry with backoff.

## Approach
Follow the Detection → AutoFix → Recovery pattern from `bad-json.ts`/`unicode.ts`, adapted for timeouts:

### Detection
- `isTimeoutError(error: unknown): boolean` — detect `AbortError`, `TimeoutError`, or network timeout messages
- `isRetryableError(error: unknown): boolean` — detect transient errors (429, 503, connection reset, DNS failures)

### Auto-Fix (Retry)
- `executeWithTimeout<T>(fn: () => Promise<T>, options: TimeoutOptions): Promise<T>` — wraps any async function with timeout + retry
- `calculateBackoff(attempt: number, baseMs: number): number` — exponential backoff: `min(baseMs * 2^attempt + jitter, maxMs)`

### Recovery
- `recoverTimeout<T>(fn: () => Promise<T>, options?: TimeoutRecoveryOptions): Promise<TimeoutRecoveryResult<T>>` — orchestrates retry with backoff, returns result or corrective prompt

## Exports
- `isTimeoutError`, `isRetryableError` — detection helpers
- `executeWithTimeout` — wraps fn with AbortSignal.timeout + retries
- `calculateBackoff` — exponential backoff with jitter (0-250ms random)
- `recoverTimeout` — orchestration with retry tracking
- Types: `TimeoutRecoveryOptions`, `TimeoutRecoveryResult<T>`, `TimeoutErrorInfo`

## Success Criteria
- `isTimeoutError` correctly identifies AbortError, network timeouts, and timeout-like messages
- `isRetryableError` correctly identifies 429, 503, ECONNRESET, DNS failures (not 4xx auth errors)
- `calculateBackoff(0, 1000)` → ~1000ms, `calculateBackoff(3, 1000)` → ~8000ms (with jitter)
- `executeWithTimeout` retries up to `maxRetries` times with increasing backoff
- `executeWithTimeout` respects overall max timeout from the combined timeouts
- `recoverTimeout` returns success result on success, corrective prompt after all retries exhausted
- All edge cases tested: immediate success, transient failure then success, all retries fail, timeout on every attempt
- Module exported at `server/agents/errors/timeout.ts`
- Tests at `server/agents/errors/__tests__/timeout.test.ts`

## Boundaries
- **Always:** retry with backoff, never retry instantly
- **Never:** retry non-retryable errors (4xx auth, 4xx rate-limit without Retry-After)
- **Default config:** maxRetries=3, baseDelayMs=1000, maxDelayMs=30000, timeoutMs=120000
