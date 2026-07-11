import { getEnabledConnections, setConnectionResult } from './store';
import { readAuraDashboard } from './aura';
import { readGitHub } from './github';
import { readVercel } from './vercel';
import { readMeta } from './meta';
import { readGoogleAds } from './google-ads';
import { readResend } from './resend';
import { readZendesk } from './zendesk';
import { readSearchConsole } from './search-console';
import { logger } from '../observability/logger';
import type { ConnectionType, ConnectionResult } from './types';
import { FIVE_MINUTES_MS, MINUTE_MS } from '../constants';

const POLL_INTERVAL_MS = 30000;
const MAX_CYCLE_MS = MINUTE_MS;
const CONNECTION_TIMEOUT_MS = 30000;
const LOG_PREFIX = '[CONN-SCHEDULER]';

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout;
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    }),
  ]).finally(() => clearTimeout(timer!));
}

const readers: Record<string, () => Promise<ConnectionResult>> = {
  aura: readAuraDashboard,
  github: readGitHub,
  vercel: readVercel,
  meta: readMeta,
  'google-ads': readGoogleAds,
  resend: readResend,
  zendesk: readZendesk,
  'search-console': readSearchConsole,
};

interface PerConnectionStats {
  successCount: number;
  failCount: number;
  lastLatencyMs: number | null;
  avgLatencyMs: number | null;
  lastError: string | null;
  lastSuccessTime: string | null;
  lastErrorTime: string | null;
  consecutiveFailures: number;
  circuitBreakerUntil: number | null;
  currentBackoffMs: number;
}

interface SchedulerStats {
  status: 'running' | 'stopped' | 'starting';
  uptime: number;
  cycleCount: number;
  lastCycleMs: number | null;
  lastCycleTime: string | null;
  perConnection: Record<string, PerConnectionStats>;
}

let intervalId: ReturnType<typeof setInterval> | null = null;
let isRunning = false;
let startTime: number = 0;
let cycleCount: number = 0;
let lastCycleMs: number | null = null;
let lastCycleTime: string | null = null;
let isShuttingDown = false;

const perConnectionStats: Record<string, PerConnectionStats> = {};

function getStats(type: string): PerConnectionStats {
  if (!perConnectionStats[type]) {
    perConnectionStats[type] = {
      successCount: 0, failCount: 0, lastLatencyMs: null, avgLatencyMs: null,
      lastError: null, lastSuccessTime: null, lastErrorTime: null,
      consecutiveFailures: 0, circuitBreakerUntil: null, currentBackoffMs: 0,
    };
  }
  return perConnectionStats[type];
}

function recordSuccess(type: string, latencyMs: number) {
  const s = getStats(type);
  s.successCount++;
  s.lastLatencyMs = latencyMs;
  s.avgLatencyMs = s.avgLatencyMs
    ? Math.round(s.avgLatencyMs * 0.9 + latencyMs * 0.1)
    : latencyMs;
  s.lastSuccessTime = new Date().toISOString();
  s.consecutiveFailures = 0;
  s.circuitBreakerUntil = null;
  s.currentBackoffMs = 0;
  s.lastError = null;
}

function recordFailure(type: string, latencyMs: number, error: string) {
  const s = getStats(type);
  s.failCount++;
  s.lastLatencyMs = latencyMs;
  s.lastError = error;
  s.lastErrorTime = new Date().toISOString();
  s.consecutiveFailures++;

  if (s.consecutiveFailures >= 5 && !s.circuitBreakerUntil) {
    s.circuitBreakerUntil = Date.now() + 5 * 60 * 1000;
    logger.warn('CONN-SCHEDULER', `${type}: Circuit breaker opened — 5 consecutive failures, skipping for 5 minutes`);
  }

  if (s.currentBackoffMs < POLL_INTERVAL_MS) {
    s.currentBackoffMs = s.currentBackoffMs === 0 ? POLL_INTERVAL_MS : s.currentBackoffMs * 2;
  }
  if (s.currentBackoffMs > FIVE_MINUTES_MS) s.currentBackoffMs = FIVE_MINUTES_MS;
}

function isCircuitOpen(type: string): boolean {
  const s = getStats(type);
  if (!s.circuitBreakerUntil) return false;
  if (Date.now() >= s.circuitBreakerUntil) {
    s.circuitBreakerUntil = null;
    logger.info('CONN-SCHEDULER', `${type}: Circuit breaker reset — retrying connection`);
    return false;
  }
  return true;
}

