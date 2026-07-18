export interface QuotaLimit {
  maxRequestsPerMonth: number;
  maxTokensPerMonth: number;
  maxConcurrentSessions: number;
}

export interface QuotaTier {
  name: string;
  limits: QuotaLimit;
}

export interface QuotaUsage {
  agentId: string;
  tier: string;
  requestsUsed: number;
  tokensUsed: number;
  periodStart: string;
  periodEnd: string;
  concurrentSessions: number;
  maxConcurrentSessions: number;
}

export interface QuotaCheckResult {
  allowed: boolean;
  reason: string | null;
  usage: QuotaUsage;
}

export interface ConsumeResult {
  consumed: boolean;
  reason: string | null;
  usage: QuotaUsage;
}

export interface QuotaConfig {
  defaultTier: string;
}

export interface QuotaStats {
  totalAgents: number;
  totalTiers: number;
  activeSessionsTotal: number;
  usageRecords: number;
}

export interface QuotaHealth {
  status: 'healthy' | 'degraded';
  totalAgents: number;
  totalTiers: number;
  defaultTier: string;
}

export interface QuotaSession {
  sessionId: string;
  agentId: string;
  startedAt: string;
}

const DEFAULT_TIERS: QuotaTier[] = [
  { name: 'free', limits: { maxRequestsPerMonth: 1000, maxTokensPerMonth: 50000, maxConcurrentSessions: 2 } },
  { name: 'pro', limits: { maxRequestsPerMonth: 100000, maxTokensPerMonth: 5_000_000, maxConcurrentSessions: 10 } },
  { name: 'enterprise', limits: { maxRequestsPerMonth: Infinity, maxTokensPerMonth: Infinity, maxConcurrentSessions: Infinity } },
];

const DEFAULT_CONFIG: QuotaConfig = { defaultTier: 'free' };

interface UsageRecord {
  agentId: string;
  tier: string;
  requestsUsed: number;
  tokensUsed: number;
  periodStart: number;
}

export class QuotaEngine {
  private tiers: Map<string, QuotaLimit>;
  private usage = new Map<string, UsageRecord>();
  private sessions = new Map<string, Map<string, QuotaSession>>();
  private config: QuotaConfig;
  private clockNow: (() => number) | null = null;

