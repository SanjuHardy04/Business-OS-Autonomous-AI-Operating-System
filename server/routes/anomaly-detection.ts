import { Hono } from 'hono';
import { anomalyEngine } from '../agents/infra/anomaly-detection';

const app = new Hono();

app.get('/', (c) => {
  const events = anomalyEngine.getEvents({
    agentId: c.req.query('agentId'),
    severity: c.req.query('severity'),
    limit: c.req.query('limit') ? parseInt(c.req.query('limit')!, 10) : undefined,
    since: c.req.query('since'),
  });
  return c.json(events);
});

app.get('/stats', (c) => {
  return c.json(anomalyEngine.getStats());
});

app.get('/health', (c) => {
  return c.json(anomalyEngine.health());
});

app.post('/check', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !body.agentId) return c.json({ error: 'agentId is required' }, 400);
  if (typeof body.current !== 'object') return c.json({ error: 'current is required' }, 400);

  const events = anomalyEngine.check(body.agentId, body.current, body.history ?? []);
  return c.json({ events, count: events.length });
});

app.post('/:id/acknowledge', async (c) => {
  const body = await c.req.json().catch(() => null);
  const ok = anomalyEngine.acknowledge(c.req.param('id'), body?.by);
  if (!ok) return c.json({ error: 'Event not found' }, 404);
  return c.json({ success: true });
});

app.get('/config/:agentId', (c) => {
  const config = anomalyEngine.getConfigForAgent(c.req.param('agentId'));
  return c.json(config);
});

app.post('/config/:agentId', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body is required' }, 400);
  const config = anomalyEngine.setConfig(c.req.param('agentId'), body);
  return c.json(config);
});

app.delete('/config/:agentId', (c) => {
  const ok = anomalyEngine.removeConfig(c.req.param('agentId'));
  if (!ok) return c.json({ error: 'No config for agent' }, 404);
  return c.json({ success: true });
});

app.post('/export', (c) => {
  const data = anomalyEngine.exportData();
  return c.json(data);
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body is required' }, 400);
  const count = anomalyEngine.importData(body);
  return c.json({ imported: count });
});

app.post('/clear', (c) => {
  const cleared = anomalyEngine.clearResolved();
  return c.json({ cleared });
});

export default app;
