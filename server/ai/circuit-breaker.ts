interface AgentRateState {
  count: number;
  windowStart: number;
  blocked: boolean;
  blockedUntil: number;
}

export interface CircuitBreakerConfig {
  maxRequestsPerMinute: number;
  blockDurationMs: number;
  cleanupIntervalMs: number;
}

const DEFAULT_CONFIG: CircuitBreakerConfig = {
  maxRequestsPerMinute: 50,
  blockDurationMs: 300_000,
  cleanupIntervalMs: 60_000,
};

let config: CircuitBreakerConfig = { ...DEFAULT_CONFIG };
const state = new Map<string, AgentRateState>();
let cleanupTimer: ReturnType<typeof setInterval> | null = null;

export function setCircuitBreakerConfig(cfg: Partial<CircuitBreakerConfig>) {
  config = { ...config, ...cfg };
}

function startCleanup() {
  if (cleanupTimer) return;
  cleanupTimer = setInterval(() => {
    const now = Date.now();
    const entries = Array.from(state.entries());
    for (const [agentId, s] of entries) {
      if (now - s.windowStart > config.blockDurationMs * 2) {
        state.delete(agentId);
      }
    }
  }, config.cleanupIntervalMs);
  if (typeof cleanupTimer === 'object' && cleanupTimer?.unref) {
    cleanupTimer.unref();
  }
}

function getWindow(agentId: string): AgentRateState {
  const now = Date.now();
  let s = state.get(agentId);
  if (!s || now - s.windowStart > 60_000) {
    s = { count: 0, windowStart: now, blocked: false, blockedUntil: 0 };
    state.set(agentId, s);
  }
  return s;
}

export function checkRateLimit(agentId: string): { allowed: boolean; reason?: string } {
  startCleanup();
  const s = getWindow(agentId);

  if (s.blocked) {
    const now = Date.now();
    if (now < s.blockedUntil) {
      const remaining = Math.ceil((s.blockedUntil - now) / 1000);
      return { allowed: false, reason: `Rate limited for ${remaining}s more` };
    }
    s.blocked = false;
  }

  return { allowed: true };
}

export function recordRequest(agentId: string): void {
  startCleanup();
  const s = getWindow(agentId);
  s.count++;

  if (s.count > config.maxRequestsPerMinute) {
    s.blocked = true;
    s.blockedUntil = Date.now() + config.blockDurationMs;
  }
}

export function getCircuitBreakerStats() {
  const now = Date.now();
  const entries = Array.from(state.entries()).map(([agentId, s]) => ({
    agentId,
    requestsThisMinute: now - s.windowStart > 60_000 ? 0 : s.count,
    blocked: s.blocked,
    blockedFor: s.blocked ? Math.max(0, s.blockedUntil - now) : 0,
  }));
  return {
    blocked: entries.filter(e => e.blocked).length,
    total: entries.length,
    agents: entries,
  };
}

export function resetCircuitBreaker(agentId?: string) {
  if (agentId) {
    state.delete(agentId);
  } else {
    state.clear();
  }
}
