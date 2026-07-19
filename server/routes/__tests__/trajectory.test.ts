import { describe, it, expect, beforeEach } from 'bun:test';
import { Hono } from 'hono';
import { trajectoryEngine } from '../../agents/advanced/trajectory-engine';
import trajectoryRoutes from '../trajectory';

function createApp() {
  const app = new Hono();
  app.route('/api/trajectory', trajectoryRoutes);
  return app;
}

describe('Trajectory Routes', () => {
  let app: Hono;

  beforeEach(() => {
    trajectoryEngine.clear();
    app = createApp();
  });

  it('GET /health returns engine status', async () => {
    const res = await app.request('/api/trajectory/health');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('healthy');
    expect(body.trajectoryCount).toBe(0);
  });

  it('GET / returns empty list', async () => {
    const res = await app.request('/api/trajectory');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total).toBe(0);
    expect(body.trajectories).toEqual([]);
  });

  it('POST / creates a trajectory', async () => {
    const res = await app.request('/api/trajectory', {
      method: 'POST',
      body: JSON.stringify({
        agentId: 'agent-1',
        runId: 'run-1',
        task: 'Test task',
        events: [
          { type: 'text_delta', iteration: 0, timestamp: new Date().toISOString(), data: { delta: 'hello' } },
          { type: 'done', iteration: 0, timestamp: new Date().toISOString(), data: { reason: 'completed' } },
        ],
      }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.id).toBeTruthy();
    expect(body.agentId).toBe('agent-1');
    expect(body.task).toBe('Test task');
  });

  it('POST / rejects missing fields', async () => {
    const res = await app.request('/api/trajectory', {
      method: 'POST',
      body: JSON.stringify({}),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(400);
  });

  it('GET /:id returns a trajectory', async () => {
    const create = await app.request('/api/trajectory', {
      method: 'POST',
      body: JSON.stringify({
        agentId: 'agent-1', runId: 'run-1', task: 'Get me',
        events: [{ type: 'done', iteration: 0, timestamp: new Date().toISOString(), data: { reason: 'completed' } }],
      }),
      headers: { 'Content-Type': 'application/json' },
    });
    const { id } = await create.json();
    const res = await app.request(`/api/trajectory/${id}`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.id).toBe(id);
    expect(body.task).toBe('Get me');
  });

  it('GET /:id returns 404 for missing', async () => {
    const res = await app.request('/api/trajectory/nonexistent');
    expect(res.status).toBe(404);
  });

  it('DELETE /:id deletes a trajectory', async () => {
    const create = await app.request('/api/trajectory', {
      method: 'POST',
      body: JSON.stringify({
        agentId: 'agent-1', runId: 'run-1', task: 'Delete me',
        events: [{ type: 'done', iteration: 0, timestamp: new Date().toISOString(), data: { reason: 'completed' } }],
      }),
      headers: { 'Content-Type': 'application/json' },
    });
    const { id } = await create.json();
    const res = await app.request(`/api/trajectory/${id}`, { method: 'DELETE' });
    expect(res.status).toBe(200);
    expect((await res.json()).deleted).toBe(true);
  });

  it('DELETE /:id returns 404 for missing', async () => {
    const res = await app.request('/api/trajectory/nonexistent', { method: 'DELETE' });
    expect(res.status).toBe(404);
  });

  it('POST /replay creates a replay session', async () => {
    const create = await app.request('/api/trajectory', {
      method: 'POST',
      body: JSON.stringify({
        agentId: 'agent-1', runId: 'run-1', task: 'Replay me',
        events: [
          { type: 'text_delta', iteration: 0, timestamp: new Date().toISOString(), data: { delta: 'a' } },
          { type: 'done', iteration: 0, timestamp: new Date().toISOString(), data: { reason: 'completed' } },
        ],
      }),
      headers: { 'Content-Type': 'application/json' },
    });
    const { id } = await create.json();
    const res = await app.request('/api/trajectory/replay', {
      method: 'POST',
      body: JSON.stringify({ trajectoryId: id, mode: 'step' }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.session).toBeDefined();
    expect(body.session.mode).toBe('step');
    expect(body.trajectory).toBeDefined();
  });

  it('POST /replay rejects missing trajectoryId', async () => {
    const res = await app.request('/api/trajectory/replay', {
      method: 'POST',
      body: JSON.stringify({}),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(400);
  });

  it('POST /replay/:sessionId/step steps through events', async () => {
    const create = await app.request('/api/trajectory', {
      method: 'POST',
      body: JSON.stringify({
        agentId: 'agent-1', runId: 'run-1',
        events: [
          { type: 'text_delta', iteration: 0, timestamp: new Date().toISOString(), data: { delta: 'hi' } },
          { type: 'done', iteration: 0, timestamp: new Date().toISOString(), data: { reason: 'completed' } },
        ],
      }),
      headers: { 'Content-Type': 'application/json' },
    });
    const { id } = await create.json();
    const sessionRes = await app.request('/api/trajectory/replay', {
      method: 'POST',
      body: JSON.stringify({ trajectoryId: id }),
      headers: { 'Content-Type': 'application/json' },
    });
    const { session } = await sessionRes.json();
    const stepRes = await app.request(`/api/trajectory/replay/${session.id}/step`, { method: 'POST' });
    expect(stepRes.status).toBe(200);
    const step = await stepRes.json();
    expect(step.event.type).toBe('text_delta');
  });

  it('POST /replay/:sessionId/auto replays all', async () => {
    const create = await app.request('/api/trajectory', {
      method: 'POST',
      body: JSON.stringify({
        agentId: 'agent-1', runId: 'run-1',
        events: [
          { type: 'text_delta', iteration: 0, timestamp: new Date().toISOString(), data: { delta: 'a' } },
          { type: 'text_delta', iteration: 0, timestamp: new Date().toISOString(), data: { delta: 'b' } },
        ],
      }),
      headers: { 'Content-Type': 'application/json' },
    });
    const { id } = await create.json();
    const sessionRes = await app.request('/api/trajectory/replay', {
      method: 'POST',
      body: JSON.stringify({ trajectoryId: id, mode: 'auto' }),
      headers: { 'Content-Type': 'application/json' },
    });
    const { session } = await sessionRes.json();
    const autoRes = await app.request(`/api/trajectory/replay/${session.id}/auto`, { method: 'POST' });
    expect(autoRes.status).toBe(200);
    const body = await autoRes.json();
    expect(body.count).toBe(2);
  });

  it('POST /replay/:sessionId/pause and resume', async () => {
    const create = await app.request('/api/trajectory', {
      method: 'POST',
      body: JSON.stringify({
        agentId: 'agent-1', runId: 'run-1',
        events: [{ type: 'done', iteration: 0, timestamp: new Date().toISOString(), data: { reason: 'completed' } }],
      }),
      headers: { 'Content-Type': 'application/json' },
    });
    const { id } = await create.json();
    const sessionRes = await app.request('/api/trajectory/replay', {
      method: 'POST',
      body: JSON.stringify({ trajectoryId: id }),
      headers: { 'Content-Type': 'application/json' },
    });
    const { session } = await sessionRes.json();

    const pauseRes = await app.request(`/api/trajectory/replay/${session.id}/pause`, { method: 'POST' });
    expect(pauseRes.status).toBe(200);
    expect((await pauseRes.json()).paused).toBe(true);

    const stepWhilePaused = await app.request(`/api/trajectory/replay/${session.id}/step`, { method: 'POST' });
    expect(stepWhilePaused.status).toBe(404);

    const resumeRes = await app.request(`/api/trajectory/replay/${session.id}/resume`, { method: 'POST' });
    expect(resumeRes.status).toBe(200);
    expect((await resumeRes.json()).resumed).toBe(true);
  });

  it('GET /replay/:sessionId returns session', async () => {
    const create = await app.request('/api/trajectory', {
      method: 'POST',
      body: JSON.stringify({
        agentId: 'agent-1', runId: 'run-1',
        events: [{ type: 'done', iteration: 0, timestamp: new Date().toISOString(), data: { reason: 'completed' } }],
      }),
      headers: { 'Content-Type': 'application/json' },
    });
    const { id } = await create.json();
    const sessionRes = await app.request('/api/trajectory/replay', {
      method: 'POST',
      body: JSON.stringify({ trajectoryId: id }),
      headers: { 'Content-Type': 'application/json' },
    });
    const { session } = await sessionRes.json();
    const getRes = await app.request(`/api/trajectory/replay/${session.id}`);
    expect(getRes.status).toBe(200);
    expect((await getRes.json()).id).toBe(session.id);
  });

  it('DELETE /replay/:sessionId deletes session', async () => {
    const create = await app.request('/api/trajectory', {
      method: 'POST',
      body: JSON.stringify({
        agentId: 'agent-1', runId: 'run-1',
        events: [{ type: 'done', iteration: 0, timestamp: new Date().toISOString(), data: { reason: 'completed' } }],
      }),
      headers: { 'Content-Type': 'application/json' },
    });
    const { id } = await create.json();
    const sessionRes = await app.request('/api/trajectory/replay', {
      method: 'POST',
      body: JSON.stringify({ trajectoryId: id }),
      headers: { 'Content-Type': 'application/json' },
    });
    const { session } = await sessionRes.json();
    const delRes = await app.request(`/api/trajectory/replay/${session.id}`, { method: 'DELETE' });
    expect(delRes.status).toBe(200);
    expect((await delRes.json()).deleted).toBe(true);
  });

  it('POST /:id/export exports trajectory', async () => {
    const create = await app.request('/api/trajectory', {
      method: 'POST',
      body: JSON.stringify({
        agentId: 'agent-1', runId: 'run-1',
        events: [{ type: 'done', iteration: 0, timestamp: new Date().toISOString(), data: { reason: 'completed' } }],
      }),
      headers: { 'Content-Type': 'application/json' },
    });
    const { id } = await create.json();
    const exportRes = await app.request(`/api/trajectory/${id}/export`, { method: 'POST' });
    expect(exportRes.status).toBe(200);
    const body = await exportRes.json();
    expect(body.json).toBeTruthy();
    expect(body.json).toContain('agent-1');
  });

  it('POST /import imports trajectory', async () => {
    const create = await app.request('/api/trajectory', {
      method: 'POST',
      body: JSON.stringify({
        agentId: 'agent-1', runId: 'run-1',
        events: [{ type: 'done', iteration: 0, timestamp: new Date().toISOString(), data: { reason: 'completed' } }],
      }),
      headers: { 'Content-Type': 'application/json' },
    });
    const { id } = await create.json();
    const exportRes = await app.request(`/api/trajectory/${id}/export`, { method: 'POST' });
    const { json } = await exportRes.json();

    trajectoryEngine.clear();
    const importRes = await app.request('/api/trajectory/import', {
      method: 'POST',
      body: JSON.stringify({ json }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(importRes.status).toBe(201);
    const imported = await importRes.json();
    expect(imported.agentId).toBe('agent-1');
  });

  it('POST /import rejects invalid JSON', async () => {
    const res = await app.request('/api/trajectory/import', {
      method: 'POST',
      body: JSON.stringify({ json: 'invalid' }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(400);
  });

  it('POST /replay/:sessionId/jump jumps to position', async () => {
    const create = await app.request('/api/trajectory', {
      method: 'POST',
      body: JSON.stringify({
        agentId: 'agent-1', runId: 'run-1',
        events: [
          { type: 'text_delta', iteration: 0, timestamp: new Date().toISOString(), data: { delta: 'a' } },
          { type: 'tool_call', iteration: 1, timestamp: new Date().toISOString(), data: { name: 'test', toolCallId: 'tc-1' } },
          { type: 'tool_result', iteration: 1, timestamp: new Date().toISOString(), data: { name: 'test', toolCallId: 'tc-1', result: 'ok' } },
          { type: 'done', iteration: 2, timestamp: new Date().toISOString(), data: { reason: 'completed' } },
        ],
      }),
      headers: { 'Content-Type': 'application/json' },
    });
    const { id } = await create.json();
    const sessionRes = await app.request('/api/trajectory/replay', {
      method: 'POST',
      body: JSON.stringify({ trajectoryId: id, mode: 'jump' }),
      headers: { 'Content-Type': 'application/json' },
    });
    const { session } = await sessionRes.json();
    const jumpRes = await app.request(`/api/trajectory/replay/${session.id}/jump`, {
      method: 'POST',
      body: JSON.stringify({ position: 2 }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(jumpRes.status).toBe(200);
    const step = await jumpRes.json();
    expect(step.event.type).toBe('tool_result');
    expect(step.currentPosition).toBe(2);
  });

  it('GET / lists with query params', async () => {
    await app.request('/api/trajectory', {
      method: 'POST',
      body: JSON.stringify({
        agentId: 'agent-a', runId: 'r1', task: 'Alpha',
        events: [{ type: 'done', iteration: 0, timestamp: new Date().toISOString(), data: { reason: 'completed' } }],
      }),
      headers: { 'Content-Type': 'application/json' },
    });
    await app.request('/api/trajectory', {
      method: 'POST',
      body: JSON.stringify({
        agentId: 'agent-b', runId: 'r2', task: 'Beta',
        events: [{ type: 'done', iteration: 0, timestamp: new Date().toISOString(), data: { reason: 'completed' } }],
      }),
      headers: { 'Content-Type': 'application/json' },
    });

    const res = await app.request('/api/trajectory?agentId=agent-a');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total).toBe(1);
    expect(body.trajectories[0].agentId).toBe('agent-a');
  });
});
