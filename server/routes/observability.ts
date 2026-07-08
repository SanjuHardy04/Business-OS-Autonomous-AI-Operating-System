import { Hono, Context } from 'hono';
import { z } from 'zod';
import { logger, readLogLines, readCostLines, getLogStats, logCostAttribution } from '../observability/logger';
import { classifyError, ERROR_TAXONOMY } from '../observability/error-classifier';
import { fireAlert, acknowledgeAlert, getActiveAlerts, getAlertHistory, getAlertStats } from '../observability/alerts';
import { checkAllSubsystems, checkSingleSubsystem, getAvailableSubsystems } from '../observability/health';
import { getSubsystemMetrics, getAllMetrics, getAggregatedHealth, getPrometheusMetrics, trackRequest } from '../observability/metrics';
import { getAgentMetrics, getAgentMetricsRegistry, resetAgentMetrics } from '../observability/agent-metrics';
import { observabilityConfig } from '../observability/config';
import { querySpans, getTrace, listTraces, getTraceStatus, getTraceConfig, updateTraceConfig } from '../observability/tracing';
import { SpanQuerySchema } from '../observability/types';
import { watch } from 'fs';
import { join } from 'path';
import { homedir } from 'os';

const LOG_DIR = observabilityConfig.LOG_DIR || join(homedir(), '.business-os', 'logs');

const OBSERVABILITY_API_KEY = process.env.OBSERVABILITY_API_KEY || null;
const CONFIG_WRITE_ENABLED = process.env.OBSERVABILITY_CONFIG_WRITE !== 'false';

// ----- Structured error response helper -----
interface ErrorPayload {
  status: 'error';
  error: string;
  code: string;
  details?: unknown;
  timestamp: string;
}

function errorResponse(error: string, details?: unknown, code = 'BAD_REQUEST'): ErrorPayload {
  return {
    status: 'error' as const,
    error,
    code,
    ...(details !== undefined ? { details } : {}),
    timestamp: new Date().toISOString(),
  };
}

// ----- Auth guard -----
function requireObsAuth(c: Context): boolean {
  if (c.get('isFounder')) return true;
  if (OBSERVABILITY_API_KEY && c.req.header('X-Observability-Key') === OBSERVABILITY_API_KEY) return true;
  return !OBSERVABILITY_API_KEY;
}

function authGuard(c: Context): boolean {
  if (requireObsAuth(c)) return true;
  return false;
}

// ----- Rate limiter -----
interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const rateLimitMap = new Map<string, RateLimitEntry>();
const RATE_LIMIT_WINDOW_MS = 60_000;

function checkRateLimit(key: string, maxRequests: number): { allowed: boolean } {
  const now = Date.now();
  const entry = rateLimitMap.get(key);
  if (!entry || entry.resetAt <= now) {
    rateLimitMap.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { allowed: true };
  }
  if (entry.count >= maxRequests) {
    return { allowed: false };
  }
  entry.count++;
  return { allowed: true };
}

function rateLimitGuard(c: Context, maxRequests: number): boolean {
  const ip = c.req.header('x-forwarded-for') || c.req.header('x-real-ip') || 'unknown';
  const route = c.req.path;
  const key = `${ip}:${route}`;
  return checkRateLimit(key, maxRequests).allowed;
}

const app = new Hono();

// Apply auth + rate limit to all routes
app.use('/*', async (c, next) => {
  if (!authGuard(c)) {
    return c.json(errorResponse('Unauthorized — provide X-Observability-Key or authenticate via fortress', null, 'UNAUTHORIZED'), 401);
  }
  await next();
});

app.get('/health', async (c) => {
  const trackStart = Date.now();
  try {
    const health = await checkAllSubsystems();
    const logStats = getLogStats();
    const alertStats = getAlertStats();
    const aggMetrics = getAggregatedHealth();

    trackRequest('observability', Date.now() - trackStart);

    return c.json({
      status: health.status,
      uptime: health.uptime,
      subsystems: health.subsystems,
      totalLatencyMs: health.totalLatencyMs,
      lastFullCheck: health.lastFullCheck,
      circuitBreakers: health.circuitBreakers,
      logs: {
        totalEntries: logStats.totalEntries,
        fileSizeBytes: logStats.fileSizeBytes,
      },
      alerts: alertStats,
      metrics: aggMetrics,
    });
  } catch (e: any) {
    trackRequest('observability', Date.now() - trackStart, true);
    return c.json(errorResponse(e.message, null, 'HEALTH_CHECK_FAILED'), 500);
  }
});

