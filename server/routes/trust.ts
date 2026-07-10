import { Hono } from 'hono';
import {
  getAllProfiles, getProfile, getOrCreateProfile, getLevel,
  updateProfile, getLevelChangeEvents, getTrustStats, health,
  seedTrustProfiles, resetTrustData,
} from '../trust/store';
import {
  checkPromotion, checkDemotion, manualPromote, manualDemote,
  recordAgentAction, runAllPromotionChecks, evaluateL5Promotion,
} from '../trust/engine';
import { seedTrustProfiles as seedData } from '../trust/seeds';
import {
  TrustConfigUpdateSchema, RecordActionSchema, CreateTrustProfileSchema,
  TRUST_LEVEL_LABELS, TRUST_LEVEL_COLORS, TRUST_LEVEL_BADGES,
} from '../trust/types';
import { createHandler, validateBody, safeInt } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';

const app = new Hono();

app.get('/health', createHandler((c) => {
  const h = health();
  return c.json({ ...h, status: 'healthy' });
}));

app.get('/', createHandler((c) => {
  const profiles = getAllProfiles();
  return c.json({ profiles, total: profiles.length });
}));

app.get('/stats', createHandler((c) => {
  return c.json(getTrustStats());
}));

app.get('/events', createHandler((c) => {
  const agentId = c.req.query('agentId');
  const limit = safeInt(c.req.query('limit'), 50, 1, 1000);
  return c.json({ events: getLevelChangeEvents(limit, agentId), total: getLevelChangeEvents(limit, agentId).length });
}));

app.get('/:agentId', createHandler((c) => {
  const profile = getProfile(c.req.param('agentId')!);
  if (!profile) throw ApiError.notFound('Trust profile', c.req.param('agentId')!);
  return c.json(profile);
}));

app.get('/:agentId/level', createHandler((c) => {
  const level = getLevel(c.req.param('agentId')!);
  return c.json({
    agentId: c.req.param('agentId')!,
    level,
    label: TRUST_LEVEL_LABELS[level],
  });
}));

app.post('/profile', createHandler(async (c) => {
  const data = await validateBody(c, CreateTrustProfileSchema);
  const profile = getOrCreateProfile(data.agentId, data.agentName);
  return c.json(profile, 201);
}));

app.put('/:agentId/config', createHandler(async (c) => {
  const data = await validateBody(c, TrustConfigUpdateSchema);
  const existing = getProfile(c.req.param('agentId')!);
  if (!existing) throw ApiError.notFound('Trust profile', c.req.param('agentId')!);
  const updated = await updateProfile(c.req.param('agentId')!, data as any);
  if (!updated) throw ApiError.internal('Failed to update');
  return c.json(updated);
}));

app.post('/:agentId/promote', createHandler(async (c) => {
  const result = await manualPromote(c.req.param('agentId')!);
  return c.json(result);
}));

app.post('/:agentId/demote', createHandler(async (c) => {
  const result = await manualDemote(c.req.param('agentId')!);
  return c.json(result);
}));

app.post('/:agentId/record-action', createHandler(async (c) => {
  const data = await validateBody(c, RecordActionSchema);
  await recordAgentAction(data.agentId, data.actionType, data.approved, data.details);
  return c.json({ success: true });
}));

app.post('/:agentId/check-promotion', createHandler(async (c) => {
  const result = await checkPromotion(c.req.param('agentId')!);
  return c.json(result);
}));

app.post('/:agentId/check-demotion', createHandler(async (c) => {
  const result = await checkDemotion(c.req.param('agentId')!);
  return c.json(result);
}));

app.post('/:agentId/evaluate-l5', createHandler(async (c) => {
  const result = await evaluateL5Promotion(c.req.param('agentId')!);
  return c.json(result);
}));

app.post('/run-checks', createHandler(async (c) => {
  const result = await runAllPromotionChecks();
  return c.json(result);
}));

app.post('/seed', createHandler(async (c) => {
  const count = await seedTrustProfiles(seedData);
  return c.json({ seeded: count, message: count > 0 ? `Seeded ${count} trust profiles` : 'Profiles already seeded' });
}));

app.post('/reset', createHandler(async (c) => {
  await resetTrustData();
  return c.json({ success: true, message: 'Trust system reset. Run /seed to reinitialize.' });
}));

export default app;
