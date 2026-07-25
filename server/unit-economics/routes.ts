import { Hono } from 'hono';
import { UnitEconomicsEngine } from './engine';
import { CreateMetricSnapshotSchema, SnapshotFilterSchema } from './types';

export default function createUnitEconomicsRoutes(engine: UnitEconomicsEngine): Hono {
  const app = new Hono();

  app.post('/snapshots', async (c) => {
    const body = await c.req.json();
    const parsed = CreateMetricSnapshotSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: 'Invalid input', details: parsed.error.flatten() }, 400);
    const snapshot = await engine.createSnapshot(parsed.data);
    return c.json(snapshot, 201);
  });

  app.get('/snapshots', async (c) => {
    const filter: Record<string, unknown> = {};
    if (c.req.query('periodStart')) filter.periodStart = c.req.query('periodStart');
    if (c.req.query('periodEnd')) filter.periodEnd = c.req.query('periodEnd');
    if (c.req.query('limit')) filter.limit = parseInt(c.req.query('limit')!, 10);
    if (c.req.query('offset')) filter.offset = parseInt(c.req.query('offset')!, 10);
    if (c.req.query('sortBy')) filter.sortBy = c.req.query('sortBy');
    if (c.req.query('sortOrder')) filter.sortOrder = c.req.query('sortOrder');
    if (c.req.query('includeDeleted') === 'true') filter.includeDeleted = true;
    const parsed = SnapshotFilterSchema.safeParse(filter);
    if (!parsed.success) return c.json({ error: 'Invalid filter', details: parsed.error.flatten() }, 400);
    const result = await engine.listSnapshots(parsed.data);
    return c.json(result);
  });

  app.get('/snapshots/:id', async (c) => {
    const snapshot = await engine.getSnapshot(c.req.param('id'));
    if (!snapshot) return c.json({ error: 'Snapshot not found' }, 404);
    return c.json(snapshot);
  });

  app.delete('/snapshots/:id', async (c) => {
    const permanent = c.req.query('permanent') === 'true';
    const deleted = await engine.deleteSnapshot(c.req.param('id'), permanent);
    if (!deleted) return c.json({ error: 'Snapshot not found' }, 404);
    return c.json({ success: true });
  });

  app.get('/stats', async (c) => {
    const stats = await engine.getStats();
    return c.json(stats);
  });

  app.get('/trends', async (c) => {
    const metricKey = c.req.query('metric');
    if (!metricKey) return c.json({ error: 'metric query parameter required' }, 400);
    const periods = parseInt(c.req.query('periods') || '12', 10);
    const trend = await engine.getTrends(metricKey, periods);
    return c.json(trend);
  });

  app.post('/optimize', async (c) => {
    const result = await engine.getOptimizations();
    return c.json(result);
  });

  app.post('/prune', async (c) => {
    const pruned = await engine.prune();
    return c.json({ pruned });
  });

  app.post('/archive', async (c) => {
    const archived = await engine.autoArchive();
    return c.json({ archived });
  });

  return app;
}
