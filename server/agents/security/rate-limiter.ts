export interface RateLimitConfig {
  maxRequests: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
  limit: number;
}

export interface RateLimiterStats {
  activeAgents: number;
  totalRequestsTracked: number;
  groups: number;
  defaultConfig: RateLimitConfig;
}

const DEFAULT_CONFIG: RateLimitConfig = { maxRequests: 60, windowMs: 60000 };

export class RateLimiter {
  private agents = new Map<string, number[]>();
  private groups = new Map<string, Set<string>>();
  private overrides = new Map<string, RateLimitConfig>();
  private defaultConfig: RateLimitConfig;
  private totalRequests = 0;

  constructor(config?: Partial<RateLimitConfig>) {
    this.defaultConfig = { ...DEFAULT_CONFIG, ...config };
  }

  private getConfig(agentId: string): RateLimitConfig {
    return this.overrides.get(agentId) || this.defaultConfig;
  }

  private getTimestamps(agentId: string): number[] {
    let timestamps = this.agents.get(agentId);
    if (!timestamps) {
      timestamps = [];
      this.agents.set(agentId, timestamps);
    }
    return timestamps;
  }

  private prune(agentId: string): void {
    const now = Date.now();
    const config = this.getConfig(agentId);
    const cutoff = now - config.windowMs;
    const timestamps = this.getTimestamps(agentId);
    while (timestamps.length > 0 && timestamps[0] <= cutoff) {
      timestamps.shift();
    }
  }

  allow(agentId: string): RateLimitResult {
    const config = this.getConfig(agentId);
    const groupIds = this.findGroups(agentId);

    if (groupIds.length > 0) {
      const gid = groupIds[0];
      this.prune(gid);
      const groupTimestamps = this.getTimestamps(gid);
      if (groupTimestamps.length >= config.maxRequests) {
        const resetAt = groupTimestamps[0] + config.windowMs;
        return { allowed: false, remaining: 0, resetAt, limit: config.maxRequests };
      }
      groupTimestamps.push(Date.now());
      this.totalRequests++;
      const remaining = config.maxRequests - groupTimestamps.length;
      const resetAt = groupTimestamps[0] + config.windowMs;
      return { allowed: true, remaining, resetAt, limit: config.maxRequests };
    }

    this.prune(agentId);
    const timestamps = this.getTimestamps(agentId);
    if (timestamps.length >= config.maxRequests) {
      const remaining = 0;
      const resetAt = timestamps[0] + config.windowMs;
      return { allowed: false, remaining, resetAt, limit: config.maxRequests };
    }

    timestamps.push(Date.now());
    this.totalRequests++;
    const remaining = config.maxRequests - timestamps.length;
    const resetAt = timestamps[0] ? timestamps[0] + config.windowMs : Date.now() + config.windowMs;
    return { allowed: true, remaining, resetAt, limit: config.maxRequests };
  }

  check(agentId: string): RateLimitResult {
    const config = this.getConfig(agentId);
    const groupIds = this.findGroups(agentId);

    if (groupIds.length > 0) {
      const gid = groupIds[0];
      this.prune(gid);
      const groupTimestamps = this.getTimestamps(gid);
      if (groupTimestamps.length >= config.maxRequests) {
        const resetAt = groupTimestamps[0] + config.windowMs;
        return { allowed: false, remaining: 0, resetAt, limit: config.maxRequests };
      }
      const remaining = config.maxRequests - groupTimestamps.length;
      const resetAt = groupTimestamps.length > 0 ? groupTimestamps[0] + config.windowMs : Date.now() + config.windowMs;
      return { allowed: true, remaining, resetAt, limit: config.maxRequests };
    }

    this.prune(agentId);
    const timestamps = this.getTimestamps(agentId);

    if (timestamps.length >= config.maxRequests) {
      const resetAt = timestamps[0] + config.windowMs;
      return { allowed: false, remaining: 0, resetAt, limit: config.maxRequests };
    }

    const remaining = config.maxRequests - timestamps.length;
    const resetAt = timestamps.length > 0
      ? timestamps[0] + config.windowMs
      : Date.now() + config.windowMs;
    return { allowed: true, remaining, resetAt, limit: config.maxRequests };
  }

  getRemaining(agentId: string): number {
    return this.check(agentId).remaining;
  }

  getResetTime(agentId: string): number {
    return this.check(agentId).resetAt;
  }

  setLimit(agentId: string, config: RateLimitConfig): void {
    this.overrides.set(agentId, { ...config });
  }

  removeLimit(agentId: string): boolean {
    return this.overrides.delete(agentId);
  }

  reset(agentId: string): void {
    this.agents.delete(agentId);
    for (const [, members] of this.groups) {
      members.delete(agentId);
    }
  }

  createGroup(groupId: string, memberIds?: string[]): void {
    const members = new Set<string>();
    if (memberIds) {
      for (const id of memberIds) members.add(id);
    }
    this.groups.set(groupId, members);
  }

  deleteGroup(groupId: string): boolean {
    return this.groups.delete(groupId);
  }

  addToGroup(groupId: string, agentId: string): boolean {
    const group = this.groups.get(groupId);
    if (!group) return false;
    group.add(agentId);
    return true;
  }

  removeFromGroup(groupId: string, agentId: string): boolean {
    const group = this.groups.get(groupId);
    if (!group) return false;
    return group.delete(agentId);
  }

  getGroupMembers(groupId: string): string[] {
    const group = this.groups.get(groupId);
    return group ? [...group] : [];
  }

  getGroupIds(agentId: string): string[] {
    return this.findGroups(agentId);
  }

  private findGroups(agentId: string): string[] {
    const result: string[] = [];
    for (const [gid, members] of this.groups) {
      if (members.has(agentId)) result.push(gid);
    }
    return result;
  }

  pruneAll(): number {
    let pruned = 0;
    const now = Date.now();
    for (const [agentId, timestamps] of this.agents) {
      const config = this.getConfig(agentId);
      const cutoff = now - config.windowMs;
      const before = timestamps.length;
      while (timestamps.length > 0 && timestamps[0] <= cutoff) timestamps.shift();
      if (timestamps.length === 0) {
        this.agents.delete(agentId);
      }
      pruned += before - timestamps.length;
    }
    for (const [groupId, members] of this.groups) {
      const config = this.getConfig(groupId);
      const timestamps = this.agents.get(groupId);
      if (timestamps) {
        const cutoff = now - config.windowMs;
        const before = timestamps.length;
        while (timestamps.length > 0 && timestamps[0] <= cutoff) timestamps.shift();
        if (timestamps.length === 0) this.agents.delete(groupId);
        pruned += before - timestamps.length;
      }
    }
    return pruned;
  }

  clearAll(): void {
    this.agents.clear();
    this.groups.clear();
    this.totalRequests = 0;
  }

  getStats(): RateLimiterStats {
    return {
      activeAgents: this.agents.size,
      totalRequestsTracked: this.totalRequests,
      groups: this.groups.size,
      defaultConfig: { ...this.defaultConfig },
    };
  }

  getAgentTimestamps(agentId: string): number {
    this.prune(agentId);
    return this.getTimestamps(agentId).length;
  }
}
