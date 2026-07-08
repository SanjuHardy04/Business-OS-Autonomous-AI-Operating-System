import { Hono } from 'hono';
import { z } from 'zod';
import { logger, readLogLines, readCostLines, getLogStats, logCostAttribution } from '../observability/logger';
import { classifyError, ERROR_TAXONOMY } from '../observability/error-classifier';
import { fireAlert, acknowledgeAlert, getActiveAlerts, getAlertHistory, getAlertStats } from '../observability/alerts';
import { checkAllSubsystems, checkSingleSubsystem, getAvailableSubsystems } from '../observability/health';
import { getSubsystemMetrics, getAllMetrics, getAggregatedHealth, getPrometheusMetrics, trackRequest } from '../observability/metrics';
import { observabilityConfig } from '../observability/config';
import { watch } from 'fs';
import { join } from 'path';
import { homedir } from 'os';

const LOG_DIR = observabilityConfig.LOG_DIR || join(homedir(), '.business-os', 'logs');

const app = new Hono();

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
      logs: {
        totalEntries: logStats.totalEntries,
        fileSizeBytes: logStats.fileSizeBytes,
      },
      alerts: alertStats,
      metrics: aggMetrics,
    });
  } catch (e: any) {
    trackRequest('observability', Date.now() - trackStart, true);
    return c.json({ status: 'down', error: e.message }, 500);
  }
});

app.get('/health/:subsystem', async (c) => {
  const name = c.req.param('subsystem');
  const subsystems = getAvailableSubsystems();

  if (!subsystems.includes(name)) {
    return c.json({ error: `Unknown subsystem '${name}'. Available: ${subsystems.join(', ')}` }, 404);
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
    return c.json({ error: 'Invalid query', details: query.error.issues }, 400);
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
    return c.json({ error: 'Invalid query', details: query.error.issues }, 400);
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
  const body = await c.req.json().catch(() => ({}));
  const parsed = CostWriteSchema.safeParse(body);

  if (!parsed.success) {
    trackRequest('observability', Date.now() - trackStart, true);
    return c.json({ error: 'Invalid cost data', details: parsed.error.issues }, 400);
  }

  const { decisionId, agentId, model, tokensIn, tokensOut, cost, traceId } = parsed.data;
  logCostAttribution(decisionId, agentId, model, tokensIn, tokensOut, cost, traceId);
  trackRequest('observability', Date.now() - trackStart);

  return c.json({ success: true, cost });
});

app.get('/metrics', async (c) => {
  const trackStart = Date.now();

  if (observabilityConfig.METRICS_PROMETHEUS && c.req.header('accept')?.includes('text/plain')) {
    trackRequest('observability', Date.now() - trackStart);
    return c.text(getPrometheusMetrics(), 200, { 'Content-Type': 'text/plain; charset=utf-8' });
  }

  const subsystem = c.req.query('subsystem');
  let metrics: Record<string, unknown>;

  if (subsystem) {
    const m = getSubsystemMetrics(subsystem);
    if (!m) {
      trackRequest('observability', Date.now() - trackStart);
      return c.json({ error: `Unknown subsystem '${subsystem}'` }, 404);
    }
    metrics = { [subsystem]: m };
  } else {
    metrics = getAllMetrics();
  }

  const agg = getAggregatedHealth();
  trackRequest('observability', Date.now() - trackStart);

  return c.json({
    metrics,
    aggregated: agg,
    subsystemCount: agg.subsystems,
  });
});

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
    return c.json({ error: `Alert '${id}' not found` }, 404);
  }
  return c.json({ success: true, alertId: id });
});

app.get('/traces/:traceId', async (c) => {
  const trackStart = Date.now();
  const traceId = c.req.param('traceId');

  if (!traceId.startsWith('trace_')) {
    trackRequest('observability', Date.now() - trackStart, true);
    return c.json({ error: 'Invalid trace ID format' }, 400);
  }

  const logs = readLogLines(undefined, undefined, 500, 0).filter(l => l.traceId === traceId);
  const costs = readCostLines(undefined, 500).filter(l => l.traceId === traceId);
  const alerts = getAlertHistory(500).filter(a => a.traceId === traceId);

  trackRequest('observability', Date.now() - trackStart);

  return c.json({
    traceId,
    logs: logs.length,
    costs: costs.length,
    alerts: alerts.length,
    entries: {
      logs: logs.slice(0, 100),
      costs: costs.slice(0, 50),
      alerts: alerts.slice(0, 20),
    },
    totalEntries: logs.length + costs.length + alerts.length,
  });
});

app.get('/errors/types', async (c) => {
  return c.json({ taxonomy: ERROR_TAXONOMY });
});

app.post('/errors/classify', async (c) => {
  const trackStart = Date.now();
  const body = await c.req.json().catch(() => ({}));
  const { error: errorInput, module = 'api', traceId, ...extra } = body as Record<string, unknown>;

  if (errorInput === undefined) {
    trackRequest('observability', Date.now() - trackStart, true);
    return c.json({ error: 'Missing required field: error' }, 400);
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
