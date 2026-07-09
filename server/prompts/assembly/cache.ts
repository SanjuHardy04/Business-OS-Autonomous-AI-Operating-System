import { AssembledPrompt } from './types';

interface CacheEntry {
  value: AssembledPrompt;
  accessedAt: number;
}

export class PromptCache {
  private maxEntries: number;
  private ttlMs: number;
  private cache: Map<string, CacheEntry>;

  constructor(maxEntries: number = 500, ttlMs: number = 300_000) {
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
    this.cache = new Map();
  }

  get(key: string): AssembledPrompt | null {
    const entry = this.cache.get(key);
    if (!entry) return null;

    const now = Date.now();
    if (now - entry.accessedAt > this.ttlMs) {
      this.cache.delete(key);
      return null;
    }

    entry.accessedAt = now;
    return entry.value;
  }

  set(key: string, value: AssembledPrompt): void {
    if (this.cache.size >= this.maxEntries) {
      this.evictLRU();
    }
    this.cache.set(key, {
      value,
      accessedAt: Date.now(),
    });
  }

  private evictLRU(): void {
    let oldest: string | null = null;
    let oldestAccess = Infinity;

    for (const [key, entry] of this.cache.entries()) {
      if (entry.accessedAt < oldestAccess) {
        oldestAccess = entry.accessedAt;
        oldest = key;
      }
    }

    if (oldest) {
      this.cache.delete(oldest);
    }
  }

  has(key: string): boolean {
    return this.cache.has(key) && (Date.now() - this.cache.get(key)!.accessedAt) <= this.ttlMs;
  }

  delete(key: string): boolean {
    return this.cache.delete(key);
  }

  clear(): void {
    this.cache.clear();
  }

  size(): number {
    let alive = 0;
    const now = Date.now();
    for (const entry of this.cache.values()) {
      if (now - entry.accessedAt <= this.ttlMs) {
        alive++;
      }
    }
    return alive;
  }

  entries(): AssembledPrompt[] {
    const now = Date.now();
    const result: AssembledPrompt[] = [];
    for (const entry of this.cache.values()) {
      if (now - entry.accessedAt <= this.ttlMs) {
        result.push(entry.value);
      }
    }
    return result;
  }

  keys(): string[] {
    const now = Date.now();
    const result: string[] = [];
    for (const [key, entry] of this.cache.entries()) {
      if (now - entry.accessedAt <= this.ttlMs) {
        result.push(key);
      }
    }
    return result;
  }

  resize(newMax: number): void {
    this.maxEntries = newMax;
    while (this.cache.size > this.maxEntries) {
      this.evictLRU();
    }
  }

  updateTtl(ttlMs: number): void {
    this.ttlMs = ttlMs;
  }
}

export const promptCache = new PromptCache(500, 300_000);
