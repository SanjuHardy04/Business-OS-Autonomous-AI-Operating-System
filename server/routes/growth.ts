import { Hono } from 'hono';
import { getState, updateConfig, addStrategy, updateStrategy, updateMilestone } from '../growth/store';
import { computeValuationSnapshot, generateNextAction } from '../growth/engine';
import { GrowthConfigSchema, GrowthStrategySchema } from '../growth/types';
import { createHandler, parseBody, validateBody } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';

const app = new Hono();

app.get('/', createHandler((c) => {
  const state = getState();
  return c.json(state);
}));

app.get('/next-action', createHandler((c) => {
  const state = getState();
  const action = generateNextAction(state);
  return c.json({ action });
}));

app.put('/config', createHandler(async (c) => {
  const data = await validateBody(c, GrowthConfigSchema);
  const updated = updateConfig(data);
  if (!updated) throw ApiError.internal('Failed to update config');
  return c.json(updated);
}));

app.post('/snapshot', createHandler(async (c) => {
  const body = await parseBody(c);
  if (!body) throw ApiError.badRequest('Invalid JSON body');
  const parsed = await computeValuationSnapshot(
    Number(body.arr ?? 0),
    Number(body.mrr ?? 0),
    Number(body.growthRate ?? 0),
    Number(body.retention ?? 0),
    Number(body.grossMargin ?? 0),
    Number(body.concentration ?? 0)
  );
  return c.json(parsed);
}));

app.post('/strategies', createHandler(async (c) => {
  const data = await validateBody(c, GrowthStrategySchema);
  const updated = addStrategy(data);
  if (!updated) throw ApiError.internal('Failed to add strategy');
  return c.json(updated, 201);
}));

app.put('/strategies/:id', createHandler(async (c) => {
  const body = await parseBody(c);
  if (!body) throw ApiError.badRequest('Invalid JSON body');
  const updated = updateStrategy(c.req.param('id')!, body);
  if (!updated) throw ApiError.internal('Failed to update strategy');
  return c.json(updated);
}));

app.put('/milestones/:id', createHandler(async (c) => {
  const body = await parseBody(c);
  if (!body) throw ApiError.badRequest('Invalid JSON body');
  const updated = updateMilestone(c.req.param('id')!, body);
  if (!updated) throw ApiError.internal('Failed to update milestone');
  return c.json(updated);
}));

export default app;
