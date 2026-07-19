import { Hono } from 'hono';
import { catalogEngine } from '../agents/blueprint-catalog/blueprint-catalog-engine';
import { DeployCatalogEntrySchema } from '../agents/blueprint-catalog/blueprint-catalog-types';

const app = new Hono();

app.get('/', (c) => {
  const category = c.req.query('category');
  const entries = catalogEngine.list(category || undefined);
  return c.json({ total: entries.length, items: entries });
});

app.get('/search', (c) => {
  const query = c.req.query('q') ?? '';
  const category = c.req.query('category');
  const tag = c.req.query('tag');
  const limit = parseInt(c.req.query('limit') ?? '20', 10);
  const offset = parseInt(c.req.query('offset') ?? '0', 10);
  const result = catalogEngine.search({ query, category: category || undefined, tag: tag || undefined, limit, offset });
  return c.json(result);
});

app.get('/recommend', (c) => {
  const task = c.req.query('task') ?? '';
  const limit = parseInt(c.req.query('limit') ?? '3', 10);
  const recs = catalogEngine.recommend(task, Math.min(limit, 10));
  return c.json(recs);
});

app.post('/deploy', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);

  const parsed = DeployCatalogEntrySchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid request', details: parsed.error.flatten() }, 400);
  }

  const result = catalogEngine.deploy(parsed.data);
  const status = result.status === 'deployed' ? 201 : result.status === 'failed' ? 409 : 202;
  return c.json(result, status);
});

app.get('/:name', (c) => {
  const name = c.req.param('name');
  const entry = catalogEngine.get(name);
  if (!entry) return c.json({ error: `Blueprint "${name}" not found` }, 404);
  return c.json(entry);
});

export default app;
