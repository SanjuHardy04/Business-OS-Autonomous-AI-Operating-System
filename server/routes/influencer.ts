import { Hono } from 'hono';
import { getState, updateConfig, updateInfluencer, addInfluencer } from '../influencer/store';
import { requestVideoGeneration } from '../influencer/engine';
import { InfluencerConfigSchema, InfluencerProfileSchema, VideoGenerationRequestSchema } from '../influencer/types';

const app = new Hono();

app.get('/', (c) => {
  try {
    return c.json(getState());
  } catch (err) {
    return c.json({ error: `Failed to get influencer state: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.put('/config', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const parsed = InfluencerConfigSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
    const updated = updateConfig(parsed.data);
    if (!updated) return c.json({ error: 'Failed to update config' }, 500);
    return c.json(updated);
  } catch (err) {
    return c.json({ error: `Failed to update config: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/influencers', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const parsed = InfluencerProfileSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
    const updated = addInfluencer(parsed.data);
    if (!updated) return c.json({ error: 'Failed to add influencer' }, 500);
    return c.json(updated, 201);
  } catch (err) {
    return c.json({ error: `Failed to add influencer: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.put('/influencers/:id', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const updated = updateInfluencer(c.req.param('id'), body);
    if (!updated) return c.json({ error: 'Failed to update influencer' }, 500);
    return c.json(updated);
  } catch (err) {
    return c.json({ error: `Failed to update influencer: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/generate', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const parsed = VideoGenerationRequestSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
    const result = await requestVideoGeneration(parsed.data);
    return c.json(result);
  } catch (err) {
    return c.json({ error: `Failed to generate video: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

export default app;
