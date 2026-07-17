import { randomUUID } from 'crypto';
import { z } from 'zod';

// ─── Types (Zod) ────────────────────────────────────────────────
export const CacheEntrySchema = z.object({
  key: z.string().min(1),
  value: z.unknown(),
  category: z.enum(['tool_result', 'llm_response', 'reasoning', 'other']).default('other'),
  agentId: z.string().optional(),
  ttlMs: z.number().int().positive(),
  storedAt: z.string(),
  expiresAt: z.string(),
  accessCount: z.number().int().nonnegative().default(0),
  lastAccessedAt: z.string(),
  sizeBytes: z.number().int().nonnegative().default(0),
});
export type CacheEntry = z.infer<typeof CacheEntrySchema>;

export const CacheConfigSchema = z.object({
  maxEntries: z.number().int().positive().default(1000),
  defaultTtlMs: z.number().int().positive().default(300000),
  cleanupIntervalMs: z.number().int().positive().default(60000),
  maxEntrySizeBytes: z.number().int().positive().default(1048576),
});
export type CacheConfig = z.infer<typeof CacheConfigSchema>;

const _CacheSetInputSchema = z.object({
  key: z.string().min(1),
  value: z.unknown(),
  category: z.enum(['tool_result', 'llm_response', 'reasoning', 'other']).default('other'),
  agentId: z.string().optional(),
  ttlMs: z.number().int().positive().optional(),
});
export const CacheSetInputSchema = _CacheSetInputSchema;
export type CacheSetInput = z.input<typeof _CacheSetInputSchema>;

export const CacheStatsSchema = z.object({
  size: z.number().int().nonnegative(),
  maxEntries: z.number().int().positive(),
  hits: z.number().int().nonnegative(),
  misses: z.number().int().nonnegative(),
  evictions: z.number().int().nonnegative(),
  expiredEntries: z.number().int().nonnegative(),
  hitRate: z.number().min(0).max(1),
  oldestEntryAgeMs: z.number().nonnegative(),
  newestEntryAgeMs: z.number().nonnegative(),
  entriesByCategory: z.record(z.string(), z.number().int().nonnegative()),
});
export type CacheStats = z.infer<typeof CacheStatsSchema>;

export const CacheHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'critical']),
  size: z.number().int().nonnegative(),
  hitRate: z.number().min(0).max(1),
  evictionRate: z.number().nonnegative(),
  expiredCount: z.number().int().nonnegative(),
});
export type CacheHealth = z.infer<typeof CacheHealthSchema>;

// ─── Default config ─────────────────────────────────────────────
export const DEFAULT_CACHE_CONFIG: CacheConfig = {
  maxEntries: 1000,
  defaultTtlMs: 300000,
  cleanupIntervalMs: 60000,
  maxEntrySizeBytes: 1048576,
};

function estimateSize(value: unknown): number {
  try {
    return new TextEncoder().encode(JSON.stringify(value)).length;
  } catch {
    return 0;
  }
}

// ─── Engine ─────────────────────────────────────────────────────
export class AgenticCache {
  private store = new Map<string, CacheEntry>();
  private accessOrder: string[] = [];
  private config: CacheConfig;
  private hits = 0;
  private misses = 0;
  private evictions = 0;
  private expiredEntries = 0;
  private cleanupTimer: ReturnType<typeof setInterval> | null = null;
  private readonly id: string;

  constructor(config?: Partial<CacheConfig>) {
    this.id = randomUUID();
    this.config = CacheConfigSchema.parse(config ?? {});
  }

  getConfig(): CacheConfig {
    return { ...this.config };
  }

  updateConfig(partial: Partial<CacheConfig>): CacheConfig {
    this.config = CacheConfigSchema.parse({ ...this.config, ...partial });
    return this.getConfig();
  }

  startCleanup(): void {
    if (this.cleanupTimer) return;
    this.cleanupTimer = setInterval(() => this.evictExpired(), this.config.cleanupIntervalMs);
  }

  stopCleanup(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
  }

  private now(): string {
    return new Date().toISOString();
  }

  private nowMs(): number {
    return Date.now();
  }

  set(input: CacheSetInput): CacheEntry {
    const parsed = _CacheSetInputSchema.parse(input);
    const ttlMs = parsed.ttlMs ?? this.config.defaultTtlMs;
    const storedAt = this.now();
    const expiresAt = new Date(this.nowMs() + ttlMs).toISOString();
    const sizeBytes = estimateSize(parsed.value);

    const existing = this.store.get(parsed.key);
    if (existing) {
      this.removeFromAccessOrder(parsed.key);
    }

    if (this.store.size >= this.config.maxEntries && !existing) {
      this.evictLru();
    }

    const entry: CacheEntry = {
      key: parsed.key,
      value: parsed.value,
      category: parsed.category,
      agentId: parsed.agentId,
      ttlMs,
      storedAt,
      expiresAt,
      accessCount: 0,
      lastAccessedAt: storedAt,
      sizeBytes: Math.min(sizeBytes, this.config.maxEntrySizeBytes),
    };

    this.store.set(parsed.key, entry);
    this.accessOrder.push(parsed.key);
    return entry;
  }

  get(key: string): { entry?: CacheEntry; hit: boolean } {
    const entry = this.store.get(key);
    if (!entry) {
      this.misses++;
      return { hit: false };
    }

    if (this.nowMs() > new Date(entry.expiresAt).getTime()) {
      this.store.delete(key);
      this.removeFromAccessOrder(key);
      this.expiredEntries++;
      this.misses++;
      return { hit: false };
    }

    entry.accessCount++;
    entry.lastAccessedAt = this.now();
    this.touchAccessOrder(key);
    this.hits++;
    return { entry, hit: true };
  }

