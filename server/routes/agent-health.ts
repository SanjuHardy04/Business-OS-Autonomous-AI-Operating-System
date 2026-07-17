import { Hono } from 'hono';
import { agentHealthMonitor } from '../agents/advanced/health-score';

const app = new Hono();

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
