import { Hono } from 'hono';
import { getState, updateConfig, updateInfluencer, addInfluencer } from '../influencer/store';
import { requestVideoGeneration } from '../influencer/engine';
import { InfluencerConfigSchema, InfluencerProfileSchema, VideoGenerationRequestSchema } from '../influencer/types';
import { createHandler, parseBody, validateBody } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';

const app = new Hono();

app.get('/', createHandler((c) => {
  return c.json(getState());
}));

app.put('/config', createHandler(async (c) => {
  const data = await validateBody(c, InfluencerConfigSchema);
  const updated = updateConfig(data);
  if (!updated) throw ApiError.internal('Failed to update config');
  return c.json(updated);
}));

app.post('/influencers', createHandler(async (c) => {
  const data = await validateBody(c, InfluencerProfileSchema);
  const updated = addInfluencer(data);
  if (!updated) throw ApiError.internal('Failed to add influencer');
  return c.json(updated, 201);
}));

app.put('/influencers/:id', createHandler(async (c) => {
  const body = await parseBody(c);
  if (!body) throw ApiError.badRequest('Invalid JSON body');
  const updated = updateInfluencer(c.req.param('id')!, body);
  if (!updated) throw ApiError.internal('Failed to update influencer');
  return c.json(updated);
}));

app.post('/generate', createHandler(async (c) => {
  const data = await validateBody(c, VideoGenerationRequestSchema);
  const result = await requestVideoGeneration(data);
  return c.json(result);
}));

export default app;