async function pollOnce() {
  if (isRunning) {
    logger.warn('CONN-SCHEDULER', 'Skipping — previous cycle still in progress');
    return;
  }
  if (isShuttingDown) return;
  isRunning = true;
  const cycleId = `${Date.now()}`;
  const startTotal = Date.now();

  try {
    const allEnabled = getEnabledConnections();
    const enabled = allEnabled.filter(type => !isCircuitOpen(type));

    if (allEnabled.length === 0) {
      isRunning = false;
      return;
    }

    if (enabled.length < allEnabled.length) {
      const skipped = allEnabled.filter(t => !enabled.includes(t));
      logger.info('CONN-SCHEDULER', `[${cycleId}] Cycle starting: ${enabled.length} active, ${skipped.length} skipped (circuit open) — ${skipped.join(', ')}`);
    }

    const results = await Promise.allSettled(
      enabled.map(async (type) => {
        const reader = readers[type];
        if (!reader) return;
        const tStart = Date.now();
        try {
          const result = await withTimeout(reader(), CONNECTION_TIMEOUT_MS, type);
          const latency = Date.now() - tStart;
          result.latencyMs = latency;
          setConnectionResult(type, result);
          if (result.status === 'error') {
            recordFailure(type, latency, result.error || 'Unknown error');
            logger.error('CONN-SCHEDULER', `[${cycleId}] ${type}: ${result.error} (${latency}ms)`);
          } else {
            recordSuccess(type, latency);
            logger.info('CONN-SCHEDULER', `[${cycleId}] ${type}: OK (${latency}ms)`);
          }
        } catch (e: any) {
          const latency = Date.now() - tStart;
          const errMsg = e?.message || 'Unknown error';
          const result: ConnectionResult = {
            type, status: 'error', error: errMsg, data: {}, latencyMs: latency,
          };
          setConnectionResult(type, result);
          recordFailure(type, latency, errMsg);
          logger.error('CONN-SCHEDULER', `[${cycleId}] ${type}: ${errMsg} (${latency}ms)`);
        }
      })
    );

    const totalMs = Date.now() - startTotal;
    if (totalMs > MAX_CYCLE_MS) {
      logger.warn('CONN-SCHEDULER', `[${cycleId}] Cycle took ${totalMs}ms — exceeded ${MAX_CYCLE_MS}ms threshold`);
    }

    const success = enabled.filter(t => {
      const s = getStats(t);
      return s.lastError === null || s.lastSuccessTime && s.lastSuccessTime > (s.lastErrorTime || '0');
    }).length;

    const fail = enabled.length - success;
    cycleCount++;
    lastCycleMs = totalMs;
    lastCycleTime = new Date().toISOString();

    if (success > 0 || fail > 0) {
      logger.info('CONN-SCHEDULER', `[${cycleId}] Cycle #${cycleCount} complete: ${success} ok, ${fail} fail, ${totalMs}ms`);
    }
  } finally {
    isRunning = false;
  }
}

export function startConnectionScheduler() {
  if (intervalId) return;
  startTime = Date.now();
  isShuttingDown = false;
    pollOnce().catch(e => logger.error('[SCHED] Interval poll failed', (e as Error)?.message));
  logger.info('CONN-SCHEDULER', `Started (${POLL_INTERVAL_MS / 1000}s interval)`);
  intervalId = setInterval(() => {
  pollOnce().catch(e => logger.error('[SCHED] Initial poll failed', (e as Error)?.message));
  }, POLL_INTERVAL_MS);
}

export async function stopConnectionScheduler(): Promise<void> {
  isShuttingDown = true;
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
  }
  if (isRunning) {
    logger.info('CONN-SCHEDULER', 'Waiting for in-flight cycle to finish...');
    const waitStart = Date.now();
    while (isRunning && Date.now() - waitStart < 10000) {
      await new Promise(r => setTimeout(r, 100));
    }
  }
  logger.info('CONN-SCHEDULER', 'Stopped');
  isShuttingDown = false;
}

export async function pollNow() {
  await pollOnce();
}

export function getSchedulerStats(): SchedulerStats {
  return {
    status: intervalId ? (isRunning ? 'running' : 'running') : 'stopped',
    uptime: startTime ? Math.floor((Date.now() - startTime) / 1000) : 0,
    cycleCount,
    lastCycleMs,
    lastCycleTime,
    perConnection: { ...perConnectionStats },
  };
}
