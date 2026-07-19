import { Hono } from 'hono';
import { trajectoryEngine } from '../agents/advanced/trajectory-engine';
import { REPLAY_MODES } from '../agents/advanced/trajectory-types';

const app = new Hono();

app.get('/health', (c) => {
  return c.json(trajectoryEngine.getHealth());
});

function listHandler(c: any) {
  const agentId = c.req.query('agentId');
  const text = c.req.query('text');
  const eventType = c.req.query('eventType');
  const tags = c.req.queries('tag');
  const dateFrom = c.req.query('dateFrom');
  const dateTo = c.req.query('dateTo');
  const limit = c.req.query('limit');
  const offset = c.req.query('offset');

  const result = trajectoryEngine.listTrajectories({
    agentId: agentId || undefined,
    text: text || undefined,
    eventType: eventType || undefined,
    tags: tags && tags.length > 0 ? tags : undefined,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
    limit: limit ? parseInt(limit, 10) : undefined,
    offset: offset ? parseInt(offset, 10) : undefined,
  });
  return c.json(result);
}

app.get('/', listHandler);
app.get('', listHandler);

app.get('/:id', (c) => {
  const id = c.req.param('id');
  const trajectory = trajectoryEngine.getTrajectory(id);
  if (!trajectory) return c.json({ error: 'Trajectory not found' }, 404);
  return c.json(trajectory);
});

app.post('/', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !Array.isArray(body.events)) {
    return c.json({ error: 'Request body must contain events array' }, 400);
  }
  if (!body.agentId || !body.runId) {
    return c.json({ error: 'agentId and runId are required' }, 400);
  }
  try {
    const record = trajectoryEngine.record(
      body.events,
      body.agentId,
      body.runId,
      body.task,
      body.metadata,
      body.tags
    );
    return c.json(record, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.delete('/:id', (c) => {
  const id = c.req.param('id');
  const deleted = trajectoryEngine.deleteTrajectory(id);
  if (!deleted) return c.json({ error: 'Trajectory not found' }, 404);
  return c.json({ deleted: true });
});

app.post('/:id/export', async (c) => {
  const id = c.req.param('id');
  const json = await trajectoryEngine.exportTrajectory(id);
  if (!json) return c.json({ error: 'Trajectory not found' }, 404);
  return c.json({ json });
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !body.json) {
    return c.json({ error: 'Request body must contain json field' }, 400);
  }
  const result = await trajectoryEngine.importTrajectory(body.json);
  if (!result) return c.json({ error: 'Invalid trajectory JSON' }, 400);
  return c.json(result, 201);
});

app.post('/replay', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !body.trajectoryId) {
    return c.json({ error: 'trajectoryId is required' }, 400);
  }
  const mode = body.mode && REPLAY_MODES.includes(body.mode) ? body.mode : 'step';
  const speed = typeof body.speed === 'number' ? body.speed : 1;
  const result = trajectoryEngine.createReplaySession(body.trajectoryId, mode, speed);
  if (!result) return c.json({ error: 'Trajectory not found' }, 404);
  return c.json(result, 201);
});

app.post('/replay/:sessionId/step', (c) => {
  const sessionId = c.req.param('sessionId');
  const result = trajectoryEngine.replayStep(sessionId);
  if (!result) return c.json({ error: 'Session not found or paused' }, 404);
  return c.json(result);
});

app.post('/replay/:sessionId/auto', (c) => {
  const sessionId = c.req.param('sessionId');
  const results = trajectoryEngine.replayAuto(sessionId);
  if (!results) return c.json({ error: 'Session not found or paused' }, 404);
  return c.json({ steps: results, count: results.length });
});

app.post('/replay/:sessionId/jump', async (c) => {
  const sessionId = c.req.param('sessionId');
  const body = await c.req.json().catch(() => null);
  const position = body?.position ?? 0;
  const result = trajectoryEngine.replayJump(sessionId, position);
  if (!result) return c.json({ error: 'Session not found' }, 404);
  return c.json(result);
});

app.post('/replay/:sessionId/pause', (c) => {
  const sessionId = c.req.param('sessionId');
  const ok = trajectoryEngine.pauseReplay(sessionId);
  if (!ok) return c.json({ error: 'Session not found' }, 404);
  return c.json({ paused: true });
});

app.post('/replay/:sessionId/resume', (c) => {
  const sessionId = c.req.param('sessionId');
  const ok = trajectoryEngine.resumeReplay(sessionId);
  if (!ok) return c.json({ error: 'Session not found' }, 404);
  return c.json({ resumed: true });
});

app.get('/replay/:sessionId', (c) => {
  const sessionId = c.req.param('sessionId');
  const session = trajectoryEngine.getReplaySession(sessionId);
  if (!session) return c.json({ error: 'Session not found' }, 404);
  return c.json(session);
});

app.delete('/replay/:sessionId', (c) => {
  const sessionId = c.req.param('sessionId');
  const deleted = trajectoryEngine.deleteReplaySession(sessionId);
  if (!deleted) return c.json({ error: 'Session not found' }, 404);
  return c.json({ deleted: true });
});

export default app;
