import { Hono } from 'hono';
import { getState, updateConfig, addStrategy, updateStrategy, updateMilestone } from '../growth/store';
import { computeValuationSnapshot, generateNextAction } from '../growth/engine';
import { GrowthConfigSchema, GrowthStrategySchema } from '../growth/types';

const app = new Hono();

app.get('/', (c) => {
  try {
    const state = getState();
    return c.json(state);
  } catch (err) {
    return c.json({ error: `Failed to get growth state: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.get('/next-action', (c) => {
  try {
    const state = getState();
    const action = generateNextAction(state);
    return c.json({ action });
  } catch (err) {
    return c.json({ error: `Failed to generate action: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.put('/config', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const parsed = GrowthConfigSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
    const updated = updateConfig(parsed.data);
    if (!updated) return c.json({ error: 'Failed to update config' }, 500);
    return c.json(updated);
  } catch (err) {
    return c.json({ error: `Failed to update config: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/snapshot', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const parsed = await computeValuationSnapshot(
      body.arr ?? 0,
      body.mrr ?? 0,
      body.growthRate ?? 0,
      body.retention ?? 0,
      body.grossMargin ?? 0,
      body.concentration ?? 0
    );
    return c.json(parsed);
  } catch (err) {
    return c.json({ error: `Failed to compute snapshot: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/strategies', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const parsed = GrowthStrategySchema.safeParse(body);
    if (!parsed.success) return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
    const updated = addStrategy(parsed.data);
    if (!updated) return c.json({ error: 'Failed to add strategy' }, 500);
    return c.json(updated, 201);
  } catch (err) {
    return c.json({ error: `Failed to add strategy: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.put('/strategies/:id', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const updated = updateStrategy(c.req.param('id'), body);
    if (!updated) return c.json({ error: 'Failed to update strategy' }, 500);
    return c.json(updated);
  } catch (err) {
    return c.json({ error: `Failed to update strategy: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.put('/milestones/:id', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const updated = updateMilestone(c.req.param('id'), body);
    if (!updated) return c.json({ error: 'Failed to update milestone' }, 500);
    return c.json(updated);
  } catch (err) {
    return c.json({ error: `Failed to update milestone: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

export default app;
