import { observabilityConfig } from './config';
import { logger } from './logger';
import { trackRequest } from './metrics';

export type SubsystemStatus = 'healthy' | 'degraded' | 'down' | 'unknown';

export interface SubsystemHealth {
  status: SubsystemStatus;
  latencyMs: number;
  reason?: string;
}

export interface AggregateHealth {
  status: 'healthy' | 'degraded' | 'down';
  uptime: string;
  subsystems: Record<string, SubsystemHealth>;
  totalLatencyMs: number;
  lastFullCheck: string;
  circuitBreakers: number;
}

const SUBSYSTEM_PATHS: Record<string, string> = {
  memory: '/api/memory/health',
  events: '/api/events/health',
  policy: '/api/policy/health',
  priority: '/api/priority/health',
  trust: '/api/trust/health',
  governance: '/api/governance/health',
  accountability: '/api/accountability/health',
  knowledge: '/api/knowledge/health',
  hallucination: '/api/hallucination/health',
  sandbox: '/api/sandbox/health',
  lab: '/api/lab/health',
  sops: '/api/sops/health',
  connections: '/api/connections/health',
  dashboard: '/api/dashboard/summary',
  approval: '/api/approval-system/health',
  backup: '/api/config/backup/health',
  cost: '/api/ai-cost/savings',
  analytics: '/api/analytics/health',
};

const BASE_URL = `http://localhost:${process.env.PORT || 3001}`;

const serverStartTime = Date.now();

const CONCURRENCY_LIMIT = 5;
const CIRCUIT_BREAKER_THRESHOLD = 3;
const CIRCUIT_BREAKER_COOLDOWN_MS = 30_000;

interface CircuitBreakerState {
  failures: number;
  lastFailure: number;
  cooldownUntil: number;
}

const circuitBreakers = new Map<string, CircuitBreakerState>();

export function resetCircuitBreakers(): void {
  circuitBreakers.clear();
}

export function getCircuitBreakerStatus(): { openCount: number; states: Record<string, { failures: number; cooldownRemainingMs: number }> } {
  const now = Date.now();
  const openCount = Array.from(circuitBreakers.values()).filter(cb => cb.cooldownUntil > now).length;
  const states: Record<string, { failures: number; cooldownRemainingMs: number }> = {};
  for (const [name, cb] of circuitBreakers.entries()) {
    states[name] = {
      failures: cb.failures,
      cooldownRemainingMs: Math.max(0, cb.cooldownUntil - now),
    };
  }
  return { openCount, states };
}

function getUptime(): string {
  const uptimeMs = Date.now() - serverStartTime;
  const seconds = Math.floor(uptimeMs / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours % 24 > 0) parts.push(`${hours % 24}h`);
  if (minutes % 60 > 0) parts.push(`${minutes % 60}m`);
  if (seconds % 60 > 0 || parts.length === 0) parts.push(`${seconds % 60}s`);
  return parts.join(' ');
}

async function pingSubsystem(name: string, path: string, timeoutMs: number): Promise<SubsystemHealth> {
  const cb = circuitBreakers.get(name);
  const now = Date.now();
  if (cb && cb.failures >= CIRCUIT_BREAKER_THRESHOLD && cb.cooldownUntil > now) {
    return { status: 'down', latencyMs: 0, reason: 'circuit open' };
  }
  if (cb && cb.failures >= CIRCUIT_BREAKER_THRESHOLD && cb.cooldownUntil <= now) {
    circuitBreakers.delete(name);
  }

  const start = Date.now();
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    const response = await fetch(`${BASE_URL}${path}`, {
      signal: controller.signal,
    });
    clearTimeout(timeout);

    const latencyMs = Date.now() - start;
    trackRequest('health', latencyMs);

    circuitBreakers.delete(name);

    if (response.ok) {
      return { status: 'healthy', latencyMs };
    }

    const body = await response.json().catch(() => ({}));
    const statusField = (body as any)?.status;
    if (statusField === 'degraded' || statusField === 'unhealthy') {
      return { status: 'degraded', latencyMs, reason: (body as any)?.issues?.join(', ') || statusField };
    }

    return { status: 'degraded', latencyMs, reason: `HTTP ${response.status}` };
  } catch (e: any) {
    const latencyMs = Date.now() - start;

    const existing = circuitBreakers.get(name) || { failures: 0, lastFailure: 0, cooldownUntil: 0 };
    existing.failures++;
    existing.lastFailure = Date.now();
    if (existing.failures >= CIRCUIT_BREAKER_THRESHOLD) {
      existing.cooldownUntil = Date.now() + CIRCUIT_BREAKER_COOLDOWN_MS;
    }
    circuitBreakers.set(name, existing);

    if (e?.name === 'AbortError') {
      return { status: 'down', latencyMs, reason: 'timeout' };
    }
    return { status: 'down', latencyMs, reason: e?.message || 'unreachable' };
  }
}

export async function checkAllSubsystems(): Promise<AggregateHealth> {
  const timeoutMs = observabilityConfig.HEALTH_CHECK_TIMEOUT_MS;
  const results: Record<string, SubsystemHealth> = {};
  let totalLatencyMs = 0;
  let degradedCount = 0;
  let downCount = 0;
  const openCBs = Array.from(circuitBreakers.values()).filter(cb => cb.cooldownUntil > Date.now()).length;

  const entries = Object.entries(SUBSYSTEM_PATHS);

  for (let i = 0; i < entries.length; i += CONCURRENCY_LIMIT) {
    const batch = entries.slice(i, i + CONCURRENCY_LIMIT);
    const batchResults = await Promise.all(
      batch.map(([name, path]) => pingSubsystem(name, path, timeoutMs))
    );
    for (let j = 0; j < batch.length; j++) {
      const name = batch[j][0];
      const health = batchResults[j];
      results[name] = health;
      totalLatencyMs += health.latencyMs;
      if (health.status === 'degraded') degradedCount++;
      if (health.status === 'down') downCount++;
    }
  }

  let aggregateStatus: AggregateHealth['status'] = 'healthy';
  if (downCount > 0 || degradedCount >= 3) {
    aggregateStatus = 'down';
  } else if (degradedCount > 0) {
    aggregateStatus = 'degraded';
  }

  return {
    status: aggregateStatus,
    uptime: getUptime(),
    subsystems: results,
    totalLatencyMs,
    lastFullCheck: new Date().toISOString(),
    circuitBreakers: openCBs,
  };
}

export async function checkSingleSubsystem(name: string): Promise<SubsystemHealth | null> {
  const path = SUBSYSTEM_PATHS[name];
  if (!path) return null;
  return pingSubsystem(name, path, observabilityConfig.HEALTH_CHECK_TIMEOUT_MS);
}

export function getAvailableSubsystems(): string[] {
  return Object.keys(SUBSYSTEM_PATHS);
}
