import { Hono } from 'hono';
import { resolveConflict, manualOverride, getConflicts, getConflict, getStatistics, isValidPriorityLevel, getHealth } from '../priority/engine';
import { createOverride, undoOverride, getOverrides, getHealth as getOverridesHealth } from '../priority/override';
import { PRIORITY_LEVELS } from '../priority/types';

const app = new Hono();

app.post('/resolve', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body || !body.title || !body.resource || !body.proposals) {
      return c.json({ error: 'title, resource, and proposals are required' }, 400);
    }
    if (!Array.isArray(body.proposals) || body.proposals.length < 2) {
      return c.json({ error: 'At least 2 proposals required for a conflict' }, 400);
    }
    for (const p of body.proposals) {
      if (!p.agentId || !p.suggestedAction || !p.priorityLevel) {
        return c.json({ error: 'Each proposal needs agentId, suggestedAction, and priorityLevel' }, 400);
      }
      if (!isValidPriorityLevel(p.priorityLevel)) {
        return c.json({ error: `Invalid priorityLevel. Valid: ${PRIORITY_LEVELS.join(', ')}` }, 400);
      }
    }
    const conflict = resolveConflict(body.title, body.description || '', body.resource, body.proposals);
    return c.json(conflict);
  } catch (err) {
    return c.json({ error: `Resolution failed: ${err instanceof Error ? err.message : 'Unknown error'}` }, 500);
  }
});

app.post('/override', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body || !body.conflictId || !body.chosenAction) {
      return c.json({ error: 'conflictId and chosenAction required' }, 400);
    }
    const conflict = manualOverride(body.conflictId, body.chosenAction, body.reason || 'Founder override');
    if (!conflict) return c.json({ error: 'Conflict not found' }, 404);
    const override = createOverride(body.conflictId, body.overriddenBy || 'founder', body.chosenAction, body.reason || '');
    return c.json({ conflict, override });
  } catch (err) {
    return c.json({ error: `Override failed: ${err instanceof Error ? err.message : 'Unknown error'}` }, 500);
  }
});

app.post('/undo/:id', async (c) => {
  try {
    const result = undoOverride(c.req.param('id'));
    if (!result.success) return c.json(result, 400);
    return c.json(result);
  } catch (err) {
    return c.json({ error: `Undo failed: ${err instanceof Error ? err.message : 'Unknown error'}` }, 500);
  }
});

app.get('/', async (c) => {
  try {
    const status = c.req.query('status');
    const conflicts = getConflicts(status || undefined);
    return c.json(conflicts);
  } catch (err) {
    return c.json({ error: `Failed to list conflicts: ${err instanceof Error ? err.message : 'Unknown error'}` }, 500);
  }
});

app.get('/stats', async (c) => {
  try {
    return c.json(getStatistics());
  } catch (err) {
    return c.json({ error: `Failed to get stats: ${err instanceof Error ? err.message : 'Unknown error'}` }, 500);
  }
});

app.get('/overrides', async (c) => {
  try {
    const limit = parseInt(c.req.query('limit') || '50', 10);
    return c.json({ overrides: getOverrides(isNaN(limit) ? 50 : Math.min(limit, 500)) });
  } catch (err) {
    return c.json({ error: `Failed to list overrides: ${err instanceof Error ? err.message : 'Unknown error'}` }, 500);
  }
});

app.get('/levels', async (c) => {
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

app.get('/health', async (c) => {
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
    return c.json({ status: 'unhealthy', error: String(err) }, 503);
  }
});

app.get('/:id', async (c) => {
  try {
    const conflict = getConflict(c.req.param('id'));
    if (!conflict) return c.json({ error: 'Conflict not found' }, 404);
    return c.json(conflict);
  } catch (err) {
    return c.json({ error: `Failed to get conflict: ${err instanceof Error ? err.message : 'Unknown error'}` }, 500);
  }
});

export default app;
