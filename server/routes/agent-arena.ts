import { Hono } from 'hono';
import { arenaManager, scenarioManager } from '../agents/advanced/arena';

const app = new Hono();

// ── Arena CRUD (no-param first) ──

app.get('/', (c) => {
  const status = c.req.query('status') as any;
  const mode = c.req.query('mode') as any;
  const arenas = arenaManager.listArenas(status, mode);
  return c.json({ arenas, total: arenas.length });
});

app.post('/', async (c) => {
  const body = await c.req.json<any>().catch(() => null);
  if (!body || !body.name) return c.json({ error: 'name is required' }, 400);
  const arena = arenaManager.createArena({
    name: body.name,
    description: body.description,
    mode: body.mode,
    matchType: body.matchType,
    scenarioId: body.scenarioId,
    config: body.config,
  });
  return c.json(arena, 201);
});

// ── Scenarios (static paths before /:id) ──

app.get('/scenarios', (c) => {
  const mode = c.req.query('mode') as any;
  const scenarios = scenarioManager.listScenarios(mode);
  return c.json({ scenarios, total: scenarios.length });
});

app.post('/scenarios', async (c) => {
  const body = await c.req.json<any>().catch(() => null);
  if (!body || !body.name || !body.mode || !body.systemPrompt || !body.judgeCriteria) {
    return c.json({ error: 'name, mode, systemPrompt, and judgeCriteria are required' }, 400);
  }
  const scenario = scenarioManager.createScenario(body);
  return c.json(scenario, 201);
});

app.get('/scenarios/:id', (c) => {
  const scenario = scenarioManager.getScenario(c.req.param('id'));
  if (!scenario) return c.json({ error: 'Scenario not found' }, 404);
  return c.json(scenario);
});

app.delete('/scenarios/:id', (c) => {
  const ok = scenarioManager.deleteScenario(c.req.param('id'));
  if (!ok) return c.json({ error: 'Scenario not found' }, 404);
  return c.json({ success: true });
});

// ── Global Leaderboard (static paths before /:id) ──

app.get('/leaderboard/global', (c) => {
  const entries = arenaManager.getGlobalLeaderboard();
  return c.json({ entries, totalEntries: entries.length });
});

app.get('/leaderboard/agent/:agentId', (c) => {
  const entry = arenaManager.getAgentStats(c.req.param('agentId'));
  if (!entry) return c.json({ error: 'No stats found for agent' }, 404);
  return c.json(entry);
});

// ── Arena by ID (parameterized) ──

app.get('/:id', (c) => {
  const arena = arenaManager.getArena(c.req.param('id'));
  if (!arena) return c.json({ error: 'Arena not found' }, 404);
  return c.json(arena);
});

app.delete('/:id', (c) => {
  const ok = arenaManager.deleteArena(c.req.param('id'));
  if (!ok) return c.json({ error: 'Arena not found' }, 404);
  return c.json({ success: true });
});

app.post('/:id/start', (c) => {
  const error = arenaManager.startArena(c.req.param('id'));
  if (error) return c.json({ error }, 400);
  return c.json({ success: true });
});

app.post('/:id/end', (c) => {
  const error = arenaManager.endArena(c.req.param('id'));
  if (error) return c.json({ error }, 400);
  return c.json({ success: true });
});

app.post('/:id/reset', (c) => {
  const error = arenaManager.resetArena(c.req.param('id'));
  if (error) return c.json({ error }, 400);
  return c.json({ success: true });
});

// ── Participants ──

app.post('/:id/participants', async (c) => {
  const body = await c.req.json<any>().catch(() => null);
  if (!body || !body.agentId) return c.json({ error: 'agentId is required' }, 400);
  const result = arenaManager.addParticipant(c.req.param('id'), {
    agentId: body.agentId,
    agentName: body.agentName ?? body.agentId,
    teamId: body.teamId,
  });
  if (typeof result === 'string') return c.json({ error: result }, 400);
  return c.json(result, 201);
});

app.delete('/:id/participants/:participantId', (c) => {
  const result = arenaManager.removeParticipant(c.req.param('id'), c.req.param('participantId'));
  if (typeof result === 'string') return c.json({ error: result }, 400);
  return c.json({ success: true });
});

// ── Matches ──

app.get('/:id/matches', (c) => {
  const result = arenaManager.listMatches(c.req.param('id'));
  if (typeof result === 'string') return c.json({ error: result }, 404);
  return c.json({ matches: result, total: result.length });
});

app.get('/:id/matches/:matchId', (c) => {
  const result = arenaManager.getMatch(c.req.param('id'), c.req.param('matchId'));
  if (typeof result === 'string') return c.json({ error: result }, 404);
  if (!result) return c.json({ error: 'Match not found' }, 404);
  return c.json(result);
});

app.post('/:id/matches/:matchId/transcript', async (c) => {
  const body = await c.req.json<any>().catch(() => null);
  if (!body || !body.participantId || body.content === undefined) {
    return c.json({ error: 'participantId and content are required' }, 400);
  }
  const error = arenaManager.addTranscriptEntry(
    c.req.param('id'), c.req.param('matchId'),
    { participantId: body.participantId, content: body.content, metadata: body.metadata },
  );
  if (error) return c.json({ error }, 400);
  return c.json({ success: true });
});

app.post('/:id/matches/:matchId/judge', async (c) => {
  const body = await c.req.json<any>().catch(() => null);
  if (!body || !body.scores) return c.json({ error: 'scores are required' }, 400);
  const error = arenaManager.judgeMatch(c.req.param('id'), c.req.param('matchId'), body);
  if (error) return c.json({ error }, 400);
  return c.json({ success: true });
});

// ── Arena Leaderboard ──

app.get('/:id/leaderboard', (c) => {
  const result = arenaManager.getLeaderboard(c.req.param('id'));
  if (typeof result === 'string') return c.json({ error: result }, 404);
  return c.json({ entries: result, totalEntries: result.length });
});

export default app;
