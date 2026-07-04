import { getEnabledConnections, setConnectionResult } from './store';
import { readAuraDashboard } from './aura';
import { readGitHub } from './github';
import { readVercel } from './vercel';
import { readMeta } from './meta';
import { readGoogleAds } from './google-ads';
import { readResend } from './resend';
import { readZendesk } from './zendesk';
import { readSearchConsole } from './search-console';
import type { ConnectionType, ConnectionResult } from './types';

const POLL_INTERVAL_MS = 30000;
const MAX_CYCLE_MS = 60000;
const LOG_PREFIX = '[CONN-SCHEDULER]';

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
    try { console.warn(`${LOG_PREFIX} ${type}: Circuit breaker opened — 5 consecutive failures, skipping for 5 minutes`); } catch {}
  }

  if (s.currentBackoffMs < POLL_INTERVAL_MS) {
    s.currentBackoffMs = s.currentBackoffMs === 0 ? POLL_INTERVAL_MS : s.currentBackoffMs * 2;
  }
  if (s.currentBackoffMs > 300000) s.currentBackoffMs = 300000;
}

function isCircuitOpen(type: string): boolean {
  const s = getStats(type);
  if (!s.circuitBreakerUntil) return false;
  if (Date.now() >= s.circuitBreakerUntil) {
    s.circuitBreakerUntil = null;
    try { console.log(`${LOG_PREFIX} ${type}: Circuit breaker reset — retrying connection`); } catch {}
    return false;
  }
  return true;
}

async function pollOnce() {
  if (isRunning) {
    try { console.warn(`${LOG_PREFIX} Skipping — previous cycle still in progress`); } catch {}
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
      try { console.log(`${LOG_PREFIX} [${cycleId}] Cycle starting: ${enabled.length} active, ${skipped.length} skipped (circuit open) — ${skipped.join(', ')}`); } catch {}
    }

    const results = await Promise.allSettled(
      enabled.map(async (type) => {
        const reader = readers[type];
        if (!reader) return;
        const tStart = Date.now();
        try {
          const result = await reader();
          const latency = Date.now() - tStart;
          result.latencyMs = latency;
          setConnectionResult(type, result);
          if (result.status === 'error') {
            recordFailure(type, latency, result.error || 'Unknown error');
            try { console.error(`${LOG_PREFIX} [${cycleId}] ${type}: ❌ ${result.error} (${latency}ms)`); } catch {}
          } else {
            recordSuccess(type, latency);
            try { console.log(`${LOG_PREFIX} [${cycleId}] ${type}: ✅ OK (${latency}ms)`); } catch {}
          }
        } catch (e: any) {
          const latency = Date.now() - tStart;
          const errMsg = e?.message || 'Unknown error';
          const result: ConnectionResult = {
            type, status: 'error', error: errMsg, data: {}, latencyMs: latency,
          };
          setConnectionResult(type, result);
          recordFailure(type, latency, errMsg);
          try { console.error(`${LOG_PREFIX} [${cycleId}] ${type}: ❌ ${errMsg} (${latency}ms)`); } catch {}
        }
      })
    );

    const totalMs = Date.now() - startTotal;
    if (totalMs > MAX_CYCLE_MS) {
      try { console.warn(`${LOG_PREFIX} [${cycleId}] Cycle took ${totalMs}ms — exceeded ${MAX_CYCLE_MS}ms threshold`); } catch {}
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
      try { console.log(`${LOG_PREFIX} [${cycleId}] Cycle #${cycleCount} complete: ${success} ok, ${fail} fail, ${totalMs}ms`); } catch {}
    }
  } finally {
    isRunning = false;
  }
}

export function startConnectionScheduler() {
  if (intervalId) return;
  startTime = Date.now();
  isShuttingDown = false;
  pollOnce().catch(() => {});
  try { console.log(`${LOG_PREFIX} Started (${POLL_INTERVAL_MS / 1000}s interval)`); } catch {}
  intervalId = setInterval(() => {
    pollOnce().catch(() => {});
  }, POLL_INTERVAL_MS);
}

export async function stopConnectionScheduler(): Promise<void> {
  isShuttingDown = true;
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
  }
  if (isRunning) {
    try { console.log(`${LOG_PREFIX} Waiting for in-flight cycle to finish...`); } catch {}
    const waitStart = Date.now();
    while (isRunning && Date.now() - waitStart < 10000) {
      await new Promise(r => setTimeout(r, 100));
    }
  }
  try { console.log(`${LOG_PREFIX} Stopped`); } catch {}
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
