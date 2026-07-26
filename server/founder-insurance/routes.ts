import { Hono } from 'hono';
import { FounderInsuranceEngine } from './engine';
import {
  SetStatusSchema,
  UpdateConfigSchema,
  StatusFilterSchema,
  DigestSummarySchema,
} from './types';

export default function createFounderInsuranceRoutes(engine: FounderInsuranceEngine): Hono {
  const app = new Hono();

  app.get('/status', async (c) => {
    const status = await engine.getCurrentStatus();
    return c.json(status ?? { mode: 'unknown', message: 'No status set' });
  });

  app.post('/status', async (c) => {
    const body = await c.req.json();
    const parsed = SetStatusSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Invalid input', details: parsed.error.flatten() }, 400);
    }
    try {
      const record = await engine.setStatus(parsed.data);
      return c.json(record, 201);
    } catch (err) {
      return c.json({ error: String(err) }, 400);
    }
  });

  app.get('/status/:id', async (c) => {
    const id = c.req.param('id');
    const status = await engine.getStatus(id);
    if (!status) return c.json({ error: 'Status not found' }, 404);
    return c.json(status);
  });

  app.get('/history', async (c) => {
    const query = c.req.query();
    const parsed = StatusFilterSchema.safeParse({
      limit: query.limit ? parseInt(query.limit) : undefined,
      offset: query.offset ? parseInt(query.offset) : undefined,
      mode: query.mode || undefined,
    });
    const filter = parsed.success ? parsed.data : {};
    const result = await engine.listStatus(filter);
    return c.json(result);
  });

  app.get('/config', async (c) => {
    const config = await engine.getConfig();
    return c.json(config);
  });

  app.put('/config', async (c) => {
    const body = await c.req.json();
    const parsed = UpdateConfigSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Invalid input', details: parsed.error.flatten() }, 400);
    }
    try {
      const config = await engine.updateConfig(parsed.data);
      return c.json(config);
    } catch (err) {
      return c.json({ error: String(err) }, 400);
    }
  });

  app.post('/handover', async (c) => {
    const body = await c.req.json().catch(() => ({}));
    try {
      const handover = await engine.triggerHandover(body.statusId || undefined);
      return c.json(handover, 201);
    } catch (err) {
      return c.json({ error: String(err) }, 400);
    }
  });

  app.get('/handover/:id', async (c) => {
    const id = c.req.param('id');
    const handover = await engine.getHandover(id);
    if (!handover) return c.json({ error: 'Handover not found' }, 404);
    return c.json(handover);
  });

  app.get('/handovers', async (c) => {
    const handovers = await engine.listHandovers();
    return c.json(handovers);
  });

  app.post('/digest', async (c) => {
    const body = await c.req.json();
    const parsed = DigestSummarySchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Invalid input', details: parsed.error.flatten() }, 400);
    }
    if (!body.statusId) {
      return c.json({ error: 'statusId is required' }, 400);
    }
    try {
      const digest = await engine.saveDigest(body.statusId, parsed.data.summary, parsed.data.events);
      return c.json(digest, 201);
    } catch (err) {
      return c.json({ error: String(err) }, 400);
    }
  });

  app.get('/digest/:id', async (c) => {
    const id = c.req.param('id');
    const digest = await engine.getDigest(id);
    if (!digest) return c.json({ error: 'Digest not found' }, 404);
    return c.json(digest);
  });

  app.get('/digests', async (c) => {
    const statusId = c.req.query('statusId') || undefined;
    const digests = await engine.listDigests(statusId);
    return c.json(digests);
  });

  app.get('/stats', async (c) => {
    const stats = await engine.getStats();
    return c.json(stats);
  });

  return app;
}