app.get('/health/:subsystem', async (c) => {
  const name = c.req.param('subsystem');
  const subsystems = getAvailableSubsystems();

  if (!subsystems.includes(name)) {
    return c.json(errorResponse(`Unknown subsystem '${name}'. Available: ${subsystems.join(', ')}`, null, 'UNKNOWN_SUBSYSTEM'), 404);
  }

  const trackStart = Date.now();
  const health = await checkSingleSubsystem(name);
  trackRequest('observability', Date.now() - trackStart);

  return c.json({ subsystem: name, ...health });
});

const LogQuerySchema = z.object({
  level: z.string().optional(),
  module: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(1000).default(200),
  offset: z.coerce.number().int().min(0).default(0),
});

app.get('/logs', async (c) => {
  const trackStart = Date.now();
  const query = LogQuerySchema.safeParse({
    level: c.req.query('level'),
    module: c.req.query('module'),
    limit: c.req.query('limit'),
    offset: c.req.query('offset'),
  });

  if (!query.success) {
    trackRequest('observability', Date.now() - trackStart, true);
    return c.json(errorResponse('Invalid query', query.error.issues, 'INVALID_QUERY'), 400);
  }

  const logs = readLogLines(query.data.level, query.data.module, query.data.limit, query.data.offset);
  const stats = getLogStats();
  trackRequest('observability', Date.now() - trackStart);

  return c.json({
    logs,
    count: logs.length,
    totalAvailable: stats.totalEntries,
    level: query.data.level || 'ALL',
    module: query.data.module || null,
  });
});

const CostQuerySchema = z.object({
  agentId: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(1000).default(200),
});

app.get('/costs', async (c) => {
  const trackStart = Date.now();
  const query = CostQuerySchema.safeParse({
    agentId: c.req.query('agentId'),
    limit: c.req.query('limit'),
  });

  if (!query.success) {
    trackRequest('observability', Date.now() - trackStart, true);
    return c.json(errorResponse('Invalid query', query.error.issues, 'INVALID_QUERY'), 400);
  }

  const costs = readCostLines(query.data.agentId, query.data.limit);
  trackRequest('observability', Date.now() - trackStart);

  return c.json({ costs, count: costs.length, agentId: query.data.agentId || null });
});

const CostWriteSchema = z.object({
  decisionId: z.string().min(1),
  agentId: z.string().min(1),
  model: z.string().min(1),
  tokensIn: z.number().int().min(0),
  tokensOut: z.number().int().min(0),
  cost: z.number().min(0),
  traceId: z.string().optional(),
});

app.post('/costs', async (c) => {
  const trackStart = Date.now();

  if (!rateLimitGuard(c, 60)) {
    trackRequest('observability', Date.now() - trackStart, true);
    return c.json(errorResponse('Rate limit exceeded — max 60 requests/minute', null, 'RATE_LIMITED'), 429);
  }

  const body = await c.req.json().catch(() => ({}));
  const parsed = CostWriteSchema.safeParse(body);

  if (!parsed.success) {
    trackRequest('observability', Date.now() - trackStart, true);
    return c.json(errorResponse('Invalid cost data', parsed.error.issues, 'INVALID_COST_DATA'), 400);
  }

  const { decisionId, agentId, model, tokensIn, tokensOut, cost, traceId } = parsed.data;
  logCostAttribution(decisionId, agentId, model, tokensIn, tokensOut, cost, traceId);
  trackRequest('observability', Date.now() - trackStart);

  return c.json({ success: true, cost });
});

app.get('/metrics', async (c) => {
  const trackStart = Date.now();

  if (c.req.header('accept')?.includes('text/plain')) {
    const subsystemProm = getPrometheusMetrics();
    let agentProm = '';

    if (observabilityConfig.METRICS_ENABLE_AGENT_METRICS) {
      agentProm = await getAgentMetrics();
    }

    trackRequest('observability', Date.now() - trackStart);
    return c.text([subsystemProm, agentProm].filter(Boolean).join('\n'), 200, {
      'Content-Type': 'text/plain; charset=utf-8',
    });
  }

  if (c.req.query('format') === 'prometheus') {
    const subsystemProm = getPrometheusMetrics();
    let agentProm = '';
    if (observabilityConfig.METRICS_ENABLE_AGENT_METRICS) {
      agentProm = await getAgentMetrics();
    }
    trackRequest('observability', Date.now() - trackStart);
    return c.text([subsystemProm, agentProm].filter(Boolean).join('\n'), 200, {
      'Content-Type': 'text/plain; charset=utf-8',
    });
  }

  const subsystem = c.req.query('subsystem');
  let metrics: Record<string, unknown>;

  if (subsystem) {
    const m = getSubsystemMetrics(subsystem);
    if (!m) {
      trackRequest('observability', Date.now() - trackStart);
      return c.json(errorResponse(`Unknown subsystem '${subsystem}'`, null, 'UNKNOWN_SUBSYSTEM'), 404);
    }
    metrics = { [subsystem]: m };
  } else {
    metrics = getAllMetrics();
  }

  const agg = getAggregatedHealth();
  trackRequest('observability', Date.now() - trackStart);

  return c.json({
    metrics,
    agentMetrics: observabilityConfig.METRICS_ENABLE_AGENT_METRICS ? {} : undefined,
    aggregated: agg,
    subsystemCount: agg.subsystems,
  });
});

