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
import { createHandler, parseBody, validateBody, safeInt } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';

const app = new Hono();

app.get('/health', createHandler((c) => {
  const h = health();
  return c.json({ ...h, status: 'healthy', schedulerRunning: isSchedulerRunning() });
}));

app.get('/', createHandler((c) => {
  const profiles = getAllProfiles();
  return c.json({ profiles, total: profiles.length });
}));

app.get('/summary', createHandler((c) => {
  return c.json(getFleetSummary());
}));

app.get('/config', createHandler((c) => {
  const config = getConfig();
  const { weights, ...rest } = config;
  return c.json({ ...rest, weights, weightSum: Object.values(weights).reduce((a, b) => a + b, 0) });
}));

app.put('/config', createHandler(async (c) => {
  const body = await parseBody(c);
  if (!body) throw ApiError.badRequest('Invalid JSON body');
  const updated = await updateConfig(body);
  const { weights, ...rest } = updated;
  return c.json({ ...rest, weights, weightSum: Object.values(weights).reduce((a, b) => a + b, 0) });
}));

app.get('/:agentId', createHandler((c) => {
  const result = getAgentSummary(c.req.param('agentId')!);
  if (!result.profile) throw ApiError.notFound('Accountability profile', c.req.param('agentId')!);
  return c.json(result);
}));

app.get('/:agentId/history', createHandler((c) => {
  const limit = safeInt(c.req.query('limit'), 30, 1, 365);
  const profile = getProfile(c.req.param('agentId')!);
  if (!profile) throw ApiError.notFound('Profile', c.req.param('agentId')!);
  const history = profile.scoreHistory.slice(-limit);
  return c.json({ agentId: profile.agentId, agentName: profile.agentName, history, total: history.length });
}));

const RecordEventSchema = z.object({
  agentId: z.string().min(1),
  eventType: z.enum(['approval', 'correction', 'escalation_false', 'escalation_missed', 'model_usage', 'founder_rating', 'incident']),
  value: z.number().optional(),
  severity: z.enum(['critical', 'major', 'minor']).optional(),
  details: z.string().default(''),
});

app.post('/record-event', createHandler(async (c) => {
  const data = await validateBody(c, RecordEventSchema);
  const { agentId, eventType, value, severity, details } = data;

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
}));

app.post('/calculate/:agentId', createHandler(async (c) => {
  const snapshot = await calculateAgentScore(c.req.param('agentId')!);
  if (!snapshot) throw ApiError.notFound('Profile', c.req.param('agentId')!);
  return c.json({ success: true, snapshot });
}));

app.post('/calculate-all', createHandler(async (c) => {
  const result = await calculateAllAgentScores();
  return c.json(result);
}));

app.post('/seed', createHandler(async (c) => {
  const count = await seedProfiles(seedData);
  return c.json({ seeded: count, message: count > 0 ? `Seeded ${count} accountability profiles` : 'Profiles already seeded' });
}));

app.post('/reset', createHandler(async (c) => {
  await resetData();
  return c.json({ success: true, message: 'Accountability system reset. Run /seed to reinitialize.' });
}));

app.post('/scheduler/start', createHandler(async (c) => {
  startScheduler();
  return c.json({ success: true, message: 'Scheduler started' });
}));

app.post('/scheduler/stop', createHandler(async (c) => {
  stopScheduler();
  return c.json({ success: true, message: 'Scheduler stopped' });
}));

app.post('/scheduler/run-now', createHandler(async (c) => {
  const result = await runImmediateCalculation();
  return c.json(result);
}));

app.get('/warnings', createHandler((c) => {
  const fleet = getFleetWarnings();
  return c.json(fleet);
}));

app.get('/warnings/:agentId', createHandler((c) => {
  const result = getAgentSummary(c.req.param('agentId')!);
  if (!result.profile || !result.snapshot) return c.json({ warnings: [] });
  return c.json({ agentId: result.profile.agentId, agentName: result.profile.agentName, warnings: result.snapshot.scoreWarnings });
}));

app.get('/collisions', createHandler((c) => {
  const collisions = scanForCollisions();
  return c.json({ collisions, total: collisions.length });
}));

app.get('/freeze', createHandler((c) => {
  const profiles = getAllProfiles();
  const frozen = profiles.filter((p: any) => p.frozen).map((p: any) => ({ agentId: p.agentId, agentName: p.agentName, frozen: p.frozen }));
  return c.json({ frozen, total: frozen.length, paused: isPaused() });
}));

app.post('/freeze/:agentId', createHandler(async (c) => {
  const agentId = c.req.param('agentId')!;
  const profile = await updateProfile(agentId, { frozen: true } as any);
  if (!profile) throw ApiError.notFound('Profile', agentId);
  return c.json({ success: true, agentId, frozen: true });
}));

app.post('/unfreeze/:agentId', createHandler(async (c) => {
  const agentId = c.req.param('agentId')!;
  const profile = await updateProfile(agentId, { frozen: false } as any);
  if (!profile) throw ApiError.notFound('Profile', agentId);
  return c.json({ success: true, agentId, frozen: false });
}));

app.post('/scheduler/pause', createHandler(async (c) => {
  pauseScheduler();
  return c.json({ success: true, paused: true });
}));

app.post('/scheduler/unpause', createHandler(async (c) => {
  unpauseScheduler();
  return c.json({ success: true, paused: false });
}));

export default app;
