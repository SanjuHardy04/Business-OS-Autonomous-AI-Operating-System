import { Hono } from 'hono';
import { getLogs } from '../store';

const app = new Hono();

app.get('/', async (c) => {
  const org = (c as any).get('orgId') as string | undefined;
  const type = c.req.query('type') || 'ALL';
  const logs = await getLogs(type, org);
  const limit = Math.min(parseInt(c.req.query('limit') || '200', 10), 500);
  return c.json(logs.slice(0, limit));
});

export default app;