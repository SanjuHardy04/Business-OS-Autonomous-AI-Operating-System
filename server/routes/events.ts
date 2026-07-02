import { Hono } from 'hono';
import {
  publish, getEvents, getEvent, getDlq, retryDlq, clearDlq,
  getSubscriptions, unsubscribe, replay, getHealth, getStats,
  subscribe,
} from '../events/bus';

const app = new Hono();

app.post('/publish', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body || !body.type || !body.source) {
      return c.json({ error: 'type and source are required' }, 400);
    }
    if (typeof body.type !== 'string' || body.type.length === 0) {
      return c.json({ error: 'type must be a non-empty string' }, 400);
    }
    if (typeof body.source !== 'string' || body.source.length === 0) {
      return c.json({ error: 'source must be a non-empty string' }, 400);
    }
    const event = await publish(body);
    return c.json(event, 201);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    if (msg.includes('Rate limit')) return c.json({ error: msg }, 429);
    if (msg.includes('Duplicate event')) return c.json({ error: msg }, 409);
    if (msg.includes('Max event depth')) return c.json({ error: msg }, 422);
    return c.json({ error: `Publish failed: ${msg}` }, 500);
  }
});

app.post('/subscribe', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body || !body.pattern || !body.label) {
      return c.json({ error: 'pattern and label are required' }, 400);
    }
    const id = subscribe(body.pattern, body.label, async () => {});
    return c.json({ id, pattern: body.pattern, label: body.label }, 201);
  } catch (err) {
    return c.json({ error: `Subscribe failed: ${err instanceof Error ? err.message : 'Unknown error'}` }, 500);
  }
});

app.delete('/subscribe/:id', async (c) => {
  try {
    const removed = unsubscribe(c.req.param('id'));
    if (!removed) return c.json({ error: 'Subscription not found' }, 404);
    return c.json({ success: true });
  } catch (err) {
    return c.json({ error: `Unsubscribe failed: ${err instanceof Error ? err.message : 'Unknown error'}` }, 500);
  }
});

app.get('/subscriptions', async (c) => {
  try {
    return c.json({ subscriptions: getSubscriptions() });
  } catch (err) {
    return c.json({ error: `Failed to list subscriptions: ${err instanceof Error ? err.message : 'Unknown error'}` }, 500);
  }
});

app.get('/events', async (c) => {
  try {
    const type = c.req.query('type');
    const source = c.req.query('source');
    const limit = parseInt(c.req.query('limit') || '50', 10);
    const events = getEvents(type || undefined, source || undefined, isNaN(limit) ? 50 : Math.min(limit, 200));
    return c.json({ events });
  } catch (err) {
    return c.json({ error: `Failed to list events: ${err instanceof Error ? err.message : 'Unknown error'}` }, 500);
  }
});

app.get('/events/:id', async (c) => {
  try {
    const event = getEvent(c.req.param('id'));
    if (!event) return c.json({ error: 'Event not found' }, 404);
    return c.json(event);
  } catch (err) {
    return c.json({ error: `Failed to get event: ${err instanceof Error ? err.message : 'Unknown error'}` }, 500);
  }
});

app.get('/dlq', async (c) => {
  try {
    const limit = parseInt(c.req.query('limit') || '50', 10);
    const entries = getDlq(isNaN(limit) ? 50 : Math.min(limit, 200));
    return c.json({ entries, count: entries.length });
  } catch (err) {
    return c.json({ error: `Failed to list DLQ: ${err instanceof Error ? err.message : 'Unknown error'}` }, 500);
  }
});

app.post('/dlq/retry/:id', async (c) => {
  try {
    const result = await retryDlq(c.req.param('id'));
    if (!result) return c.json({ error: 'DLQ entry not found or subscription missing' }, 404);
    return c.json({ success: true });
  } catch (err) {
    return c.json({ error: `DLQ retry failed: ${err instanceof Error ? err.message : 'Unknown error'}` }, 500);
  }
});

app.post('/dlq/clear', async (c) => {
  try {
    await clearDlq();
    return c.json({ success: true });
  } catch (err) {
    return c.json({ error: `DLQ clear failed: ${err instanceof Error ? err.message : 'Unknown error'}` }, 500);
  }
});

app.post('/replay', async (c) => {
  try {
    const result = await replay();
    return c.json(result);
  } catch (err) {
    return c.json({ error: `Replay failed: ${err instanceof Error ? err.message : 'Unknown error'}` }, 500);
  }
});

app.get('/health', async (c) => {
  try {
    return c.json(getHealth());
  } catch (err) {
    return c.json({ status: 'unhealthy', error: String(err) }, 503);
  }
});

app.get('/stats', async (c) => {
  try {
    return c.json(getStats());
  } catch (err) {
    return c.json({ error: `Failed to get stats: ${err instanceof Error ? err.message : 'Unknown error'}` }, 500);
  }
});

export default app;
