import { describe, test, expect } from 'bun:test';

import {
  isAuthError,
  isKeyExpiryError,
  refreshProviderKey,
  getFallbackProvider,
  recoverAuthError,
  AuthRecoveryAction,
  KeystoreDeps,
} from '../auth';

const mockKeystore: KeystoreDeps = {
  getProviderKey: (name: string) => {
    const keys: Record<string, string> = {
      'test-provider-a': 'sk-abc123',
      'test-provider-b': 'sk-xyz789',
      'empty-key-provider': '',
    };
    return keys[name] ?? null;
  },
  listConfiguredProviders: () => ['test-provider-a', 'test-provider-b'],
};

const emptyKeystore: KeystoreDeps = {
  getProviderKey: () => null,
  listConfiguredProviders: () => [],
};

describe('isAuthError', () => {
  test('detects 401 status errors', () => {
    const err = Object.assign(new Error('Unauthorized'), { status: 401 });
    expect(isAuthError(err)).toBe(true);
  });

  test('detects 403 status errors', () => {
    const err = Object.assign(new Error('Forbidden'), { status: 403 });
    expect(isAuthError(err)).toBe(true);
  });

  test('detects unauthorized message', () => {
    expect(isAuthError(new Error('Unauthorized'))).toBe(true);
    expect(isAuthError(new Error('Authentication failed'))).toBe(true);
    expect(isAuthError(new Error('Not authorized'))).toBe(true);
  });

  test('detects invalid key messages', () => {
    expect(isAuthError(new Error('Invalid API key'))).toBe(true);
    expect(isAuthError(new Error('API key not found'))).toBe(true);
    expect(isAuthError(new Error('InvalidApiKey'))).toBe(true);
  });

  test('detects forbidden messages', () => {
    expect(isAuthError(new Error('Forbidden'))).toBe(true);
    expect(isAuthError(new Error('Permission denied'))).toBe(true);
    expect(isAuthError(new Error('Access denied'))).toBe(true);
  });

  test('returns false for non-auth errors', () => {
    expect(isAuthError(new Error('Request timed out'))).toBe(false);
    expect(isAuthError(new Error('Rate limit exceeded'))).toBe(false);
    expect(isAuthError(new Error('Internal server error'))).toBe(false);
  });

  test('returns false for null/undefined', () => {
    expect(isAuthError(null)).toBe(false);
    expect(isAuthError(undefined)).toBe(false);
  });

  test('returns false for non-Error types', () => {
    expect(isAuthError('unauthorized')).toBe(false);
    expect(isAuthError(401)).toBe(false);
    expect(isAuthError({ status: 401 })).toBe(false);
  });
});

describe('isKeyExpiryError', () => {
  test('detects expired key message', () => {
    expect(isKeyExpiryError(new Error('API key has expired'))).toBe(true);
    expect(isKeyExpiryError(new Error('Key expired'))).toBe(true);
    expect(isKeyExpiryError(new Error('Your API key expired on'))).toBe(true);
  });

  test('returns false for generic auth errors', () => {
    expect(isKeyExpiryError(new Error('Invalid API key'))).toBe(false);
    expect(isKeyExpiryError(new Error('Unauthorized'))).toBe(false);
    expect(isKeyExpiryError(new Error('Forbidden'))).toBe(false);
  });

  test('returns false for null/undefined', () => {
    expect(isKeyExpiryError(null)).toBe(false);
    expect(isKeyExpiryError(undefined)).toBe(false);
  });

  test('returns false for non-Error types', () => {
    expect(isKeyExpiryError('expired')).toBe(false);
    expect(isKeyExpiryError(401)).toBe(false);
  });
});

describe('refreshProviderKey', () => {
  test('returns true when provider has key in keystore', () => {
    const result = refreshProviderKey('test-provider-a', mockKeystore);
    expect(result).toBe(true);
  });

  test('returns false when provider has no key in keystore', () => {
    const result = refreshProviderKey('nonexistent-provider', mockKeystore);
    expect(result).toBe(false);
  });

  test('returns false for empty provider name', () => {
    expect(refreshProviderKey('', mockKeystore)).toBe(false);
  });

  test('returns false for provider with empty key', () => {
    const result = refreshProviderKey('empty-key-provider', mockKeystore);
    expect(result).toBe(false);
  });
});

describe('getFallbackProvider', () => {
  test('returns a different configured provider', () => {
    const fallback = getFallbackProvider('test-provider-a', mockKeystore);
    expect(fallback).toBe('test-provider-b');
  });

  test('returns the only other provider when it exists', () => {
    const fallback = getFallbackProvider('test-provider-b', mockKeystore);
    expect(fallback).toBe('test-provider-a');
  });

  test('returns a configured provider even for unknown name', () => {
    expect(getFallbackProvider('unknown', mockKeystore)).toBe('test-provider-a');
  });

  test('returns null when no providers configured', () => {
    expect(getFallbackProvider('anything', emptyKeystore)).toBeNull();
  });
});

describe('recoverAuthError', () => {
  test('returns RetrySame when key can be refreshed', async () => {
    const result = await recoverAuthError('test-provider-a', new Error('Unauthorized'), mockKeystore);
    expect(result.action).toBe(AuthRecoveryAction.RetrySame);
    expect(result.recovered).toBe(true);
    expect(result.providerName).toBe('test-provider-a');
  });

  test('returns SwitchProvider when no key but fallback exists', async () => {
    const result = await recoverAuthError('no-key-provider', new Error('Unauthorized'), mockKeystore);
    expect(result.action).toBe(AuthRecoveryAction.SwitchProvider);
    expect(result.recovered).toBe(true);
    expect(result.providerName).toBe('test-provider-a');
  });

  test('returns NeedsManualIntervention when no key and no fallback', async () => {
    const result = await recoverAuthError('unknown', new Error('Unauthorized'), emptyKeystore);
    expect(result.action).toBe(AuthRecoveryAction.NeedsManualIntervention);
    expect(result.recovered).toBe(false);
    expect(result.message).toContain('API key');
  });

  test('returns NeedsManualIntervention for non-auth errors', async () => {
    const result = await recoverAuthError('test-provider-a', new Error('Internal error'), mockKeystore);
    expect(result.action).toBe(AuthRecoveryAction.NeedsManualIntervention);
    expect(result.recovered).toBe(false);
  });

  test('prioritizes key expiry message in output', async () => {
    const result = await recoverAuthError('unknown', new Error('API key has expired'), emptyKeystore);
    expect(result.message.toLowerCase()).toContain('expired');
  });

  test('includes provider name in corrective prompt', async () => {
    const result = await recoverAuthError('unknown', new Error('Forbidden'), emptyKeystore);
    expect(result.message).toContain('unknown');
  });

  test('handles null error gracefully', async () => {
    const result = await recoverAuthError('test-provider-a', null as any, mockKeystore);
    expect(result.action).toBe(AuthRecoveryAction.NeedsManualIntervention);
    expect(result.recovered).toBe(false);
  });

  test('handles string error gracefully', async () => {
    const result = await recoverAuthError('test-provider-a', 'unauthorized' as any, mockKeystore);
    expect(result.action).toBe(AuthRecoveryAction.NeedsManualIntervention);
  });
});
