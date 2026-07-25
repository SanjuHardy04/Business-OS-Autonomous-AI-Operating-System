import { Hono } from 'hono';
import { loopWorkersManager } from '../agents/loop-workers/manager';

const app = new Hono();

app.get('/health', (c) => {
  return c.json(loopWorkersManager.getHealth());
});

app.get('/stats', (c) => {
  return c.json(loopWorkersManager.getStats());
});

app.get('/config', (c) => {
  return c.json(loopWorkersManager.getConfig());
});

app.post('/restart/:workerId', (c) => {
  const workerId = c.req.param('workerId');
  const result = loopWorkersManager.restartWorker(workerId);
  if (!result) return c.json({ error: 'Worker not found' }, 404);
  return c.json(result);
});

app.post('/stop/:workerId', (c) => {
  const workerId = c.req.param('workerId');
  const result = loopWorkersManager.stopWorker(workerId);
  if (!result) return c.json({ error: 'Worker not found' }, 404);
  return c.json({ stopped: true });
});

app.post('/start/:workerId', (c) => {
  const workerId = c.req.param('workerId');
  const result = loopWorkersManager.startWorker(workerId);
  if (!result) return c.json({ error: 'Worker not found or already running' }, 404);
  return c.json(result);
});

export default app;
