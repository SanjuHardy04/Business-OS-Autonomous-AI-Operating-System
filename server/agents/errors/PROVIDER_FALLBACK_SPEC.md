# Spec: #26 Provider Fallback Chain

## Objective
When a provider call fails, systematically retry with backoff, then fall back to the next configured provider. Never fail without trying every available option first.

## Design
A standalone orchestrator that takes a list of named provider executors and runs them sequentially with per-provider retry logic:

### Core Function
- `executeProviderChain<T>(providers, options?)` — iterates providers, retries each on transient errors, falls through on auth/fatal errors
- `classifyProviderError(error)` — returns 'transient', 'auth', or 'fatal'
- Integrates with existing modules: `isAuthError` from auth.ts, `isTimeoutError` and `isRetryableError` from timeout.ts

### Classification Rules
- **transient**: timeout, 429/502/503/504, ECONNRESET, ETIMEDOUT, ENOTFOUND — retry same provider with backoff
- **auth**: 401/403, unauthorized, invalid key — immediately skip to next provider (don't retry)
- **fatal**: 400, 404, 500 (non-transient server errors), parse failures — stop entire chain

### Fallback Logic
1. For each provider in order:
   a. Call its execute function
   b. On success → return result
   c. On transient → retry up to maxRetriesPerProvider times with exponential backoff + jitter
   d. On auth → skip to next provider immediately
   e. On fatal → stop chain entirely

2. If all providers exhausted → return failure result with full error history

## Exports
- `classifyProviderError(error: unknown): 'transient' | 'auth' | 'fatal'`
- `executeProviderChain<T>(providers: ProviderExecutor<T>[], options?: FallbackChainOptions): Promise<FallbackChainResult<T>>`
- `ProviderExecutor<T>` — `{ name: string; execute: () => Promise<T> }`
- `FallbackChainOptions` — `{ maxRetriesPerProvider?, baseDelayMs?, maxDelayMs? }`
- `FallbackChainResult<T>` — `{ succeeded, result?, provider, attempts, totalTimeMs }`
- `FallbackStep` — `{ provider, attempt, error?, errorType? }`

## Success Criteria
- classifyProviderError correctly identifies transient, auth, and fatal errors
- executeProviderChain returns first successful result
- On transient error, retries with backoff before falling through
- On auth error, skips to next provider immediately
- On fatal error, stops chain and returns failure
- When all providers fail, returns detailed error history
- All 28+ edge cases tested
- Module exported at `server/agents/errors/provider-fallback.ts`
- Tests at `server/agents/errors/__tests__/provider-fallback.test.ts`

## Integration Note
This module provides the orchestrator functions. Wiring into `router.ts` `generate()` is a separate task after the module is built and tested.