if (observabilityConfig.METRICS_ENABLE_AGENT_METRICS) {
  app.get('/metrics/agents', async (c) => {
    const trackStart = Date.now();
    const agentMetrics = await getAgentMetrics();
    trackRequest('observability', Date.now() - trackStart);
    return c.text(agentMetrics, 200, {
      'Content-Type': getAgentMetricsRegistry().contentType,
    });
  });

  app.post('/metrics/agents/reset', async (c) => {
    const trackStart = Date.now();
    resetAgentMetrics();
    trackRequest('observability', Date.now() - trackStart);
    return c.json({ success: true, message: 'Agent metrics reset' });
  });
}

app.get('/alerts', async (c) => {
  const trackStart = Date.now();
  const severity = c.req.query('severity') as 'critical' | 'warning' | 'info' | undefined;
  const includeAcknowledged = c.req.query('all') === 'true';

  let alerts;
  if (includeAcknowledged) {
    alerts = getAlertHistory(500, severity);
  } else {
    alerts = getActiveAlerts(severity);
  }

  const stats = getAlertStats();
  trackRequest('observability', Date.now() - trackStart);

  return c.json({ alerts, count: alerts.length, stats, includeAcknowledged });
});

app.post('/alerts/:id/acknowledge', async (c) => {
  const trackStart = Date.now();
  const id = c.req.param('id');
  const success = acknowledgeAlert(id);
  trackRequest('observability', Date.now() - trackStart);

  if (!success) {
    return c.json(errorResponse(`Alert '${id}' not found`, null, 'ALERT_NOT_FOUND'), 404);
  }
  return c.json({ success: true, alertId: id });
});

// Tracing endpoints — W3C trace context, span query, trace detail, engine status
app.get('/traces', async (c) => {
  const trackStart = Date.now();
  const status = c.req.query('status');
  const serviceName = c.req.query('serviceName');
  const minDurationMs = c.req.query('minDurationMs');
  const limit = c.req.query('limit');
  const offset = c.req.query('offset');

  const result = listTraces({
    status: status as any || undefined,
    serviceName: serviceName || undefined,
    minDurationMs: minDurationMs ? Number(minDurationMs) : undefined,
    limit: limit ? Number(limit) : undefined,
    offset: offset ? Number(offset) : undefined,
  });

  trackRequest('observability', Date.now() - trackStart);
  return c.json(result);
});

app.get('/traces/spans', async (c) => {
  const trackStart = Date.now();
  const raw: Record<string, string> = {};
  for (const [k, v] of Object.entries(c.req.queries())) {
    raw[k] = Array.isArray(v) ? v[0] : v;
  }

  const parsed = SpanQuerySchema.safeParse(raw);
  if (!parsed.success) {
    trackRequest('observability', Date.now() - trackStart, true);
    return c.json(errorResponse('Invalid span query', parsed.error.issues, 'INVALID_SPAN_QUERY'), 400);
  }

  const result = querySpans(parsed.data);
  trackRequest('observability', Date.now() - trackStart);
  return c.json(result);
});

app.get('/traces/config', async (c) => {
  return c.json({ config: getTraceConfig() });
});

app.post('/traces/config', async (c) => {
  const trackStart = Date.now();

  if (!CONFIG_WRITE_ENABLED) {
    trackRequest('observability', Date.now() - trackStart, true);
    return c.json(errorResponse('Config write is disabled via OBSERVABILITY_CONFIG_WRITE env var', null, 'CONFIG_WRITE_DISABLED'), 403);
  }

  if (!rateLimitGuard(c, 20)) {
    trackRequest('observability', Date.now() - trackStart, true);
    return c.json(errorResponse('Rate limit exceeded — max 20 requests/minute', null, 'RATE_LIMITED'), 429);
  }

  const body = await c.req.json().catch(() => ({}));
  if (typeof body !== 'object' || body === null) {
    trackRequest('observability', Date.now() - trackStart, true);
    return c.json(errorResponse('Invalid config body', null, 'INVALID_CONFIG_BODY'), 400);
  }
  const config = updateTraceConfig(body);
  trackRequest('observability', Date.now() - trackStart);
  return c.json({ config });
});

