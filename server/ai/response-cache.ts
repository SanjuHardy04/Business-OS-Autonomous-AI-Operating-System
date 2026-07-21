import type { AIResponse } from './provider';
import type { TaskType } from './token-budgets';

interface CacheEntry {
  response: AIResponse;
  timestamp: number;
  ttl: number;
}

const TIME_SENSITIVE_KEYWORDS = [
  'current time', 'current date', 'what time', 'what date',
  'time now', 'date now', 'right now',
  'current weather', 'stock price', 'live', 'realtime',
  'now', 'today',
];

export function isTimeSensitive(prompt: string, system?: string): boolean {
  const text = `${system || ''} ${prompt}`.toLowerCase();
  return TIME_SENSITIVE_KEYWORDS.some(kw => {
    if (kw === 'now') return new RegExp('\\bnow\\b').test(text);
    if (kw === 'today') return new RegExp('\\btoday\\b').test(text);
    return text.includes(kw);
  });
}

export const TTL_BY_TASK: Record<TaskType, number> = {
  micro: 30_000,
  tiny: 60_000,
  brief: 300_000,
  normal: 600_000,
  long: 1_800_000,
  complex: 0,
  reasoning: 600_000,
};

export const MAX_CACHE_SIZE = 10_000;

function hashString(input: string): string {
  let hash = 5381;
  for (let i = 0; i < input.length; i++) {
    hash = ((hash << 5) + hash) + input.charCodeAt(i);
    hash |= 0;
  }
  return hash.toString(36);
}

function buildCacheKey(prompt: string, system?: string, model?: string, taskType?: string): string {
  return hashString([prompt, system || '', model || '', taskType || ''].join('||'));
}

class ResponseCacheManager {
  private cache = new Map<string, CacheEntry>();
  private pending = new Map<string, Promise<AIResponse>>();
  private hits = 0;
  private misses = 0;

  get(key: string): AIResponse | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.timestamp >= entry.ttl) {
      this.cache.delete(key);
      return null;
    }
    this.hits++;
    return entry.response;
  }

  set(key: string, response: AIResponse, taskType: TaskType) {
    const ttl = TTL_BY_TASK[taskType];
    if (ttl <= 0) return;
    if (this.cache.size >= MAX_CACHE_SIZE) {
      const firstKey = this.cache.keys().next().value;
      if (firstKey) this.cache.delete(firstKey);
    }
    this.cache.set(key, { response, timestamp: Date.now(), ttl });
  }

  async dedupFetch(key: string, fetchFn: () => Promise<AIResponse>): Promise<AIResponse> {
    const existing = this.pending.get(key);
    if (existing) {
      this.hits++;
      return existing;
    }
    this.misses++;
    const promise = fetchFn().finally(() => this.pending.delete(key));
    this.pending.set(key, promise);
    return promise;
  }

  invalidate(agentId?: string) {
    if (!agentId) {
      this.cache.clear();
      return;
    }
    for (const [key] of this.cache) {
      if (key.includes(agentId)) this.cache.delete(key);
    }
  }

  getStats() {
    const total = this.hits + this.misses;
    return {
      size: this.cache.size,
      maxSize: MAX_CACHE_SIZE,
      hits: this.hits,
      misses: this.misses,
      hitRate: total > 0 ? Math.round((this.hits / total) * 100) : 0,
      pendingRequests: this.pending.size,
    };
  }

  reset() {
    this.cache.clear();
    this.pending.clear();
    this.hits = 0;
    this.misses = 0;
  }
}

export const responseCache = new ResponseCacheManager();
export { buildCacheKey };
