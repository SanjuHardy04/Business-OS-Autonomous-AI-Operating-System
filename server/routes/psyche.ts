import { Hono } from 'hono';
import { getState, updateConfig } from '../psyche/store';
import { generateContentBrief, generateHooks } from '../psyche/engine';
import { PsycheConfigSchema, ContentChannelEnum } from '../psyche/types';

const app = new Hono();

app.get('/', (c) => {
  try {
    return c.json(getState());
  } catch (err) {
    return c.json({ error: `Failed to get psyche state: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.put('/config', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const parsed = PsycheConfigSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
    const updated = updateConfig(parsed.data);
    if (!updated) return c.json({ error: 'Failed to update config' }, 500);
    return c.json(updated);
  } catch (err) {
    return c.json({ error: `Failed to update config: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/brief', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const channelResult = ContentChannelEnum.safeParse(body.channel);
    if (!channelResult.success) return c.json({ error: 'Invalid channel', details: channelResult.error.flatten() }, 400);
    const brief = generateContentBrief(
      body.productName || 'Product',
      body.targetAudience || 'target audience',
      body.goal || 'conversion',
      channelResult.data
    );
    return c.json(brief, 201);
  } catch (err) {
    return c.json({ error: `Failed to generate brief: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/hooks', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    const channel = body?.channel ? ContentChannelEnum.parse(body.channel) : 'instagram_reel';
    const count = Math.min(body?.count || 5, 20);
    const hooks = generateHooks(
      body?.productName || 'Product',
      body?.painPoint || 'the struggle',
      channel,
      count
    );
    return c.json({ hooks, count: hooks.length });
  } catch (err) {
    return c.json({ error: `Failed to generate hooks: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

export default app;
