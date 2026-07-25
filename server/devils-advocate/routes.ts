import { Hono } from 'hono';
import { DevilsAdvocateEngine } from './engine';
import { DevilsAdvocateRequestSchema, DecisionFilterSchema } from './types';

export default function createDevilsAdvocateRoutes(engine: DevilsAdvocateEngine): Hono {
  const app = new Hono();

  app.post('/', async (c) => {
    const body = await c.req.json();
    const parsed = DevilsAdvocateRequestSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: 'Invalid input', details: parsed.error.flatten() }, 400);
    const result = await engine.challenge(parsed.data.recommendation, parsed.data.context, {
      forceAdvocate: parsed.data.forceAdvocate,
      agentId: 'api',
    });
    return c.json(result, 201);
  });

  app.get('/decisions', async (c) => {
    const filter: Record<string, unknown> = {};
    if (c.req.query('limit')) filter.limit = parseInt(c.req.query('limit')!, 10);
    if (c.req.query('offset')) filter.offset = parseInt(c.req.query('offset')!, 10);
    const parsed = DecisionFilterSchema.safeParse(filter);
    if (!parsed.success) return c.json({ error: 'Invalid filter', details: parsed.error.flatten() }, 400);
    const result = await engine.getDecisions(parsed.data);
    return c.json(result);
  });

  app.get('/decisions/:id', async (c) => {
    const decision = await engine.getDecision(c.req.param('id'));
    if (!decision) return c.json({ error: 'Decision not found' }, 404);
    return c.json(decision);
  });

  app.get('/stats', async (c) => {
    const stats = await engine.getStats();
    return c.json(stats);
  });

  return app;
}
