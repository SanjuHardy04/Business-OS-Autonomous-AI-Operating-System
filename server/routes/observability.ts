import { Hono, Context } from 'hono';
import { z } from 'zod';
import { createHandler } from '../lib/BaseRouter';
import { logger, readLogLines, readCostLines, getLogStats, logCostAttribution } from '../observability/logger';
import { classifyError, ERROR_TAXONOMY } from '../observability/error-classifier';
import { fireAlert, acknowledgeAlert, getActiveAlerts, getAlertHistory, getAlertStats } from '../observability/alerts';
import { checkAllSubsystems, checkSingleSubsystem, getAvailableSubsystems } from '../observability/health';
import { getSubsystemMetrics, getAllMetrics, getAggregatedHealth, getPrometheusMetrics, trackRequest } from '../observability/metrics';
import { getAgentMetrics, getAgentMetricsRegistry, resetAgentMetrics } from '../observability/agent-metrics';
import { observabilityConfig } from '../observability/config';
import { querySpans, getTrace, listTraces, getTraceStatus, getTraceConfig, updateTraceConfig } from '../observability/tracing';
import { SpanQuerySchema } from '../observability/types';
import { watch, statSync, openSync, readSync, closeSync } from 'fs';
import { join } from 'path';
import { getSubDir } from '../config';
import { searchIndex } from '../observability/log-index';
import { filterEntry, matchesSample, LogStreamBuffer } from '../observability/log-stream';
import { getGlobalAggregator, getGlobalSchemaRegistry, collectResourceSample, getExemplars, getExemplarStats, createAlertRule, updateAlertRule, deleteAlertRule, getAlertRule, getAlertRules, evaluateAlertRules, getPrometheusStatus, getOtelMetricsStatus, getResourceMonitorRunning, isAlertRuleEngineRunning, getCombinedMetrics } from '../observability/index';
import type { AlertRuleInput, AlertRuleEvalResult } from '../observability/index';

const LOG_DIR = observabilityConfig.LOG_DIR || getSubDir('logs');

const OBSERVABILITY_API_KEY = process.env.OBSERVABILITY_API_KEY || null;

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

app.get('/health', createHandler(async (c) => {
  const trackStart = Date.now();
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
}));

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

  if (process.env.OBSERVABILITY_CONFIG_WRITE === 'false') {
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

// ----- Centralized Logging (System #91) routes -----
const SearchQuerySchema = z.object({
  level: z.string().optional(),
  module: z.string().optional(),
  query: z.string().optional(),
  traceId: z.string().optional(),
  days: z.coerce.number().int().min(0).max(365).optional(),
  limit: z.coerce.number().int().min(1).max(1000).default(200),
  offset: z.coerce.number().int().min(0).default(0),
});

app.get('/logs/search', async (c) => {
  const query = SearchQuerySchema.safeParse({
    level: c.req.query('level'),
    module: c.req.query('module'),
    query: c.req.query('query'),
    traceId: c.req.query('traceId'),
    days: c.req.query('days'),
    limit: c.req.query('limit'),
    offset: c.req.query('offset'),
  });

  if (!query.success) {
    return c.json(errorResponse('Invalid search query', query.error.issues, 'INVALID_SEARCH_QUERY'), 400);
  }

  const result = searchIndex(query.data);
  return c.json(result);
});

app.get('/logs/schemas', async (c) => {
  const registry = getGlobalSchemaRegistry();
  if (!registry) return c.json(errorResponse('Schema registry not initialized', null, 'NOT_INITIALIZED'), 503);

  const modules = registry.listSchemas();
  const schemas: Record<string, unknown> = {};
  for (const mod of modules) {
    schemas[mod] = registry.getSchemaObject(mod);
  }
  return c.json({ schemas, modules, count: modules.length });
});

const RegisterSchemaBody = z.object({
  module: z.string().min(1).max(100),
});

app.post('/logs/schemas', async (c) => {
  const registry = getGlobalSchemaRegistry();
  if (!registry) return c.json(errorResponse('Schema registry not initialized', null, 'NOT_INITIALIZED'), 503);

  const body = await c.req.json().catch(() => ({}));
  const parsed = RegisterSchemaBody.safeParse(body);
  if (!parsed.success) {
    return c.json(errorResponse('Invalid schema registration', parsed.error.issues, 'INVALID_SCHEMA_BODY'), 400);
  }
  if (!body.schema || typeof body.schema !== 'object') {
    return c.json(errorResponse('Missing schema definition', null, 'MISSING_SCHEMA'), 400);
  }

  try {
    const schema = require('zod').z.object(body.schema);
    registry.register(parsed.data.module, schema);
    registry.saveToDisk();
    return c.json({ success: true, module: parsed.data.module });
  } catch {
    return c.json(errorResponse('Invalid Zod schema definition', null, 'INVALID_SCHEMA'), 400);
  }
});

app.get('/logs/stats', async (c) => {
  const aggregator = getGlobalAggregator();
  if (!aggregator) return c.json(errorResponse('Aggregator not initialized', null, 'NOT_INITIALIZED'), 503);

  const window = c.req.query('window') as string | undefined;
  const module = c.req.query('module');
  const level = c.req.query('level');

  if (window || module || level) {
    const result = aggregator.getAggregation({
      window: (window as any) || 'all',
      module: module || undefined,
      level: level || undefined,
    });
    return c.json(result);
  }

  const stats = aggregator.getAggregationStats();
  return c.json(stats);
});

app.get('/logs/stream/v2', (c) => {
  const levelFilter = c.req.query('level') as string | undefined;
  const moduleFilter = c.req.query('module') as string | undefined;
  const queryFilter = c.req.query('query') as string | undefined;
  const sampleRate = c.req.query('sampleRate') ? Number(c.req.query('sampleRate')) : 1;

  const streamFilter = { level: levelFilter, module: moduleFilter, query: queryFilter };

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
        const st = statSync(logPath);
        filePos = st.size;
      } catch { /* new file */ }

      const buffer = new LogStreamBuffer({ batchSize: 10, batchIntervalMs: 500 });
      buffer.onFlush = (entries) => {
        for (const entry of entries) {
          const line = `event: log\ndata: ${JSON.stringify(entry)}\n\n`;
          try { controller.enqueue(new TextEncoder().encode(line)); } catch { /* client disconnected */ }
        }
      };

      const sendEvent = (event: string, data: unknown) => {
        const line = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
        try { controller.enqueue(new TextEncoder().encode(line)); } catch { /* client disconnected */ }
      };

      let running = true;
      const watcher = watch(logPath, (eventType) => {
        if (!running || eventType !== 'change') return;
        try {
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
              if (!filterEntry(entry, streamFilter)) continue;
              if (!matchesSample(entry, sampleRate)) continue;
              buffer.add(entry);
            } catch { /* skip corrupt */ }
          }
        } catch { /* ignore */ }
      });

      sendEvent('connected', { levelFilter: levelFilter || 'ALL', moduleFilter: moduleFilter || null, sampleRate });
      c.req.raw.signal.addEventListener('abort', () => {
        running = false;
        watcher.close();
        buffer.destroy();
      });
    },
  });

  return c.newResponse(stream, { headers });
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

