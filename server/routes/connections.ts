import { Hono } from 'hono';
import { z } from 'zod';
import {
  getConnection, setConnection, deleteConnection,
  listConnections, getConnectionResult, getHealth, isConfigured,
  integrityCheck, getOpLog,
} from '../connections/store';
import { pollNow, getSchedulerStats } from '../connections/scheduler';
import { CONNECTION_TYPES, CONNECTION_META } from '../connections/types';
import type { ConnectionType, ConnectionConfig } from '../connections/types';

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

function err(code: string, message: string, details?: unknown) {
  return { error: message, code, details };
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

app.post('/:type/retry', async (c) => {
  const type = c.req.param('type') as ConnectionType;
  if (!CONNECTION_TYPES.includes(type)) return c.json(err('UNKNOWN_TYPE', 'Unknown connection type', { type }), 400);
  try {
    await pollNow();
    const result = getConnectionResult(type);
    return c.json({ ok: true, type, status: result?.status || 'pending', error: result?.error, lastSync: result?.lastSync });
  } catch (e: any) {
    return c.json(err('POLL_ERROR', e?.message || 'Poll failed'), 500);
  }
});

app.get('/:type', (c) => {
  const type = c.req.param('type') as ConnectionType;
  if (!CONNECTION_TYPES.includes(type)) return c.json(err('UNKNOWN_TYPE', 'Unknown connection type', { type }), 400);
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
});

app.post('/:type', async (c) => {
  const type = c.req.param('type') as ConnectionType;
  if (!CONNECTION_TYPES.includes(type)) return c.json(err('UNKNOWN_TYPE', 'Unknown connection type', { type }), 400);
  try {
    const raw = await c.req.json();
    const bodyStr = JSON.stringify(raw);
    if (bodyStr.length > MAX_BODY_BYTES) {
      return c.json(err('BODY_TOO_LARGE', `Request body too large (${bodyStr.length} bytes, max ${MAX_BODY_BYTES})`), 413);
    }
    const sanitized = sanitizeBody(raw);
    const config = { type, ...sanitized, enabled: sanitized.enabled !== false } as ConnectionConfig;
    const ok = await setConnection(config);
    if (!ok) return c.json(err('STORE_ERROR', 'Failed to save connection — store not initialized'), 500);
    await pollNow();
    const result = getConnectionResult(type);
    return c.json({ ok: true, type, status: result?.status || 'pending', error: result?.error, lastSync: result?.lastSync });
  } catch (e: any) {
    if (e instanceof SyntaxError) {
      return c.json(err('INVALID_JSON', 'Request body is not valid JSON'), 400);
    }
    return c.json(err('REQUEST_ERROR', e?.message || 'Invalid request'), 400);
  }
});

app.delete('/:type', async (c) => {
  const type = c.req.param('type') as ConnectionType;
  if (!CONNECTION_TYPES.includes(type)) return c.json(err('UNKNOWN_TYPE', 'Unknown connection type', { type }), 400);
  const ok = await deleteConnection(type);
  return c.json({ ok, type });
});

app.post('/poll', async (c) => {
  try {
    await pollNow();
    return c.json({ ok: true, message: 'Poll triggered' });
  } catch (e: any) {
    return c.json(err('POLL_ERROR', e?.message || 'Poll failed'), 500);
  }
});

app.get('/results/:type', (c) => {
  const type = c.req.param('type') as ConnectionType;
  if (!CONNECTION_TYPES.includes(type)) return c.json(err('UNKNOWN_TYPE', 'Unknown connection type', { type }), 400);
  const result = getConnectionResult(type);
  if (!result) return c.json({ type, status: 'pending', data: {} });
  return c.json(result);
});

export default app;
