import { Hono } from 'hono';
import { getState, updateConfig } from '../psyche/store';
import { generateContentBrief, generateHooks } from '../psyche/engine';
import { PsycheConfigSchema, ContentChannelEnum } from '../psyche/types';
import { createHandler, validateBody } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';

const app = new Hono();

app.get('/', createHandler((c) => {
  return c.json(getState());
}));

app.put('/config', createHandler(async (c) => {
  const data = await validateBody(c, PsycheConfigSchema);
  const updated = updateConfig(data);
  if (!updated) throw ApiError.internal('Failed to update config');
  return c.json(updated);
}));

app.post('/brief', createHandler(async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) throw ApiError.badRequest('Invalid JSON body');
  const channelResult = ContentChannelEnum.safeParse(body.channel);
  if (!channelResult.success) throw ApiError.badRequest('Invalid channel', channelResult.error.flatten());
  const brief = generateContentBrief(
    body.productName || 'Product',
    body.targetAudience || 'target audience',
    body.goal || 'conversion',
    channelResult.data
  );
  return c.json(brief, 201);
}));

app.post('/hooks', createHandler(async (c) => {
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
}));

export default app;
