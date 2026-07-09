import { Hono } from 'hono';
import {
  getConnection, setConnection, deleteConnection,
  listConnections, getConnectionResult, getHealth, isConfigured,
  integrityCheck, getOpLog,
} from '../connections/store';
import { pollNow, getSchedulerStats } from '../connections/scheduler';
import { CONNECTION_TYPES, CONNECTION_META } from '../connections/types';
import type { ConnectionType, ConnectionConfig } from '../connections/types';
import { createHandler } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';

const app = new Hono();

const MAX_BODY_BYTES = 100 * 1024;

function sanitizeValue(v: unknown): unknown {
  if (typeof v === 'string') return v.trim().replace(/\0/g, '');
  return v;
}

function sanitizeBody(body: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(body)) {
    out[key] = sanitizeValue(value);
  }
  return out;
}

app.get('/', (c) => {
  const connections = listConnections();
  const meta = CONNECTION_META;
  return c.json({ connections, meta, total: CONNECTION_TYPES.length });
});

app.get('/health', (c) => {
  const health = getHealth();
  const scheduler = getSchedulerStats();
  return c.json({ ...health, scheduler: { status: scheduler.status, uptime: scheduler.uptime, lastCycleMs: scheduler.lastCycleMs, cycleCount: scheduler.cycleCount } });
});

app.get('/stats', (c) => {
  const scheduler = getSchedulerStats();
  const configured = CONNECTION_TYPES.filter(t => isConfigured(t));
  const perConnection = configured.map(type => {
    const result = getConnectionResult(type);
    return { type, lastSync: result?.lastSync || null, status: result?.status || 'disabled', latencyMs: result?.latencyMs || null, error: result?.error || null };
  });
  return c.json({
    scheduler: { status: scheduler.status, uptime: scheduler.uptime, cycleCount: scheduler.cycleCount, lastCycleMs: scheduler.lastCycleMs, lastCycleTime: scheduler.lastCycleTime, perConnectionStats: scheduler.perConnection },
    store: { configured: configured.length, total: CONNECTION_TYPES.length },
    perConnection,
  });
});

app.get('/integrity', (c) => {
  const result = integrityCheck();
  return c.json(result);
});

app.get('/oplog', (c) => {
  return c.json({ ops: getOpLog() });
});

app.post('/:type/retry', createHandler(async (c) => {
  const type = c.req.param('type') as ConnectionType;
  if (!CONNECTION_TYPES.includes(type)) throw ApiError.badRequest('Unknown connection type');
  try {
    await pollNow();
    const result = getConnectionResult(type);
    return c.json({ ok: true, type, status: result?.status || 'pending', error: result?.error, lastSync: result?.lastSync });
  } catch (e: any) {
    throw ApiError.internal(e?.message || 'Poll failed');
  }
}));

app.get('/:type', createHandler((c) => {
  const type = c.req.param('type') as ConnectionType;
  if (!CONNECTION_TYPES.includes(type)) throw ApiError.badRequest('Unknown connection type');
  const config = getConnection(type);
  const result = getConnectionResult(type);
  const configured = isConfigured(type);
  return c.json({
    type,
    configured,
    config: config ? { ...config, token: undefined, apiKey: undefined, accessToken: undefined, developerToken: undefined, apiToken: undefined, secret: undefined } : null,
    result,
    meta: CONNECTION_META[type],
  });
}));

app.post('/:type', createHandler(async (c) => {
  const type = c.req.param('type') as ConnectionType;
  if (!CONNECTION_TYPES.includes(type)) throw ApiError.badRequest('Unknown connection type');
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw ApiError.badRequest('Request body is not valid JSON');
  }
  const bodyStr = JSON.stringify(raw);
  if (bodyStr.length > MAX_BODY_BYTES) {
    throw new ApiError(413, 'BODY_TOO_LARGE', `Request body too large (${bodyStr.length} bytes, max ${MAX_BODY_BYTES})`);
  }
  const sanitized = sanitizeBody(raw as Record<string, unknown>);
  const config = { type, ...sanitized, enabled: sanitized.enabled !== false } as ConnectionConfig;
  const ok = await setConnection(config);
  if (!ok) throw ApiError.internal('Failed to save connection — store not initialized');
  await pollNow();
  const result = getConnectionResult(type);
  return c.json({ ok: true, type, status: result?.status || 'pending', error: result?.error, lastSync: result?.lastSync });
}));

app.delete('/:type', createHandler(async (c) => {
  const type = c.req.param('type') as ConnectionType;
  if (!CONNECTION_TYPES.includes(type)) throw ApiError.badRequest('Unknown connection type');
  const ok = await deleteConnection(type);
  return c.json({ ok, type });
}));

app.post('/poll', createHandler(async (c) => {
  try {
    await pollNow();
    return c.json({ ok: true, message: 'Poll triggered' });
  } catch (e: any) {
    throw ApiError.internal(e?.message || 'Poll failed');
  }
}));

app.get('/results/:type', createHandler((c) => {
  const type = c.req.param('type') as ConnectionType;
  if (!CONNECTION_TYPES.includes(type)) throw ApiError.badRequest('Unknown connection type');
  const result = getConnectionResult(type);
  if (!result) return c.json({ type, status: 'pending', data: {} });
  return c.json(result);
}));

export default app;
