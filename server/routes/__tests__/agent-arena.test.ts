import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { Hono } from 'hono';
import { arenaManager } from '../../agents/advanced/arena/arena-engine';
import { scenarioManager } from '../../agents/advanced/arena/scenarios';
import agentArenaRoutes from '../agent-arena';

function createApp() {
  const app = new Hono();
  app.route('/api/agent-arena', agentArenaRoutes);
  return app;
}

describe('Agent Arena Routes', () => {
  let app: Hono;

  beforeEach(() => {
    arenaManager._reset();
    scenarioManager._reset();
    app = createApp();
  });

  afterEach(() => {
    arenaManager._reset();
    scenarioManager._reset();
  });

  // ── Arena CRUD ──

  it('GET /api/agent-arena returns empty list initially', async () => {
    const res = await app.request('/api/agent-arena');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.arenas).toEqual([]);
    expect(body.total).toBe(0);
  });

  it('POST /api/agent-arena creates an arena', async () => {
    const res = await app.request('/api/agent-arena', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test Arena', mode: 'competitive' }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.name).toBe('Test Arena');
    expect(body.id).toStartWith('arena_');
  });

  it('POST /api/agent-arena returns 400 for missing name', async () => {
    const res = await app.request('/api/agent-arena', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
  });

  it('GET /api/agent-arena/:id returns arena', async () => {
    const created = await app.request('/api/agent-arena', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'A1' }),
    });
    const arena = await created.json();
    const res = await app.request(`/api/agent-arena/${arena.id}`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.name).toBe('A1');
  });

  it('GET /api/agent-arena/:id returns 404 for unknown', async () => {
    const res = await app.request('/api/agent-arena/nonexistent');
    expect(res.status).toBe(404);
  });

  it('DELETE /api/agent-arena/:id deletes arena', async () => {
    const created = await app.request('/api/agent-arena', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'ToDelete' }),
    });
    const arena = await created.json();
    const res = await app.request(`/api/agent-arena/${arena.id}`, { method: 'DELETE' });
    expect(res.status).toBe(200);
    const getRes = await app.request(`/api/agent-arena/${arena.id}`);
    expect(getRes.status).toBe(404);
  });

  it('DELETE /api/agent-arena/:id returns 404 for unknown', async () => {
    const res = await app.request('/api/agent-arena/nonexistent', { method: 'DELETE' });
    expect(res.status).toBe(404);
  });

  // ── Arena Lifecycle ──

  it('POST /api/agent-arena/:id/start starts arena', async () => {
    const created = await app.request('/api/agent-arena', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Arena' }),
    });
    const arena = await created.json();
    const a1 = await app.request(`/api/agent-arena/${arena.id}/participants`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId: 'a1', agentName: 'A1' }),
    });
    const a2 = await app.request(`/api/agent-arena/${arena.id}/participants`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId: 'a2', agentName: 'A2' }),
    });
    const res = await app.request(`/api/agent-arena/${arena.id}/start`, { method: 'POST' });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
  });

  it('POST /api/agent-arena/:id/start returns 400 for < 2 participants', async () => {
    const created = await app.request('/api/agent-arena', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Empty Arena' }),
    });
    const arena = await created.json();
    const res = await app.request(`/api/agent-arena/${arena.id}/start`, { method: 'POST' });
    expect(res.status).toBe(400);
  });

  it('POST /api/agent-arena/:id/end ends arena', async () => {
    const created = await app.request('/api/agent-arena', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Arena' }),
    });
    const arena = await created.json();
    await app.request(`/api/agent-arena/${arena.id}/participants`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId: 'a1', agentName: 'A1' }),
    });
    await app.request(`/api/agent-arena/${arena.id}/participants`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId: 'a2', agentName: 'A2' }),
    });
    await app.request(`/api/agent-arena/${arena.id}/start`, { method: 'POST' });
    const res = await app.request(`/api/agent-arena/${arena.id}/end`, { method: 'POST' });
    expect(res.status).toBe(200);
  });

  it('POST /api/agent-arena/:id/reset resets arena', async () => {
    const created = await app.request('/api/agent-arena', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Arena' }),
    });
    const arena = await created.json();
    const res = await app.request(`/api/agent-arena/${arena.id}/reset`, { method: 'POST' });
    expect(res.status).toBe(200);
  });

  // ── Participants ──

  it('POST /api/agent-arena/:id/participants adds participant', async () => {
    const created = await app.request('/api/agent-arena', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Arena' }),
    });
    const arena = await created.json();
    const res = await app.request(`/api/agent-arena/${arena.id}/participants`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId: 'agent-1', agentName: 'Agent One' }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.agentId).toBe('agent-1');
  });

  it('POST /api/agent-arena/:id/participants returns 400 for missing agentId', async () => {
    const created = await app.request('/api/agent-arena', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Arena' }),
    });
    const arena = await created.json();
    const res = await app.request(`/api/agent-arena/${arena.id}/participants`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
  });

  it('DELETE /api/agent-arena/:id/participants/:pid removes participant', async () => {
    const created = await app.request('/api/agent-arena', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Arena' }),
    });
    const arena = await created.json();
    const add = await app.request(`/api/agent-arena/${arena.id}/participants`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId: 'a1', agentName: 'A1' }),
    });
    const part = await add.json();
    const res = await app.request(`/api/agent-arena/${arena.id}/participants/${part.id}`, { method: 'DELETE' });
    expect(res.status).toBe(200);
  });

  // ── Matches ──

  it('GET /api/agent-arena/:id/matches lists matches', async () => {
    const created = await app.request('/api/agent-arena', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Arena' }),
    });
    const arena = await created.json();
    await app.request(`/api/agent-arena/${arena.id}/participants`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId: 'a1', agentName: 'A1' }),
    });
    await app.request(`/api/agent-arena/${arena.id}/participants`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId: 'a2', agentName: 'A2' }),
    });
    await app.request(`/api/agent-arena/${arena.id}/start`, { method: 'POST' });

    const res = await app.request(`/api/agent-arena/${arena.id}/matches`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.matches.length).toBeGreaterThan(0);
  });

  it('GET /api/agent-arena/:id/matches/:mid gets match details', async () => {
    const created = await app.request('/api/agent-arena', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Arena' }),
    });
    const arena = await created.json();
    await app.request(`/api/agent-arena/${arena.id}/participants`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId: 'a1', agentName: 'A1' }),
    });
    await app.request(`/api/agent-arena/${arena.id}/participants`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId: 'a2', agentName: 'A2' }),
    });
    await app.request(`/api/agent-arena/${arena.id}/start`, { method: 'POST' });
    const listRes = await app.request(`/api/agent-arena/${arena.id}/matches`);
    const list = await listRes.json();
    const matchId = list.matches[0].id;

    const res = await app.request(`/api/agent-arena/${arena.id}/matches/${matchId}`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.id).toBe(matchId);
  });

  it('POST /api/agent-arena/:id/matches/:mid/transcript adds entry', async () => {
    const created = await app.request('/api/agent-arena', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Arena' }),
    });
    const arena = await created.json();
    await app.request(`/api/agent-arena/${arena.id}/participants`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId: 'a1', agentName: 'A1' }),
    });
    await app.request(`/api/agent-arena/${arena.id}/participants`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId: 'a2', agentName: 'A2' }),
    });
    await app.request(`/api/agent-arena/${arena.id}/start`, { method: 'POST' });
    const listRes = await app.request(`/api/agent-arena/${arena.id}/matches`);
    const list = await listRes.json();
    const matchId = list.matches[0].id;

    const res = await app.request(`/api/agent-arena/${arena.id}/matches/${matchId}/transcript`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ participantId: 'p1', content: 'Hello world' }),
    });
    expect(res.status).toBe(200);
  });

  it('POST /api/agent-arena/:id/matches/:mid/judge judges match', async () => {
    const created = await app.request('/api/agent-arena', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Arena' }),
    });
    const arena = await created.json();
    await app.request(`/api/agent-arena/${arena.id}/participants`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId: 'a1', agentName: 'A1' }),
    });
    await app.request(`/api/agent-arena/${arena.id}/participants`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId: 'a2', agentName: 'A2' }),
    });
    await app.request(`/api/agent-arena/${arena.id}/start`, { method: 'POST' });
    const listRes = await app.request(`/api/agent-arena/${arena.id}/matches`);
    const list = await listRes.json();
    const matchId = list.matches[0].id;

    const res = await app.request(`/api/agent-arena/${arena.id}/matches/${matchId}/judge`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scores: [
          { participantId: 'p1', totalPoints: 90, judgeRationale: 'Excellent', dimensions: { logic: 9 } },
          { participantId: 'p2', totalPoints: 70, judgeRationale: 'Good', dimensions: { logic: 7 } },
        ],
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
  });

  // ── Leaderboard ──

  it('GET /api/agent-arena/leaderboard/global returns global leaderboard', async () => {
    const res = await app.request('/api/agent-arena/leaderboard/global');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.entries).toBeDefined();
  });

  it('GET /api/agent-arena/:id/leaderboard returns arena leaderboard', async () => {
    const created = await app.request('/api/agent-arena', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Arena' }),
    });
    const arena = await created.json();
    await app.request(`/api/agent-arena/${arena.id}/participants`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId: 'a1', agentName: 'A1' }),
    });
    await app.request(`/api/agent-arena/${arena.id}/participants`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId: 'a2', agentName: 'A2' }),
    });
    await app.request(`/api/agent-arena/${arena.id}/start`, { method: 'POST' });
    const listRes = await app.request(`/api/agent-arena/${arena.id}/matches`);
    const list = await listRes.json();
    for (const match of list.matches) {
      await app.request(`/api/agent-arena/${arena.id}/matches/${match.id}/judge`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scores: [
            { participantId: match.participantIds[0], totalPoints: 80, judgeRationale: 'Good', dimensions: { x: 8 } },
            { participantId: match.participantIds[1], totalPoints: 70, judgeRationale: 'OK', dimensions: { x: 7 } },
          ],
        }),
      });
    }
    const res = await app.request(`/api/agent-arena/${arena.id}/leaderboard`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.entries.length).toBe(2);
  });

  it('GET /api/agent-arena/leaderboard/agent/:id returns agent stats', async () => {
    const res = await app.request('/api/agent-arena/leaderboard/agent/test-agent');
    expect(res.status).toBe(404);
  });

  // ── Scenarios ──

  it('GET /api/agent-arena/scenarios returns empty list', async () => {
    const res = await app.request('/api/agent-arena/scenarios');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.scenarios).toEqual([]);
  });

  it('POST /api/agent-arena/scenarios creates scenario', async () => {
    const res = await app.request('/api/agent-arena/scenarios', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Debate',
        mode: 'competitive',
        systemPrompt: 'You are a debater.',
        judgeCriteria: ['logic', 'persuasiveness'],
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.name).toBe('Debate');
  });

  it('POST /api/agent-arena/scenarios returns 400 for missing fields', async () => {
    const res = await app.request('/api/agent-arena/scenarios', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Incomplete' }),
    });
    expect(res.status).toBe(400);
  });

  it('GET /api/agent-arena/scenarios/:id returns scenario', async () => {
    const created = await app.request('/api/agent-arena/scenarios', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Scenario', mode: 'competitive', systemPrompt: 'Test', judgeCriteria: ['x'],
      }),
    });
    const scenario = await created.json();
    const res = await app.request(`/api/agent-arena/scenarios/${scenario.id}`);
    expect(res.status).toBe(200);
    expect((await res.json()).name).toBe('Test Scenario');
  });

  it('GET /api/agent-arena/scenarios/:id returns 404 for unknown', async () => {
    const res = await app.request('/api/agent-arena/scenarios/nonexistent');
    expect(res.status).toBe(404);
  });

  it('DELETE /api/agent-arena/scenarios/:id deletes scenario', async () => {
    const created = await app.request('/api/agent-arena/scenarios', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'ToDelete', mode: 'competitive', systemPrompt: 'X', judgeCriteria: ['x'],
      }),
    });
    const s = await created.json();
    const res = await app.request(`/api/agent-arena/scenarios/${s.id}`, { method: 'DELETE' });
    expect(res.status).toBe(200);
  });

  it('DELETE /api/agent-arena/scenarios/:id returns 404 for unknown', async () => {
    const res = await app.request('/api/agent-arena/scenarios/nonexistent', { method: 'DELETE' });
    expect(res.status).toBe(404);
  });
});
