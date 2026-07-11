import { Hono } from 'hono';
import {
  publish, getEvents, getEvent, getDlq, retryDlq, clearDlq,
  getSubscriptions, unsubscribe, replay, getHealth, getStats,
  subscribe,
} from '../events/bus';
import { createHandler, safeInt, parseBody } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';
import { EventPublishSchema } from '../events/types';

const app = new Hono();

app.post('/publish', createHandler(async (c) => {
  const body = await parseBody(c);
  if (!body || !body.type || !body.source) throw ApiError.badRequest('type and source are required');
  if (typeof body.type !== 'string' || body.type.length === 0) throw ApiError.badRequest('type must be a non-empty string');
  if (typeof body.source !== 'string' || body.source.length === 0) throw ApiError.badRequest('source must be a non-empty string');
  try {
    const event = await publish(EventPublishSchema.parse(body));
    return c.json(event, 201);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    if (msg.includes('Rate limit')) throw new ApiError(429, 'RATE_LIMITED', msg);
    if (msg.includes('Duplicate event')) throw new ApiError(409, 'DUPLICATE_EVENT', msg);
    if (msg.includes('Max event depth')) throw new ApiError(422, 'MAX_DEPTH', msg);
    throw ApiError.internal(`Publish failed: ${msg}`);
  }
}));

app.post('/subscribe', createHandler(async (c) => {
  const body = await parseBody(c);
  if (!body || !body.pattern || !body.label) throw ApiError.badRequest('pattern and label are required');
  const id = subscribe(body.pattern as string, body.label as string, async () => {});
  return c.json({ id, pattern: body.pattern, label: body.label }, 201);
}));

app.delete('/subscribe/:id', createHandler(async (c) => {
  const removed = unsubscribe(c.req.param('id')!);
  if (!removed) throw ApiError.notFound('Subscription', c.req.param('id')!);
  return c.json({ success: true });
}));

app.get('/subscriptions', createHandler(async (c) => {
  return c.json({ subscriptions: getSubscriptions() });
}));

app.get('/events', createHandler(async (c) => {
  const type = c.req.query('type');
  const source = c.req.query('source');
  const limit = safeInt(c.req.query('limit'), 50, 1, 200);
  const events = getEvents(type || undefined, source || undefined, limit);
  return c.json({ events });
}));

app.get('/events/:id', createHandler(async (c) => {
  const event = getEvent(c.req.param('id')!);
  if (!event) throw ApiError.notFound('Event', c.req.param('id')!);
  return c.json(event);
}));

app.get('/dlq', createHandler(async (c) => {
  const limit = safeInt(c.req.query('limit'), 50, 1, 200);
  const entries = getDlq(limit);
  return c.json({ entries, count: entries.length });
}));

app.post('/dlq/retry/:id', createHandler(async (c) => {
  const result = await retryDlq(c.req.param('id')!);
  if (!result) throw ApiError.notFound('DLQ entry');
  return c.json({ success: true });
}));

app.post('/dlq/clear', createHandler(async (c) => {
  await clearDlq();
  return c.json({ success: true });
}));

app.post('/replay', createHandler(async (c) => {
  const result = await replay();
  return c.json(result);
}));

app.get('/health', createHandler(async (c) => {
  try {
    return c.json(getHealth());
  } catch (err) {
    throw new ApiError(503, 'SERVICE_UNAVAILABLE', String(err));
  }
}));

app.get('/stats', createHandler(async (c) => {
  return c.json(getStats());
}));

export default app;
