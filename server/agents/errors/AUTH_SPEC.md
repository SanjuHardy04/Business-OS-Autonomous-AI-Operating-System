# Spec: #23 Auth/Key Expiry Recovery

## Objective
When an AI provider returns 401/403 or an "invalid key" error, auto-recover by re-reading the key from the encrypted keystore (in case it was rotated externally) and invalidating the cached provider. If recovery fails, fall back to an alternative provider or return a corrective prompt.

## Approach
Follow the Detection → AutoFix → Recovery pattern.

### Detection
- `isAuthError(error: unknown): boolean` — detect 401/403 status codes or auth-related error messages ("unauthorized", "invalid key", "authentication failed", "api key", "forbidden", "permission denied")
- `isKeyExpiryError(error: unknown): boolean` — detect expiry-specific messages ("expired", "key has expired", "api key expired")

### Auto-Fix
- `refreshProviderKey(providerName: string): boolean` — re-read key from keystore for the given provider; if key is different from cached, `invalidateProvider()` triggers re-creation; returns `true` if key was refreshed
- `getFallbackProvider(providerName: string): string | null` — return an alternative configured provider (e.g., if "anthropic" fails, try "openai" if configured)

### Recovery
- `recoverAuthError(providerName: string, error: unknown, options?: AuthRecoveryOptions): Promise<AuthRecoveryResult>` — orchestrates:
  1. Detect auth error
  2. Try `refreshProviderKey()` (key might have been rotated externally)
  3. If same key → return corrective prompt
  4. If key refreshed → return "retry with new key" signal
  5. If fallback provider available → return fallback suggestion

## Exports
- `isAuthError(error: unknown): boolean`
- `isKeyExpiryError(error: unknown): boolean`
- `refreshProviderKey(providerName: string): boolean`
- `getFallbackProvider(providerName: string): string | null`
- `recoverAuthError(providerName: string, error: unknown, options?: AuthRecoveryOptions): Promise<AuthRecoveryResult>`
- `AuthRecoveryAction` enum: RetrySame, SwitchProvider, NeedsManualIntervention
- `AuthRecoveryResult` interface with: action, recovered, message, providerName?, correctedText?

## Integration Note
This module provides the functions. Wiring into the provider call sites (`router.ts` `generate()` and `generateStream()`) is a separate task after all P1-D modules are built.

## Success Criteria
- `isAuthError` correctly identifies 401/403 status codes and auth error messages
- `isKeyExpiryError` correctly identifies expiry-specific messages
- `refreshProviderKey` reads provider key from keystore and returns true if key is available
- `getFallbackProvider` returns a configured alternative provider when one exists, null otherwise
- `recoverAuthError` returns `RetrySame` when key was refreshed, `SwitchProvider` when fallback exists, `NeedsManualIntervention` when no recovery possible
- All edge cases tested: no auth error, auth with refreshed key, auth with stale key, no fallback, multiple fallbacks
- Module exported at `server/agents/errors/auth.ts`
- Tests at `server/agents/errors/__tests__/auth.test.ts`

## Boundaries
- **Always:** re-read from keystore before declaring unrecoverable
- **Never:** store or log the actual API key value
- **Default behavior:** never retry the same auth error without first refreshing the key