app.get('/traces/status', async (c) => {
  return c.json({ status: getTraceStatus() });
});

app.get('/traces/:traceId', async (c) => {
  const trackStart = Date.now();
  const traceId = c.req.param('traceId');

  if (traceId.length < 1 || traceId.length > 64) {
    trackRequest('observability', Date.now() - trackStart, true);
    return c.json(errorResponse('Invalid trace ID format', null, 'INVALID_TRACE_ID'), 400);
  }

  const result = getTrace(traceId);
  trackRequest('observability', Date.now() - trackStart);

  if (!result.trace) {
    const legacyTraceId = traceId.startsWith('trace_') ? traceId : `trace_${traceId.slice(-16)}`;
    const logs = readLogLines(undefined, undefined, 500, 0).filter(l => l.traceId === legacyTraceId);
    const costs = readCostLines(undefined, 500).filter(l => l.traceId === legacyTraceId);
    const alerts = getAlertHistory(500).filter(a => a.traceId === legacyTraceId);

    return c.json({
      traceId: legacyTraceId,
      logs: logs.length,
      costs: costs.length,
      alerts: alerts.length,
      entries: {
        logs: logs.slice(0, 100),
        costs: costs.slice(0, 50),
        alerts: alerts.slice(0, 20),
      },
      totalEntries: logs.length + costs.length + alerts.length,
      source: 'legacy',
    });
  }

  return c.json(result);
});

app.get('/errors/types', async (c) => {
  return c.json({ taxonomy: ERROR_TAXONOMY });
});

app.post('/errors/classify', async (c) => {
  const trackStart = Date.now();

  if (!rateLimitGuard(c, 120)) {
    trackRequest('observability', Date.now() - trackStart, true);
    return c.json(errorResponse('Rate limit exceeded — max 120 requests/minute', null, 'RATE_LIMITED'), 429);
  }

  const body = await c.req.json().catch(() => ({}));
  const { error: errorInput, module = 'api', traceId, ...extra } = body as Record<string, unknown>;

  if (errorInput === undefined) {
    trackRequest('observability', Date.now() - trackStart, true);
    return c.json(errorResponse('Missing required field: error', null, 'MISSING_ERROR'), 400);
  }

  const classified = classifyError(errorInput, module as string, traceId as string | undefined, extra);
  trackRequest('observability', Date.now() - trackStart);

  return c.json({ classified });
});

// SSE — real-time log streaming for dashboards
app.get('/logs/stream', (c) => {
  const trackStart = Date.now();
  const levelFilter = c.req.query('level') as string | undefined;

  const headers = new Headers({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });

  const stream = new ReadableStream({
    start(controller) {
      const dateStr = new Date().toISOString().slice(0, 10);
      const logPath = join(LOG_DIR, `${dateStr}.jsonl`);

      let filePos = 0;
      try {
        const { statSync, openSync, readSync, closeSync } = require('fs');
        const st = statSync(logPath);
        filePos = st.size;
      } catch { /* new file */ }

      const sendEvent = (event: string, data: unknown) => {
        const line = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
        try { controller.enqueue(new TextEncoder().encode(line)); } catch { /* client disconnected */ }
      };

      let running = true;
      const watcher = watch(logPath, (eventType) => {
        if (!running || eventType !== 'change') return;
        try {
          const { statSync, openSync, readSync, closeSync } = require('fs');
          const st = statSync(logPath);
          if (st.size <= filePos) return;
          const size = st.size - filePos;
          const buf = Buffer.alloc(size);
          const fd = openSync(logPath, 'r');
          readSync(fd, buf, 0, size, filePos);
          closeSync(fd);
          filePos = st.size;
          const text = buf.toString('utf-8');
          for (const line of text.split('\n').filter(Boolean)) {
            try {
              const entry = JSON.parse(line);
              if (levelFilter && levelFilter !== 'ALL' && entry.l !== levelFilter) continue;
              sendEvent('log', entry);
            } catch { /* skip corrupt */ }
          }
        } catch { /* ignore */ }
      });

      sendEvent('connected', { levelFilter: levelFilter || 'ALL' });
      trackRequest('observability', Date.now() - trackStart);

      c.req.raw.signal.addEventListener('abort', () => {
        running = false;
        watcher.close();
      });
    },
  });

  return c.newResponse(stream, { headers });
});

export default app;