// ----- Resource Monitoring -----
app.get('/resources', async (c) => {
  const trackStart = Date.now();
  const sample = collectResourceSample();
  trackRequest('observability', Date.now() - trackStart);
  return c.json({
    sample,
    monitorRunning: getResourceMonitorRunning(),
  });
});

// ----- Exemplars -----
const ExemplarQuerySchema = z.object({
  metricName: z.string().optional(),
  since: z.coerce.number().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

app.get('/exemplars', async (c) => {
  const trackStart = Date.now();
  const query = ExemplarQuerySchema.safeParse({
    metricName: c.req.query('metricName') || undefined,
    since: c.req.query('since') ? Number(c.req.query('since')) : undefined,
    limit: c.req.query('limit') ? Number(c.req.query('limit')) : undefined,
  });

  if (!query.success) {
    trackRequest('observability', Date.now() - trackStart, true);
    return c.json(errorResponse('Invalid exemplar query', query.error.issues, 'INVALID_EXEMPLAR_QUERY'), 400);
  }

  const exemplars = getExemplars(query.data);
  const stats = getExemplarStats();
  trackRequest('observability', Date.now() - trackStart);

  return c.json({ exemplars, count: exemplars.length, stats });
});

// ----- Alert Rules -----
const CreateAlertRuleSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().min(1).max(1000),
  condition: z.string().min(1).max(500),
  severity: z.enum(['critical', 'warning', 'info']),
  intervalMs: z.number().int().min(1000).max(86400000),
  enabled: z.boolean().optional(),
  actions: z.array(z.string()).optional(),
});

const UpdateAlertRuleSchema = CreateAlertRuleSchema.partial();

app.get('/alert-rules', async (c) => {
  const trackStart = Date.now();
  const rules = getAlertRules();
  trackRequest('observability', Date.now() - trackStart);
  return c.json({ rules, count: rules.length, engineRunning: isAlertRuleEngineRunning() });
});