  getByCategory(category: CacheEntry['category']): CacheEntry[] {
    const result: CacheEntry[] = [];
    for (const entry of this.store.values()) {
      if (this.nowMs() <= new Date(entry.expiresAt).getTime() && entry.category === category) {
        result.push(this.safeEntry(entry));
      }
    }
    return result;
  }

  getByAgent(agentId: string): CacheEntry[] {
    const result: CacheEntry[] = [];
    for (const entry of this.store.values()) {
      if (this.nowMs() <= new Date(entry.expiresAt).getTime() && entry.agentId === agentId) {
        result.push(this.safeEntry(entry));
      }
    }
    return result;
  }

  findSimilar(partialKey: string): CacheEntry[] {
    const lower = partialKey.toLowerCase();
    const result: CacheEntry[] = [];
    for (const entry of this.store.values()) {
      if (this.nowMs() > new Date(entry.expiresAt).getTime()) continue;
      if (entry.key.toLowerCase().includes(lower)) {
        result.push(this.safeEntry(entry));
      }
    }
    return result;
  }

  has(key: string): boolean {
    const entry = this.store.get(key);
    if (!entry) return false;
    if (this.nowMs() > new Date(entry.expiresAt).getTime()) {
      this.store.delete(key);
      this.removeFromAccessOrder(key);
      this.expiredEntries++;
      return false;
    }
    return true;
  }

  delete(key: string): boolean {
    const existed = this.store.has(key);
    this.store.delete(key);
    this.removeFromAccessOrder(key);
    return existed;
  }

  clear(): void {
    this.store.clear();
    this.accessOrder = [];
    this.hits = 0;
    this.misses = 0;
    this.evictions = 0;
    this.expiredEntries = 0;
  }

  clearByCategory(category: CacheEntry['category']): number {
    let count = 0;
    for (const [key, entry] of this.store) {
      if (entry.category === category) {
        this.store.delete(key);
        this.removeFromAccessOrder(key);
        count++;
      }
    }
    return count;
  }

  clearByAgent(agentId: string): number {
    let count = 0;
    for (const [key, entry] of this.store) {
      if (entry.agentId === agentId) {
        this.store.delete(key);
        this.removeFromAccessOrder(key);
        count++;
      }
    }
    return count;
  }

  evictExpired(): number {
    const now = this.nowMs();
    let count = 0;
    for (const [key, entry] of this.store) {
      if (now > new Date(entry.expiresAt).getTime()) {
        this.store.delete(key);
        this.removeFromAccessOrder(key);
        count++;
      }
    }
    this.expiredEntries += count;
    return count;
  }

  private evictLru(): void {
    if (this.accessOrder.length === 0) return;
    const lruKey = this.accessOrder.shift()!;
    if (this.store.has(lruKey)) {
      this.store.delete(lruKey);
      this.evictions++;
    }
  }

  private touchAccessOrder(key: string): void {
    this.removeFromAccessOrder(key);
    this.accessOrder.push(key);
  }

  private removeFromAccessOrder(key: string): void {
    const idx = this.accessOrder.indexOf(key);
    if (idx !== -1) this.accessOrder.splice(idx, 1);
  }

  private safeEntry(entry: CacheEntry): CacheEntry {
    return { ...entry };
  }

  getStats(): CacheStats {
    const now = this.nowMs();
    let oldestAge = 0;
    let newestAge = Infinity;
    const entriesByCategory: Record<string, number> = {};

    for (const entry of this.store.values()) {
      if (this.nowMs() > new Date(entry.expiresAt).getTime()) continue;
      const age = now - new Date(entry.storedAt).getTime();
      if (age > oldestAge) oldestAge = age;
      if (age < newestAge) newestAge = age;
      entriesByCategory[entry.category] = (entriesByCategory[entry.category] ?? 0) + 1;
    }

    const total = this.hits + this.misses;
    return {
      size: this.store.size,
      maxEntries: this.config.maxEntries,
      hits: this.hits,
      misses: this.misses,
      evictions: this.evictions,
      expiredEntries: this.expiredEntries,
      hitRate: total > 0 ? this.hits / total : 0,
      oldestEntryAgeMs: oldestAge,
      newestEntryAgeMs: newestAge === Infinity ? 0 : newestAge,
      entriesByCategory,
    };
  }

  getHealth(): CacheHealth {
    const stats = this.getStats();
    const total = this.hits + this.misses;
    const evictionRate = total > 0 ? this.evictions / total : 0;
    const status: CacheHealth['status'] =
      stats.hitRate < 0.1 && stats.size > 100 ? 'critical' :
      stats.hitRate < 0.3 ? 'degraded' : 'healthy';
    return { status, size: stats.size, hitRate: stats.hitRate, evictionRate, expiredCount: this.expiredEntries };
  }

  exportData(): { entries: CacheEntry[]; config: CacheConfig; hits: number; misses: number; evictions: number } {
    return {
      entries: Array.from(this.store.values()).map(e => ({
        ...e,
        value: typeof e.value === 'object' ? JSON.parse(JSON.stringify(e.value)) : e.value,
      })),
      config: { ...this.config },
      hits: this.hits,
      misses: this.misses,
      evictions: this.evictions,
    };
  }

  importData(data: ReturnType<typeof this.exportData>): number {
    let count = 0;
    for (const entry of data.entries) {
      if (this.store.has(entry.key)) continue;
      const parsed = CacheEntrySchema.parse(entry);
      this.store.set(entry.key, parsed);
      this.accessOrder.push(entry.key);
      count++;
    }
    this.hits = data.hits;
    this.misses = data.misses;
    this.evictions = data.evictions;
    return count;
  }

  getId(): string {
    return this.id;
  }
}

export const agenticCache = new AgenticCache();