  constructor(tiers?: QuotaTier[], config?: Partial<QuotaConfig>) {
    this.tiers = new Map();
    for (const t of tiers ?? DEFAULT_TIERS) {
      this.tiers.set(t.name, { ...t.limits });
    }
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  private now(): number {
    return this.clockNow ? this.clockNow() : Date.now();
  }

  setClock(fn: () => number): void {
    this.clockNow = fn;
  }

  private getOrCreateRecord(agentId: string): UsageRecord {
    let rec = this.usage.get(agentId);
    const tier = this.resolveTier(agentId);
    const periodStart = this.periodStart();
    if (!rec || rec.periodStart !== periodStart) {
      rec = { agentId, tier, requestsUsed: 0, tokensUsed: 0, periodStart };
      this.usage.set(agentId, rec);
    }
    return rec;
  }

  private periodStart(): number {
    const n = this.now();
    const d = new Date(n);
    return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  }

  private ensurePeriod(rec: UsageRecord): void {
    const ps = this.periodStart();
    if (rec.periodStart !== ps) {
      rec.requestsUsed = 0;
      rec.tokensUsed = 0;
      rec.periodStart = ps;
    }
  }

  private resolveTier(_agentId: string): string {
    return this.config.defaultTier;
  }

  private getLimits(tier: string): QuotaLimit | null {
    return this.tiers.get(tier) ?? null;
  }

  setTierResolution(fn: (agentId: string) => string): void {
    this.resolveTier = fn;
  }

  checkQuota(agentId: string): QuotaCheckResult {
    const rec = this.getOrCreateRecord(agentId);
    this.ensurePeriod(rec);
    const limits = this.getLimits(rec.tier);
    if (!limits) {
      return {
        allowed: false,
        reason: `Tier '${rec.tier}' not found`,
        usage: this.buildUsage(rec),
      };
    }
    if (rec.requestsUsed >= limits.maxRequestsPerMonth) {
      return {
        allowed: false,
        reason: `Request quota exhausted (${rec.requestsUsed}/${limits.maxRequestsPerMonth})`,
        usage: this.buildUsage(rec),
      };
    }
    if (rec.tokensUsed >= limits.maxTokensPerMonth) {
      return {
        allowed: false,
        reason: `Token quota exhausted (${rec.tokensUsed}/${limits.maxTokensPerMonth})`,
        usage: this.buildUsage(rec),
      };
    }
    const sessions = this.sessions.get(agentId);
    const sessionCount = sessions ? sessions.size : 0;
    if (sessionCount >= limits.maxConcurrentSessions) {
      return {
        allowed: false,
        reason: `Concurrent session limit reached (${sessionCount}/${limits.maxConcurrentSessions})`,
        usage: this.buildUsage(rec, sessionCount),
      };
    }
    return {
      allowed: true,
      reason: null,
      usage: this.buildUsage(rec, sessionCount),
    };
  }

  consumeQuota(agentId: string, tokens: number, requests: number = 1): ConsumeResult {
    if (tokens < 0 || requests < 0) {
      const rec = this.getOrCreateRecord(agentId);
      this.ensurePeriod(rec);
      return {
        consumed: false,
        reason: 'Negative consumption not allowed',
        usage: this.buildUsage(rec),
      };
    }
    if (!Number.isFinite(tokens) || !Number.isFinite(requests)) {
      const rec = this.getOrCreateRecord(agentId);
      this.ensurePeriod(rec);
      return {
        consumed: false,
        reason: 'Non-finite consumption not allowed',
        usage: this.buildUsage(rec),
      };
    }
    const check = this.checkQuota(agentId);
    if (!check.allowed) {
      return { consumed: false, reason: check.reason, usage: check.usage };
    }
    const rec = this.getOrCreateRecord(agentId);
    this.ensurePeriod(rec);
    const limits = this.getLimits(rec.tier)!;
    const newRequests = rec.requestsUsed + requests;
    const newTokens = rec.tokensUsed + tokens;
    if (newRequests > limits.maxRequestsPerMonth) {
      return {
        consumed: false,
        reason: `Consuming ${requests} request(s) would exceed monthly cap (${rec.requestsUsed}/${limits.maxRequestsPerMonth})`,
        usage: this.buildUsage(rec),
      };
    }
    if (newTokens > limits.maxTokensPerMonth) {
      return {
        consumed: false,
        reason: `Consuming ${tokens} token(s) would exceed monthly cap (${rec.tokensUsed}/${limits.maxTokensPerMonth})`,
        usage: this.buildUsage(rec),
      };
    }
    rec.requestsUsed = newRequests;
    rec.tokensUsed = newTokens;
    const sessions = this.sessions.get(agentId);
    const sessionCount = sessions ? sessions.size : 0;
    return { consumed: true, reason: null, usage: this.buildUsage(rec, sessionCount) };
  }

  resetQuota(agentId: string): void {
    const rec = this.usage.get(agentId);
    if (rec) {
      rec.requestsUsed = 0;
      rec.tokensUsed = 0;
      rec.periodStart = this.periodStart();
    }
  }

  getUsage(agentId: string): QuotaUsage {
    const rec = this.getOrCreateRecord(agentId);
    this.ensurePeriod(rec);
    const sessions = this.sessions.get(agentId);
    const sessionCount = sessions ? sessions.size : 0;
    return this.buildUsage(rec, sessionCount);
  }

  private buildUsage(rec: UsageRecord, sessionCount?: number): QuotaUsage {
    const limits = this.getLimits(rec.tier);
    const periodEnd = new Date(rec.periodStart);
    periodEnd.setMonth(periodEnd.getMonth() + 1);
    periodEnd.setDate(0);
    return {
      agentId: rec.agentId,
      tier: rec.tier,
      requestsUsed: rec.requestsUsed,
      tokensUsed: rec.tokensUsed,
      periodStart: new Date(rec.periodStart).toISOString(),
      periodEnd: periodEnd.toISOString(),
      concurrentSessions: sessionCount ?? 0,
      maxConcurrentSessions: limits?.maxConcurrentSessions ?? 0,
    };
  }

  getTiers(): QuotaTier[] {
    return [...this.tiers.entries()].map(([name, limits]) => ({ name, limits: { ...limits } }));
  }

  updateTier(name: string, limits: Partial<QuotaLimit>): QuotaTier {
    const existing = this.tiers.get(name);
    if (existing) {
      Object.assign(existing, limits);
      return { name, limits: { ...existing } };
    }
    const merged: QuotaLimit = {
      maxRequestsPerMonth: limits.maxRequestsPerMonth ?? 1000,
      maxTokensPerMonth: limits.maxTokensPerMonth ?? 50000,
      maxConcurrentSessions: limits.maxConcurrentSessions ?? 2,
    };
    this.tiers.set(name, merged);
    return { name, limits: { ...merged } };
  }

  removeTier(name: string): boolean {
    if (name === 'free' || name === 'pro' || name === 'enterprise') return false;
    return this.tiers.delete(name);
  }

  registerSession(agentId: string, sessionId: string): boolean {
    const rec = this.getOrCreateRecord(agentId);
    this.ensurePeriod(rec);
    const limits = this.getLimits(rec.tier);
    if (!limits) return false;
    let agentSessions = this.sessions.get(agentId);
    if (!agentSessions) {
      agentSessions = new Map();
      this.sessions.set(agentId, agentSessions);
    }
    if (limits.maxConcurrentSessions < Infinity && agentSessions.size >= limits.maxConcurrentSessions) {
      return false;
    }
    if (agentSessions.has(sessionId)) return true;
    agentSessions.set(sessionId, { sessionId, agentId, startedAt: new Date(this.now()).toISOString() });
    return true;
  }

  unregisterSession(agentId: string, sessionId: string): boolean {
    const agentSessions = this.sessions.get(agentId);
    if (!agentSessions) return false;
    return agentSessions.delete(sessionId);
  }

  getActiveSessionCount(agentId: string): number {
    const agentSessions = this.sessions.get(agentId);
    return agentSessions ? agentSessions.size : 0;
  }

  getStats(): QuotaStats {
    let activeSessionsTotal = 0;
    for (const s of this.sessions.values()) {
      activeSessionsTotal += s.size;
    }
    return {
      totalAgents: this.usage.size,
      totalTiers: this.tiers.size,
      activeSessionsTotal,
      usageRecords: this.usage.size,
    };
  }

  health(): QuotaHealth {
    return {
      status: this.tiers.size > 0 ? 'healthy' : 'degraded',
      totalAgents: this.usage.size,
      totalTiers: this.tiers.size,
      defaultTier: this.config.defaultTier,
    };
  }

  exportData(): { config: QuotaConfig; tiers: QuotaTier[]; usage: [string, UsageRecord][] } {
    return {
      config: { ...this.config },
      tiers: this.getTiers(),
      usage: [...this.usage.entries()].map(([k, v]) => [k, { ...v }]),
    };
  }

  importData(data: { config?: QuotaConfig; tiers?: QuotaTier[]; usage?: [string, UsageRecord][] }): number {
    if (data.config) this.config = { ...data.config };
    if (data.tiers) {
      this.tiers.clear();
      for (const t of data.tiers) {
        this.tiers.set(t.name, { ...t.limits });
      }
    }
    if (data.usage) {
      for (const [k, v] of data.usage) {
        this.usage.set(k, { ...v });
      }
    }
    return (data.tiers?.length ?? 0) + (data.usage?.length ?? 0);
  }
}

export const quotaEngine = new QuotaEngine();
