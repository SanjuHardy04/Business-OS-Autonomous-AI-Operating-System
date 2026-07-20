import { ShieldEngine } from '../../shields/shield-engine';

export type PoolStrategy = 'round-robin' | 'priority' | 'random';

export interface CredentialEntry {
  id: string;
  provider: string;
  apiKey: string;
  refreshToken?: string;
  expiresAt?: number;
  createdAt: number;
  lastUsedAt: number;
  status: 'active' | 'expired' | 'revoked';
  priority: number;
}

export interface CredentialPool {
  provider: string;
  entries: CredentialEntry[];
  strategy: PoolStrategy;
  refreshThresholdMs: number;
}

export interface AddCredentialOptions {
  refreshToken?: string;
  expiresAt?: number;
  priority?: number;
}

export interface CredentialManagerHealth {
  pools: number;
  totalCredentials: number;
  activeCredentials: number;
  expiredCredentials: number;
  strategies: Record<string, PoolStrategy>;
}

const DEFAULT_REFRESH_THRESHOLD_MS = 5 * 60 * 1000;
const KEYCHAIN_PREFIX = 'bos-cred:';
const KEYCHAIN_SEPARATOR = '||';
const CURRENT_VERSION = 1;

function generateId(): string {
  return `cred_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function encrypt(text: string, key: string): string {
  let result = '';
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i) ^ key.charCodeAt(i % key.length);
    result += String.fromCharCode(code);
  }
  return Buffer.from(result, 'utf-8').toString('base64');
}

function decrypt(encoded: string, key: string): string {
  const text = Buffer.from(encoded, 'base64').toString('utf-8');
  let result = '';
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i) ^ key.charCodeAt(i % key.length);
    result += String.fromCharCode(code);
  }
  return result;
}

export function maskKey(apiKey: string): string {
  if (apiKey.length <= 8) return apiKey.slice(0, 2) + '****';
  return apiKey.slice(0, 4) + '****' + apiKey.slice(-4);
}

export class CredentialManager {
  private pools = new Map<string, CredentialPool>();
  private encryptionKey: string;
  private roundRobinCounters = new Map<string, number>();

  constructor(encryptionKey?: string) {
    ShieldEngine.getInstance().checkSeal();
    this.encryptionKey = encryptionKey || 'bos-default-encryption-key-2026';
  }

  addCredential(provider: string, apiKey: string, options?: AddCredentialOptions): CredentialEntry {
    ShieldEngine.getInstance().checkSeal();
    let pool = this.pools.get(provider);
    if (!pool) {
      pool = {
        provider,
        entries: [],
        strategy: 'round-robin',
        refreshThresholdMs: DEFAULT_REFRESH_THRESHOLD_MS,
      };
      this.pools.set(provider, pool);
    }

    const entry: CredentialEntry = {
      id: generateId(),
      provider,
      apiKey: encrypt(apiKey, this.encryptionKey),
      refreshToken: options?.refreshToken ? encrypt(options.refreshToken, this.encryptionKey) : undefined,
      expiresAt: options?.expiresAt,
      createdAt: Date.now(),
      lastUsedAt: 0,
      status: 'active',
      priority: options?.priority ?? 0,
    };

    pool.entries.push(entry);
    this.sortEntries(pool);
    return { ...entry, apiKey: '***ENCRYPTED***' };
  }

  removeCredential(provider: string, id: string): boolean {
    ShieldEngine.getInstance().checkSeal();
    const pool = this.pools.get(provider);
    if (!pool) return false;
    const idx = pool.entries.findIndex(e => e.id === id);
    if (idx === -1) return false;
    pool.entries.splice(idx, 1);
    if (pool.entries.length === 0) {
      this.pools.delete(provider);
      this.roundRobinCounters.delete(provider);
    }
    return true;
  }

  getCredential(provider: string): string | null {
    const pool = this.pools.get(provider);
    if (!pool || pool.entries.length === 0) return null;

    const active = pool.entries.filter(
      e => e.status === 'active' && (!e.expiresAt || e.expiresAt > Date.now()),
    );
    if (active.length === 0) return null;

    let selected: CredentialEntry;

    switch (pool.strategy) {
      case 'priority': {
        selected = active.reduce((best, e) => (e.priority < best.priority ? e : best), active[0]);
        break;
      }
      case 'random': {
        selected = active[Math.floor(Math.random() * active.length)];
        break;
      }
      case 'round-robin':
      default: {
        const counter = this.roundRobinCounters.get(provider) ?? 0;
        selected = active[counter % active.length];
        this.roundRobinCounters.set(provider, counter + 1);
        break;
      }
    }

    selected.lastUsedAt = Date.now();
    return decrypt(selected.apiKey, this.encryptionKey);
  }

  listCredentials(provider: string): CredentialEntry[] {
    const pool = this.pools.get(provider);
    if (!pool) return [];
    return pool.entries.map(e => ({ ...e, apiKey: maskKey(decrypt(e.apiKey, this.encryptionKey)) }));
  }

  setPoolStrategy(provider: string, strategy: PoolStrategy): boolean {
    ShieldEngine.getInstance().checkSeal();
    const pool = this.pools.get(provider);
    if (!pool) return false;
    pool.strategy = strategy;
    this.roundRobinCounters.delete(provider);
    return true;
  }

  getPoolStatus(provider: string): { total: number; active: number; expired: number } | null {
    const pool = this.pools.get(provider);
    if (!pool) return null;
    const now = Date.now();
    return {
      total: pool.entries.length,
      active: pool.entries.filter(e => e.status === 'active' && (!e.expiresAt || e.expiresAt > now)).length,
      expired: pool.entries.filter(e => e.status === 'active' && e.expiresAt && e.expiresAt <= now).length,
    };
  }

  rotateCredential(provider: string, id: string, newApiKey: string): boolean {
    ShieldEngine.getInstance().checkSeal();
    const pool = this.pools.get(provider);
    if (!pool) return false;
    const entry = pool.entries.find(e => e.id === id);
    if (!entry) return false;
    entry.apiKey = encrypt(newApiKey, this.encryptionKey);
    entry.status = 'active';
    entry.expiresAt = undefined;
    entry.lastUsedAt = Date.now();
    return true;
  }

  markExpired(provider: string, id: string): boolean {
    ShieldEngine.getInstance().checkSeal();
    const pool = this.pools.get(provider);
    if (!pool) return false;
    const entry = pool.entries.find(e => e.id === id);
    if (!entry) return false;
    entry.status = 'expired';
    return true;
  }

  refreshAll(): number {
    let refreshed = 0;
    const now = Date.now();

    for (const [, pool] of this.pools) {
      for (const entry of pool.entries) {
        if (entry.status !== 'active') continue;
        if (!entry.expiresAt) continue;
        if (entry.expiresAt - now > pool.refreshThresholdMs) continue;

        const apiKey = decrypt(entry.apiKey, this.encryptionKey);
        const newApiKey = this.executeRefresh(entry.provider, apiKey, entry.refreshToken);

        if (newApiKey) {
          entry.apiKey = encrypt(newApiKey, this.encryptionKey);
          entry.status = 'active';
          refreshed++;
        } else {
          entry.status = 'expired';
        }
      }
    }

    return refreshed;
  }

  getHealth(): CredentialManagerHealth {
    let total = 0;
    let active = 0;
    let expired = 0;
    const strategies: Record<string, PoolStrategy> = {};

    for (const [provider, pool] of this.pools) {
      strategies[provider] = pool.strategy;
      for (const entry of pool.entries) {
        total++;
        if (entry.status === 'active') active++;
        if (entry.status === 'expired') expired++;
      }
    }

    return {
      pools: this.pools.size,
      totalCredentials: total,
      activeCredentials: active,
      expiredCredentials: expired,
      strategies,
    };
  }

  private sortEntries(pool: CredentialPool): void {
    pool.entries.sort((a, b) => a.priority - b.priority);
  }

  private executeRefresh(provider: string, _apiKey: string, _refreshToken?: string): string | null {
    return null;
  }

  setRefreshCallback(
    provider: string,
    fn: (apiKey: string, refreshToken?: string) => string | null,
  ): void {
    ShieldEngine.getInstance().checkSeal();
    const pool = this.pools.get(provider);
    if (!pool) return;
    const prototype = Object.getPrototypeOf(this);
    const original = prototype.executeRefresh;
    prototype.executeRefresh = function (p: string, key: string, rt?: string) {
      if (p === provider) return fn(key, rt);
      return original.call(this, p, key, rt);
    };
  }
}

export function createManagerWithDefaults(encryptionKey?: string): CredentialManager {
  return new CredentialManager(encryptionKey);
}
