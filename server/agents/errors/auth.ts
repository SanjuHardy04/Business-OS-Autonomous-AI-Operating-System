import { getProviderKey, listConfiguredProviders } from '../../keystore';

export const AUTH_KEYWORDS = [
  'unauthorized', 'authentication', 'invalid key', 'api key',
  'apikey', 'invalidapikey', 'forbidden', 'permission denied',
  'access denied', 'http 401', 'http 403', 'not authorized',
  'key not found', 'invalid credential',
];

export const KEY_EXPIRY_KEYWORDS = [
  'expired', 'key has expired', 'api key expired',
];

export enum AuthRecoveryAction {
  RetrySame = 'retry-same',
  SwitchProvider = 'switch-provider',
  NeedsManualIntervention = 'needs-manual-intervention',
}

export interface AuthRecoveryResult {
  action: AuthRecoveryAction;
  recovered: boolean;
  message: string;
  providerName?: string;
  correctedText?: string;
}

export interface KeystoreDeps {
  getProviderKey: (name: string) => string | null;
  listConfiguredProviders: () => string[];
}

function defaultDeps(): KeystoreDeps {
  return { getProviderKey, listConfiguredProviders };
}

export function isAuthError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  if (!(error instanceof Error)) return false;

  if ('status' in error) {
    const status = (error as any).status as number;
    if (status === 401 || status === 403) return true;
  }

  const msg = error.message.toLowerCase();
  return AUTH_KEYWORDS.some(k => msg.includes(k));
}

export function isKeyExpiryError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  if (!(error instanceof Error)) return false;

  const msg = error.message.toLowerCase();
  return KEY_EXPIRY_KEYWORDS.some(k => msg.includes(k));
}

export function refreshProviderKey(
  providerName: string,
  deps?: KeystoreDeps,
): boolean {
  if (!providerName) return false;
  const { getProviderKey: getKey } = deps ?? defaultDeps();
  const key = getKey(providerName);
  return !!key && key.length > 0;
}

export function getFallbackProvider(
  providerName: string,
  deps?: KeystoreDeps,
): string | null {
  const { listConfiguredProviders: listProviders } = deps ?? defaultDeps();
  const configured = listProviders();
  const alternatives = configured.filter(p => p !== providerName);
  return alternatives.length > 0 ? alternatives[0] : null;
}

export async function recoverAuthError(
  providerName: string,
  error: unknown,
  deps?: KeystoreDeps,
): Promise<AuthRecoveryResult> {
  if (!isAuthError(error)) {
    return {
      action: AuthRecoveryAction.NeedsManualIntervention,
      recovered: false,
      message: `Auth recovery skipped: error from "${providerName}" is not an auth error.`,
    };
  }

  const isExpired = isKeyExpiryError(error);
  const keyAvailable = refreshProviderKey(providerName, deps);

  if (keyAvailable) {
    return {
      action: AuthRecoveryAction.RetrySame,
      recovered: true,
      providerName,
      message: `Auth error detected${isExpired ? ' (key expired)' : ''} on "${providerName}". Key is available in keystore. Retry with refreshed provider.`,
    };
  }

  const fallback = getFallbackProvider(providerName, deps);
  if (fallback) {
    return {
      action: AuthRecoveryAction.SwitchProvider,
      recovered: true,
      providerName: fallback,
      message: `Auth error on "${providerName}" — no key found. Falling back to "${fallback}".`,
    };
  }

  const expiryHint = isExpired ? ' The API key has expired.' : '';
  return {
    action: AuthRecoveryAction.NeedsManualIntervention,
    recovered: false,
    providerName,
    message: `No valid API key found for "${providerName}".${expiryHint} Please add a valid API key via Settings.`,
    correctedText: `[Auth Error: provider "${providerName}" needs a valid API key. Please configure one in Settings.]`,
  };
}
