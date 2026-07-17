import { Hono } from 'hono';
import { eventTriggerEngine, EventTriggerSpecSchema } from '../agents/advanced/event-triggers';

const app = new Hono();

app.get('/config', (c) => {
  return c.json(eventTriggerEngine.getConfig());
});

app.put('/config', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const config = eventTriggerEngine.updateConfig(body);
  return c.json(config);
});

app.get('/triggers', (c) => {
  return c.json(eventTriggerEngine.getAllTriggers());
});

app.get('/triggers/:triggerId', (c) => {
  const trigger = eventTriggerEngine.getTrigger(c.req.param('triggerId'));
  if (!trigger) return c.json({ error: 'Trigger not found' }, 404);
  return c.json(trigger);
});

app.post('/triggers', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const parsed = EventTriggerSpecSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
  try {
    const trigger = eventTriggerEngine.registerTrigger(parsed.data);
    return c.json(trigger, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.delete('/triggers/:triggerId', (c) => {
  const removed = eventTriggerEngine.removeTrigger(c.req.param('triggerId'));
  if (!removed) return c.json({ error: 'Trigger not found' }, 404);
  return c.json({ success: true });
});

app.post('/triggers/:triggerId/fire', (c) => {
  const trigger = eventTriggerEngine.getTrigger(c.req.param('triggerId'));
  if (!trigger) return c.json({ error: 'Trigger not found' }, 404);
  if (!trigger.enabled) return c.json({ error: 'Trigger is disabled' }, 400);
  const updated = eventTriggerEngine.fireTrigger(trigger.triggerId, 'fired');
  return c.json(updated);
});

app.post('/evaluate', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  if (!body.type) return c.json({ error: 'event.type is required' }, 400);
  const matches = eventTriggerEngine.evaluateEvent({
    type: body.type,
    source: body.source,
    payload: body.payload,
  });
  return c.json({ matches, count: matches.length });
});

app.get('/stats', (c) => {
  return c.json(eventTriggerEngine.getStats());
});

app.get('/health', (c) => {
  return c.json(eventTriggerEngine.getHealth());
});

app.get('/export', (c) => {
  return c.json(eventTriggerEngine.exportData());
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = eventTriggerEngine.importData(body);
    return c.json(result);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

export default app;
