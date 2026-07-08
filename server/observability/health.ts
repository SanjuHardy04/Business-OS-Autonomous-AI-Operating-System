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

  const entries = Object.entries(SUBSYSTEM_PATHS);

  for (const [name, path] of entries) {
    const health = await pingSubsystem(name, path, timeoutMs);
    results[name] = health;
    totalLatencyMs += health.latencyMs;
    if (health.status === 'degraded') degradedCount++;
    if (health.status === 'down') downCount++;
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
