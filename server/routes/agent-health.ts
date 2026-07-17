import { Hono } from 'hono';
import { agentHealthMonitor } from '../agents/advanced/health-score';
import { agentQueue } from '../agents/queue';
import { agentPerformanceAnalytics } from '../agents/advanced/analytics';

const app = new Hono();

app.get('/stream', (c) => {
  const headers = new Headers({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });

  const stream = new ReadableStream({
    start(controller) {
      const sendEvent = (event: string, data: unknown) => {
        const line = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
        try { controller.enqueue(new TextEncoder().encode(line)); } catch { }
      };

      let running = true;
      let pollTimer: ReturnType<typeof setInterval> | null = null;

      const emitSnapshot = () => {
        try {
          const scores = agentHealthMonitor.getScores();
          const stats = agentHealthMonitor.getStats();
          const alerts = agentHealthMonitor.getAlerts(20);
          const queueStats = agentQueue.stats();
          const metrics = agentPerformanceAnalytics.getAllMetrics();

          sendEvent('health-snapshot', { scores, stats, queueStats, metrics, alerts, timestamp: new Date().toISOString() });
        } catch (err) {
          sendEvent('error', { message: (err as Error)?.message || 'Health poll failed' });
        }
      };

      sendEvent('connected', { timestamp: new Date().toISOString() });
      emitSnapshot();
      pollTimer = setInterval(emitSnapshot, 2000);

      c.req.raw.signal.addEventListener('abort', () => {
        running = false;
        if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
      });
    },
  });

  return c.newResponse(stream, { headers });
});

app.get('/', (c) => {
  const scores = agentHealthMonitor.getScores();
  const limit = c.req.query('limit') ? parseInt(c.req.query('limit')!, 10) : undefined;
  const status = c.req.query('status');
  let result = scores;
  if (status && ['healthy', 'degraded', 'critical'].includes(status)) {
    result = scores.filter(s => s.status === status);
  }
  if (limit && limit > 0) {
    result = result.slice(0, limit);
  }
  return c.json(result);
});

app.get('/stats', (c) => {
  return c.json(agentHealthMonitor.getStats());
});

app.get('/alerts', (c) => {
  const limit = c.req.query('limit') ? parseInt(c.req.query('limit')!, 10) : undefined;
  return c.json(agentHealthMonitor.getAlerts(limit));
});

app.get('/:agentId', (c) => {
  const score = agentHealthMonitor.getScore(c.req.param('agentId'));
  if (!score) return c.json({ error: 'Agent not found' }, 404);
  return c.json(score);
});

app.post('/record', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !body.agentId) return c.json({ error: 'agentId is required' }, 400);
  const record = agentHealthMonitor.recordRun(
    body.agentId,
    body.success ?? true,
    body.latencyMs ?? 0,
    body.cost ?? 0,
  );
  return c.json({ score: record.score, totalRuns: record.totalRuns });
});

app.post('/:agentId/replace', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !body.backupAgentId) return c.json({ error: 'backupAgentId is required' }, 400);
  const result = agentHealthMonitor.replaceAgent(c.req.param('agentId'), body.backupAgentId);
  return c.json(result);
});

app.post('/:agentId/check-replace', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !body.backupAgentId) return c.json({ error: 'backupAgentId is required' }, 400);
  const result = agentHealthMonitor.checkAndReplace(c.req.param('agentId'), body.backupAgentId);
  if (!result) return c.json({ error: 'Agent not found' }, 404);
  return c.json(result);
});

app.post('/:agentId/reset', (c) => {
  const ok = agentHealthMonitor.resetAgent(c.req.param('agentId'));
  if (!ok) return c.json({ error: 'Agent not found' }, 404);
  return c.json({ success: true });
});

app.delete('/:agentId', (c) => {
  const ok = agentHealthMonitor.removeAgent(c.req.param('agentId'));
  if (!ok) return c.json({ error: 'Agent not found' }, 404);
  return c.json({ success: true });
});

export default app;