app.post('/alert-rules', async (c) => {
  const trackStart = Date.now();

  if (!rateLimitGuard(c, 30)) {
    trackRequest('observability', Date.now() - trackStart, true);
    return c.json(errorResponse('Rate limit exceeded — max 30 requests/minute', null, 'RATE_LIMITED'), 429);
  }

  const body = await c.req.json().catch(() => ({}));
  const parsed = CreateAlertRuleSchema.safeParse(body);

  if (!parsed.success) {
    trackRequest('observability', Date.now() - trackStart, true);
    return c.json(errorResponse('Invalid alert rule', parsed.error.issues, 'INVALID_ALERT_RULE'), 400);
  }

  const rule = createAlertRule(parsed.data);
  trackRequest('observability', Date.now() - trackStart);
  return c.json({ success: true, rule }, 201);
});

app.get('/alert-rules/:id', async (c) => {
  const trackStart = Date.now();
  const id = c.req.param('id');
  const rule = getAlertRule(id);

  if (!rule) {
    trackRequest('observability', Date.now() - trackStart, true);
    return c.json(errorResponse(`Alert rule '${id}' not found`, null, 'RULE_NOT_FOUND'), 404);
  }

  trackRequest('observability', Date.now() - trackStart);
  return c.json({ rule });
});

app.put('/alert-rules/:id', async (c) => {
  const trackStart = Date.now();

  if (!rateLimitGuard(c, 30)) {
    trackRequest('observability', Date.now() - trackStart, true);
    return c.json(errorResponse('Rate limit exceeded — max 30 requests/minute', null, 'RATE_LIMITED'), 429);
  }

  const id = c.req.param('id');
  const body = await c.req.json().catch(() => ({}));
  const parsed = UpdateAlertRuleSchema.safeParse(body);

  if (!parsed.success) {
    trackRequest('observability', Date.now() - trackStart, true);
    return c.json(errorResponse('Invalid alert rule update', parsed.error.issues, 'INVALID_ALERT_RULE_UPDATE'), 400);
  }

  const rule = updateAlertRule(id, parsed.data);
  if (!rule) {
    trackRequest('observability', Date.now() - trackStart, true);
    return c.json(errorResponse(`Alert rule '${id}' not found`, null, 'RULE_NOT_FOUND'), 404);
  }

  trackRequest('observability', Date.now() - trackStart);
  return c.json({ success: true, rule });
});

app.delete('/alert-rules/:id', async (c) => {
  const trackStart = Date.now();
  const id = c.req.param('id');
  const deleted = deleteAlertRule(id);

  if (!deleted) {
    trackRequest('observability', Date.now() - trackStart, true);
    return c.json(errorResponse(`Alert rule '${id}' not found`, null, 'RULE_NOT_FOUND'), 404);
  }

  trackRequest('observability', Date.now() - trackStart);
  return c.json({ success: true, ruleId: id });
});

app.post('/alert-rules/evaluate', async (c) => {
  const trackStart = Date.now();

  if (!rateLimitGuard(c, 10)) {
    trackRequest('observability', Date.now() - trackStart, true);
    return c.json(errorResponse('Rate limit exceeded — max 10 requests/minute', null, 'RATE_LIMITED'), 429);
  }

  const body = await c.req.json().catch(() => ({}));
  const evalContext = body && typeof body === 'object' ? body : {};
  const results = evaluateAlertRules(evalContext as Record<string, number>);
  trackRequest('observability', Date.now() - trackStart);

  return c.json({ results, fired: results.filter(r => r.fired).length });
});

// ----- Observability Subsystem Status -----
app.get('/status', async (c) => {
  const trackStart = Date.now();
  const promStatus = getPrometheusStatus();
  const otelMetricsStatus = getOtelMetricsStatus();
  const resMonitorRunning = getResourceMonitorRunning();
  const alertEngineRunning = isAlertRuleEngineRunning();

  const subsystemStatus: Record<string, { enabled: boolean; running: boolean; details?: unknown }> = {
    prometheus: {
      enabled: observabilityConfig.METRICS_PROMETHEUS,
      running: promStatus.running,
      details: promStatus,
    },
    resourceMonitor: {
      enabled: observabilityConfig.METRICS_ENABLE_RESOURCE_MONITOR,
      running: resMonitorRunning,
      details: { intervalMs: observabilityConfig.METRICS_RESOURCE_INTERVAL_MS },
    },
    otelMetrics: {
      enabled: observabilityConfig.OTEL_ENABLED && observabilityConfig.OTEL_METRICS_ENABLED,
      running: otelMetricsStatus.running,
      details: otelMetricsStatus,
    },
    alertRules: {
      enabled: observabilityConfig.METRICS_ENABLE_ALERT_RULES,
      running: alertEngineRunning,
      details: { evalIntervalMs: observabilityConfig.ALERT_RULES_EVAL_INTERVAL_MS, rulesCount: getAlertRules().length },
    },
  };

  trackRequest('observability', Date.now() - trackStart);
  return c.json({ status: subsystemStatus });
});

export default app;
