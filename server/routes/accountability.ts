import { Hono } from 'hono';
import {
  getAllProfiles, getProfile, getOrCreateProfile, getConfig, updateConfig,
  seedProfiles, resetData, health, updateProfile,
} from '../accountability/store';
import {
  calculateAgentScore, calculateAllAgentScores, recordApproval, recordCorrection,
  recordFalseEscalation, recordMissedEscalation, recordModelUsage,
  recordFounderRating, recordIncident, getAgentSummary, getFleetSummary,
  scanForCollisions, getFleetWarnings,
} from '../accountability/engine';
import { pauseScheduler, unpauseScheduler, isPaused } from '../accountability/subscriber';
import { seedAccountabilityProfiles as seedData } from '../accountability/seeds';
import {
  startScheduler, stopScheduler, isSchedulerRunning, runImmediateCalculation,
} from '../accountability/subscriber';
import {
  THRESHOLD_LABELS, THRESHOLD_COLORS, THRESHOLD_BADGES,
} from '../accountability/types';
import { z } from 'zod';

const app = new Hono();

app.get('/health', (c) => {
  try {
    const h = health();
    return c.json({ ...h, status: 'healthy', schedulerRunning: isSchedulerRunning() });
  } catch (err) {
    return c.json({ error: 'Accountability system health check failed', status: 'unhealthy' }, 503);
  }
});

