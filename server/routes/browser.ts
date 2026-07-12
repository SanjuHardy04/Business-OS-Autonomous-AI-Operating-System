import { Hono } from 'hono';
import { createHandler, safeInt } from '../lib/BaseRouter';
import { z } from 'zod';
import { ApiError } from '../lib/ApiError';
import { initBrowserSystem, shutdownBrowserSystem, isBrowserEngineReady, getEngineStatus, getAllSessions, destroySession, destroyAllSessions, getActiveSessionCount } from '../browser';
import { getBrowserConfig } from '../browser/config';
import { logger } from '../observability/logger';

const router = new Hono();

router.get('/status', createHandler(async (c) => {
  const config = getBrowserConfig();
  const engine = getEngineStatus();
  const sessions = getAllSessions();

  return c.json({
    enabled: config.enabled,
    engineReady: engine.ready,
    engineInitAttempted: engine.initAttempted,
    engineError: engine.error,
    activeSessions: getActiveSessionCount(),
    sessions: sessions.map(s => ({
      id: s.id,
      status: s.status,
      url: s.url,
      title: s.title,
      actionCount: s.actionCount,
      createdAt: s.createdAt,
      lastUsedAt: s.lastUsedAt,
      error: s.error,
    })),
    config: {
      maxConcurrentSessions: config.maxConcurrentSessions,
      actionsPerSessionCap: config.actionsPerSessionCap,
      sessionIdleTimeoutMs: config.sessionIdleTimeoutMs,
      headless: config.headless,
      viewport: `${config.viewportWidth}x${config.viewportHeight}`,
    },
  });
}));

router.post('/init', createHandler(async (c) => {
  if (isBrowserEngineReady()) {
    return c.json({ message: 'Browser engine already initialized', ready: true });
  }

  const ready = await initBrowserSystem();
  return c.json({
    message: ready ? 'Browser engine initialized' : 'Browser engine init attempted but failed',
    ready,
  });
}));

router.post('/shutdown', createHandler(async (c) => {
  await shutdownBrowserSystem();
  return c.json({ message: 'Browser engine shut down' });
}));

router.get('/sessions', createHandler(async (c) => {
  const sessions = getAllSessions().map(s => ({
    id: s.id,
    status: s.status,
    url: s.url,
    title: s.title,
    actionCount: s.actionCount,
    createdAt: s.createdAt,
    lastUsedAt: s.lastUsedAt,
    error: s.error,
  }));

  return c.json({
    count: sessions.length,
    maxConcurrent: getBrowserConfig().maxConcurrentSessions,
    sessions,
  });
}));

const destroySessionSchema = z.object({
  sessionId: z.string().min(1, 'sessionId is required'),
});

router.post('/sessions/destroy', createHandler(async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !body.sessionId) {
    throw ApiError.badRequest('sessionId is required');
  }
  const { sessionId } = destroySessionSchema.parse(body);

  try {
    await destroySession(sessionId);
    return c.json({ message: `Session ${sessionId} destroyed` });
  } catch (err: any) {
    throw ApiError.notFound(`Session ${sessionId} not found`);
  }
}));

router.post('/sessions/destroy-all', createHandler(async (c) => {
  await destroyAllSessions();
  return c.json({ message: 'All sessions destroyed' });
}));

export default router;
