import { Hono } from 'hono';
import { safeInt } from '../lib/BaseRouter';
import { getLogs } from '../store';

const app = new Hono();

app.get('/', async (c) => {
  const type = c.req.query('type') || 'ALL';
  const logs = await getLogs(type);
  const limit = safeInt(c.req.query('limit'), 200, 1, 500);
  return c.json(logs.slice(0, limit));
});

export default app;