app.get('/', (c) => {
  try {
    const profiles = getAllProfiles();
    return c.json({ profiles, total: profiles.length });
  } catch (err) {
    return c.json({ error: `Failed to list profiles: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.get('/summary', (c) => {
  try {
    return c.json(getFleetSummary());
  } catch (err) {
    return c.json({ error: 'Failed to get summary' }, 500);
  }
});

app.get('/config', (c) => {
  try {
    const config = getConfig();
    const { weights, ...rest } = config;
    return c.json({ ...rest, weights, weightSum: Object.values(weights).reduce((a, b) => a + b, 0) });
  } catch (err) {
    return c.json({ error: 'Failed to get config' }, 500);
  }
});

app.put('/config', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const updated = await updateConfig(body);
    const { weights, ...rest } = updated;
    return c.json({ ...rest, weights, weightSum: Object.values(weights).reduce((a, b) => a + b, 0) });
  } catch (err) {
    return c.json({ error: `Failed to update config: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.get('/:agentId', (c) => {
  try {
    const result = getAgentSummary(c.req.param('agentId'));
    if (!result.profile) return c.json({ error: 'Accountability profile not found' }, 404);
    return c.json(result);
  } catch (err) {
    return c.json({ error: 'Failed to get profile' }, 500);
  }
});

app.get('/:agentId/history', (c) => {
  try {
    const limit = Math.min(parseInt(c.req.query('limit') || '30', 10), 365);
    const profile = getProfile(c.req.param('agentId'));
    if (!profile) return c.json({ error: 'Profile not found' }, 404);
    const history = profile.scoreHistory.slice(-limit);
    return c.json({ agentId: profile.agentId, agentName: profile.agentName, history, total: history.length });
  } catch (err) {
    return c.json({ error: 'Failed to get history' }, 500);
  }
});

const RecordEventSchema = z.object({
  agentId: z.string().min(1),
  eventType: z.enum(['approval', 'correction', 'escalation_false', 'escalation_missed', 'model_usage', 'founder_rating', 'incident']),
  value: z.number().optional(),
  severity: z.enum(['critical', 'major', 'minor']).optional(),
  details: z.string().default(''),
});

app.post('/record-event', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const parsed = RecordEventSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
    const { agentId, eventType, value, severity, details } = parsed.data;

    getOrCreateProfile(agentId);

    switch (eventType) {
      case 'approval':
        recordApproval(agentId, value === 1);
        break;
      case 'correction':
        recordCorrection(agentId, value || 0);
        break;
      case 'escalation_false':
        recordFalseEscalation(agentId, details);
        break;
      case 'escalation_missed':
        recordMissedEscalation(agentId, details);
        break;
      case 'model_usage':
        recordModelUsage(agentId, value || 0);
        break;
      case 'founder_rating':
        recordFounderRating(agentId, value || 7);
        break;
      case 'incident':
        recordIncident(agentId, severity || 'minor', details);
        break;
    }

    const snapshot = await calculateAgentScore(agentId);
    return c.json({ success: true, snapshot });
  } catch (err) {
    return c.json({ error: `Failed to record event: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/calculate/:agentId', async (c) => {
  try {
    const snapshot = await calculateAgentScore(c.req.param('agentId'));
    if (!snapshot) return c.json({ error: 'Profile not found' }, 404);
    return c.json({ success: true, snapshot });
  } catch (err) {
    return c.json({ error: `Calculation failed: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/calculate-all', async (c) => {
  try {
    const result = await calculateAllAgentScores();
    return c.json(result);
  } catch (err) {
    return c.json({ error: `Calculation failed: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/seed', async (c) => {
  try {
    const count = await seedProfiles(seedData);
    return c.json({ seeded: count, message: count > 0 ? `Seeded ${count} accountability profiles` : 'Profiles already seeded' });
  } catch (err) {
    return c.json({ error: `Seed failed: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/reset', async (c) => {
  try {
    await resetData();
    return c.json({ success: true, message: 'Accountability system reset. Run /seed to reinitialize.' });
  } catch (err) {
    return c.json({ error: `Reset failed: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/scheduler/start', async (c) => {
  try {
    startScheduler();
    return c.json({ success: true, message: 'Scheduler started' });
  } catch (err) {
    return c.json({ error: `Failed to start scheduler: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/scheduler/stop', async (c) => {
  try {
    stopScheduler();
    return c.json({ success: true, message: 'Scheduler stopped' });
  } catch (err) {
    return c.json({ error: `Failed to stop scheduler: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/scheduler/run-now', async (c) => {
  try {
    const result = await runImmediateCalculation();
    return c.json(result);
  } catch (err) {
    return c.json({ error: `Failed to run calculation: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.get('/warnings', (c) => {
  try {
    const fleet = getFleetWarnings();
    return c.json(fleet);
  } catch (err) {
    return c.json({ error: `Failed to get fleet warnings: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.get('/warnings/:agentId', (c) => {
  try {
    const result = getAgentSummary(c.req.param('agentId'));
    if (!result.profile || !result.snapshot) return c.json({ warnings: [] });
    return c.json({ agentId: result.profile.agentId, agentName: result.profile.agentName, warnings: result.snapshot.scoreWarnings });
  } catch (err) {
    return c.json({ error: `Failed to get agent warnings: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.get('/collisions', (c) => {
  try {
    const collisions = scanForCollisions();
    return c.json({ collisions, total: collisions.length });
  } catch (err) {
    return c.json({ error: `Failed to scan collisions: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.get('/freeze', (c) => {
  try {
    const profiles = getAllProfiles();
    const frozen = profiles.filter((p: any) => p.frozen).map((p: any) => ({ agentId: p.agentId, agentName: p.agentName, frozen: p.frozen }));
    return c.json({ frozen, total: frozen.length, paused: isPaused() });
  } catch (err) {
    return c.json({ error: `Failed to get freeze status: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/freeze/:agentId', async (c) => {
  try {
    const agentId = c.req.param('agentId');
    const profile = await updateProfile(agentId, { frozen: true } as any);
    if (!profile) return c.json({ error: 'Profile not found' }, 404);
    return c.json({ success: true, agentId, frozen: true });
  } catch (err) {
    return c.json({ error: `Failed to freeze agent: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/unfreeze/:agentId', async (c) => {
  try {
    const agentId = c.req.param('agentId');
    const profile = await updateProfile(agentId, { frozen: false } as any);
    if (!profile) return c.json({ error: 'Profile not found' }, 404);
    return c.json({ success: true, agentId, frozen: false });
  } catch (err) {
    return c.json({ error: `Failed to unfreeze agent: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/scheduler/pause', async (c) => {
  try {
    pauseScheduler();
    return c.json({ success: true, paused: true });
  } catch (err) {
    return c.json({ error: `Failed to pause scheduler: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/scheduler/unpause', async (c) => {
  try {
    unpauseScheduler();
    return c.json({ success: true, paused: false });
  } catch (err) {
    return c.json({ error: `Failed to unpause scheduler: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

export default app;
