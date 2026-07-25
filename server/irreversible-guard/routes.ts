import { Hono } from 'hono';
import { IrreversibleActionGuard } from './engine';
import { SubmitActionRequestSchema, ConfirmActionRequestSchema, ActionFilterSchema } from './types';

export default function createIrreversibleGuardRoutes(engine: IrreversibleActionGuard): Hono {
  const app = new Hono();

  app.post('/', async (c) => {
    const body = await c.req.json();
    const parsed = SubmitActionRequestSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Invalid input', details: parsed.error.flatten() }, 400);
    }
    try {
      const action = await engine.submitAction(parsed.data);
      return c.json(action, 201);
    } catch (err) {
      return c.json({ error: String(err) }, 400);
    }
  });

  app.post('/:id/confirm', async (c) => {
    const id = c.req.param('id');
    const body = await c.req.json();
    const parsed = ConfirmActionRequestSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Invalid input', details: parsed.error.flatten() }, 400);
    }
    try {
      const action = await engine.confirm(
        id, parsed.data.confirmationType,
        parsed.data.value, parsed.data.completedBy,
      );
      return c.json(action);
    } catch (err) {
      return c.json({ error: String(err) }, 400);
    }
  });

  app.get('/:id', async (c) => {
    const action = await engine.getAction(c.req.param('id'));
    if (!action) return c.json({ error: 'Action not found' }, 404);
    return c.json(action);
  });

  app.get('/', async (c) => {
    const filter: Record<string, unknown> = {};
    if (c.req.query('limit')) filter.limit = parseInt(c.req.query('limit')!, 10);
    if (c.req.query('offset')) filter.offset = parseInt(c.req.query('offset')!, 10);
    if (c.req.query('status')) filter.status = c.req.query('status');
    if (c.req.query('actionType')) filter.actionType = c.req.query('actionType');
    const parsed = ActionFilterSchema.safeParse(filter);
    if (!parsed.success) {
      return c.json({ error: 'Invalid filter', details: parsed.error.flatten() }, 400);
    }
    const result = await engine.listActions(parsed.data);
    return c.json(result);
  });

  app.get('/stats', async (c) => {
    const stats = await engine.getStats();
    return c.json(stats);
  });

  return app;
}
