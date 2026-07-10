import { Hono } from 'hono';
import { resolveConflict, manualOverride, getConflicts, getConflict, getStatistics, isValidPriorityLevel, getHealth } from '../priority/engine';
import { createOverride, undoOverride, getOverrides, getHealth as getOverridesHealth } from '../priority/override';
import { PRIORITY_LEVELS } from '../priority/types';
import { createHandler, safeInt } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';

const app = new Hono();

app.post('/resolve', createHandler(async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !body.title || !body.resource || !body.proposals) throw ApiError.badRequest('title, resource, and proposals are required');
  if (!Array.isArray(body.proposals) || body.proposals.length < 2) throw ApiError.badRequest('At least 2 proposals required for a conflict');
  for (const p of body.proposals) {
    if (!p.agentId || !p.suggestedAction || !p.priorityLevel) throw ApiError.badRequest('Each proposal needs agentId, suggestedAction, and priorityLevel');
    if (!isValidPriorityLevel(p.priorityLevel)) throw ApiError.badRequest(`Invalid priorityLevel. Valid: ${PRIORITY_LEVELS.join(', ')}`);
  }
  const conflict = resolveConflict(body.title, body.description || '', body.resource, body.proposals);
  return c.json(conflict);
}));

app.post('/override', createHandler(async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !body.conflictId || !body.chosenAction) throw ApiError.badRequest('conflictId and chosenAction required');
  const conflict = manualOverride(body.conflictId, body.chosenAction, body.reason || 'Founder override');
  if (!conflict) throw ApiError.notFound('Conflict');
  const override = createOverride(body.conflictId, body.overriddenBy || 'founder', body.chosenAction, body.reason || '');
  return c.json({ conflict, override });
}));

app.post('/undo/:id', createHandler(async (c) => {
  const result = undoOverride(c.req.param('id')!);
  if (!result.success) throw ApiError.badRequest(result.reason || 'Undo failed');
  return c.json(result);
}));

app.get('/', createHandler(async (c) => {
  const status = c.req.query('status');
  const conflicts = getConflicts(status || undefined);
  return c.json(conflicts);
}));

app.get('/stats', createHandler(async (c) => {
  return c.json(getStatistics());
}));

app.get('/overrides', createHandler(async (c) => {
  const limit = safeInt(c.req.query('limit'), 50, 1, 500);
  return c.json({ overrides: getOverrides(limit) });
}));

app.get('/levels', (c) => {
  return c.json({
    hierarchy: {
      1: 'security',
      2: 'finance',
      3: 'trust',
      4: 'strategy',
      5: 'growth',
    },
    levels: PRIORITY_LEVELS,
  });
});

app.get('/health', createHandler(async (c) => {
  try {
    const conflictsHealth = getHealth();
    const overridesHealth = getOverridesHealth();
    const allOk = conflictsHealth.ok && overridesHealth.ok;
    return c.json({
      status: allOk ? 'healthy' : 'degraded',
      conflicts: conflictsHealth,
      overrides: overridesHealth,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    throw new ApiError(503, 'SERVICE_UNAVAILABLE', String(err));
  }
}));

app.get('/:id', createHandler(async (c) => {
  const conflict = getConflict(c.req.param('id')!);
  if (!conflict) throw ApiError.notFound('Conflict', c.req.param('id')!);
  return c.json(conflict);
}));

export default app;
