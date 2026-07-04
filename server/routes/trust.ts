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

const app = new Hono();

app.get('/health', (c) => {
  try {
    const h = health();
    return c.json({ ...h, status: 'healthy' });
  } catch (err) {
    return c.json({ error: 'Trust system health check failed', status: 'unhealthy' }, 503);
  }
});

app.get('/', (c) => {
  try {
    const profiles = getAllProfiles();
    return c.json({ profiles, total: profiles.length });
  } catch (err) {
    return c.json({ error: `Failed to list trust profiles: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.get('/stats', (c) => {
  try {
    return c.json(getTrustStats());
  } catch (err) {
    return c.json({ error: 'Failed to get trust stats' }, 500);
  }
});

app.get('/events', (c) => {
  try {
    const agentId = c.req.query('agentId');
    const limit = Math.min(parseInt(c.req.query('limit') || '50', 10), 1000);
    return c.json({ events: getLevelChangeEvents(limit, agentId), total: getLevelChangeEvents(limit, agentId).length });
  } catch (err) {
    return c.json({ error: 'Failed to get trust events' }, 500);
  }
});

app.get('/:agentId', (c) => {
  try {
    const profile = getProfile(c.req.param('agentId'));
    if (!profile) return c.json({ error: 'Trust profile not found' }, 404);
    return c.json(profile);
  } catch (err) {
    return c.json({ error: 'Failed to get trust profile' }, 500);
  }
});

app.get('/:agentId/level', (c) => {
  try {
    const level = getLevel(c.req.param('agentId'));
    return c.json({
      agentId: c.req.param('agentId'),
      level,
      label: TRUST_LEVEL_LABELS[level],
    });
  } catch (err) {
    return c.json({ error: 'Failed to get level' }, 500);
  }
});

app.post('/profile', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const parsed = CreateTrustProfileSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
    const profile = getOrCreateProfile(parsed.data.agentId, parsed.data.agentName);
    return c.json(profile, 201);
  } catch (err) {
    return c.json({ error: `Failed to create trust profile: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.put('/:agentId/config', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const parsed = TrustConfigUpdateSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
    const existing = getProfile(c.req.param('agentId'));
    if (!existing) return c.json({ error: 'Trust profile not found' }, 404);
    const updated = await updateProfile(c.req.param('agentId'), parsed.data as any);
    if (!updated) return c.json({ error: 'Failed to update' }, 500);
    return c.json(updated);
  } catch (err) {
    return c.json({ error: `Failed to update config: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/:agentId/promote', async (c) => {
  try {
    const result = await manualPromote(c.req.param('agentId'));
    return c.json(result);
  } catch (err) {
    return c.json({ error: `Promotion failed: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/:agentId/demote', async (c) => {
  try {
    const result = await manualDemote(c.req.param('agentId'));
    return c.json(result);
  } catch (err) {
    return c.json({ error: `Demotion failed: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/:agentId/record-action', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const parsed = RecordActionSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
    await recordAgentAction(parsed.data.agentId, parsed.data.actionType, parsed.data.approved, parsed.data.details);
    return c.json({ success: true });
  } catch (err) {
    return c.json({ error: `Failed to record action: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/:agentId/check-promotion', async (c) => {
  try {
    const result = await checkPromotion(c.req.param('agentId'));
    return c.json(result);
  } catch (err) {
    return c.json({ error: `Check failed: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/:agentId/check-demotion', async (c) => {
  try {
    const result = await checkDemotion(c.req.param('agentId'));
    return c.json(result);
  } catch (err) {
    return c.json({ error: `Check failed: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/:agentId/evaluate-l5', async (c) => {
  try {
    const result = await evaluateL5Promotion(c.req.param('agentId'));
    return c.json(result);
  } catch (err) {
    return c.json({ error: `Evaluation failed: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/run-checks', async (c) => {
  try {
    const result = await runAllPromotionChecks();
    return c.json(result);
  } catch (err) {
    return c.json({ error: `Run checks failed: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/seed', async (c) => {
  try {
    const count = await seedTrustProfiles(seedData);
    return c.json({ seeded: count, message: count > 0 ? `Seeded ${count} trust profiles` : 'Profiles already seeded' });
  } catch (err) {
    return c.json({ error: `Seed failed: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/reset', async (c) => {
  try {
    await resetTrustData();
    return c.json({ success: true, message: 'Trust system reset. Run /seed to reinitialize.' });
  } catch (err) {
    return c.json({ error: `Reset failed: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

export default app;
