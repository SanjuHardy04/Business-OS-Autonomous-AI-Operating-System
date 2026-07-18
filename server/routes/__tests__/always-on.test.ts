import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { Hono } from 'hono';
import { alwaysOnManager } from '../../agents/advanced/always-on';
import alwaysOnRoutes from '../always-on';

function createApp() {
  const app = new Hono();
  app.route('/api/always-on', alwaysOnRoutes);
  return app;
}

describe('Always-On Routes', () => {
  let app: Hono;

  beforeEach(() => {
    alwaysOnManager.clear();
    app = createApp();
  });

  afterEach(() => {
    alwaysOnManager.clear();
  });

  describe('Config', () => {
    it('GET /api/always-on/config returns default config', async () => {
      const res = await app.request('/api/always-on/config');
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.heartbeatIntervalMs).toBe(30000);
    });

    it('PUT /api/always-on/config updates config', async () => {
      const res = await app.request('/api/always-on/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ heartbeatIntervalMs: 10000 }),
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.heartbeatIntervalMs).toBe(10000);
    });

    it('PUT /api/always-on/config returns 400 for missing body', async () => {
      const res = await app.request('/api/always-on/config', { method: 'PUT' });
      expect(res.status).toBe(400);
    });
  });

  describe('Agents CRUD', () => {
    it('GET /api/always-on/agents returns empty list initially', async () => {
      const res = await app.request('/api/always-on/agents');
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toEqual([]);
    });

    it('POST /api/always-on/agents creates an agent', async () => {
      const res = await app.request('/api/always-on/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'test-agent',
          sourceAgentId: 'agent-1',
          watcher: { type: 'poll', cronExpression: '* * * * *' },
        }),
      });
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.name).toBe('test-agent');
      expect(body.agentId).toBeDefined();
    });

    it('POST /api/always-on/agents returns 400 for invalid body', async () => {
      const res = await app.request('/api/always-on/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: '' }),
      });
      expect(res.status).toBe(400);
    });

    it('POST /api/always-on/agents returns 400 for missing body', async () => {
      const res = await app.request('/api/always-on/agents', { method: 'POST' });
      expect(res.status).toBe(400);
    });

    it('GET /api/always-on/agents/:agentId returns agent by id', async () => {
      const create = await app.request('/api/always-on/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'test-agent',
          sourceAgentId: 'agent-1',
          watcher: { type: 'poll', cronExpression: '* * * * *' },
        }),
      });
      const created = await create.json();
      const res = await app.request(`/api/always-on/agents/${created.agentId}`);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.name).toBe('test-agent');
    });

    it('GET /api/always-on/agents/:agentId returns 404 for unknown', async () => {
      const res = await app.request('/api/always-on/agents/nonexistent');
      expect(res.status).toBe(404);
    });

    it('DELETE /api/always-on/agents/:agentId removes agent', async () => {
      const create = await app.request('/api/always-on/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'test-agent',
          sourceAgentId: 'agent-1',
          watcher: { type: 'poll', cronExpression: '* * * * *' },
        }),
      });
      const created = await create.json();
      const res = await app.request(`/api/always-on/agents/${created.agentId}`, { method: 'DELETE' });
      expect(res.status).toBe(200);
      expect((await res.json()).success).toBe(true);
    });

    it('DELETE /api/always-on/agents/:agentId returns 404 for unknown', async () => {
      const res = await app.request('/api/always-on/agents/nonexistent', { method: 'DELETE' });
      expect(res.status).toBe(404);
    });
  });

  describe('Lifecycle', () => {
    let agentId: string;

    beforeEach(async () => {
      const create = await app.request('/api/always-on/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'lifecycle-agent',
          sourceAgentId: 'agent-1',
          watcher: { type: 'poll', cronExpression: '* * * * *' },
        }),
      });
      agentId = (await create.json()).agentId;
    });

    it('POST /api/always-on/agents/:agentId/start starts an agent', async () => {
      const res = await app.request(`/api/always-on/agents/${agentId}/start`, { method: 'POST' });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.status).toBe('running');
    });

    it('POST /api/always-on/agents/:agentId/stop stops an agent', async () => {
      await app.request(`/api/always-on/agents/${agentId}/start`, { method: 'POST' });
      const res = await app.request(`/api/always-on/agents/${agentId}/stop`, { method: 'POST' });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.status).toBe('stopped');
    });

    it('POST /api/always-on/agents/:agentId/start returns 404 for unknown', async () => {
      const res = await app.request('/api/always-on/agents/nonexistent/start', { method: 'POST' });
      expect(res.status).toBe(404);
    });

    it('POST /api/always-on/agents/:agentId/heartbeat marks heartbeat', async () => {
      await app.request(`/api/always-on/agents/${agentId}/start`, { method: 'POST' });
      const res = await app.request(`/api/always-on/agents/${agentId}/heartbeat`, { method: 'POST' });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.lastHeartbeatAt).toBeDefined();
    });

    it('POST /api/always-on/agents/:agentId/heartbeat returns 404 for unknown', async () => {
      const res = await app.request('/api/always-on/agents/nonexistent/heartbeat', { method: 'POST' });
      expect(res.status).toBe(404);
    });
  });

  describe('Due Agents', () => {
    it('GET /api/always-on/due returns due poll agents', async () => {
      const create = await app.request('/api/always-on/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'poll-agent',
          sourceAgentId: 'agent-1',
          watcher: { type: 'poll', cronExpression: '* * * * *' },
        }),
      });
      const pollAgent = await create.json();
      await app.request(`/api/always-on/agents/${pollAgent.agentId}/start`, { method: 'POST' });
      const res = await app.request('/api/always-on/due');
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.length).toBe(1);
      expect(body[0].name).toBe('poll-agent');
    });
  });

  describe('Stats & Health', () => {
    it('GET /api/always-on/stats returns stats', async () => {
      const res = await app.request('/api/always-on/stats');
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.totalAgents).toBe(0);
    });

    it('GET /api/always-on/health returns health', async () => {
      const res = await app.request('/api/always-on/health');
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.status).toBeDefined();
    });
  });

  describe('Export/Import', () => {
    it('GET /api/always-on/export returns full state', async () => {
      const res = await app.request('/api/always-on/export');
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.config).toBeDefined();
      expect(body.agents).toBeDefined();
    });

    it('POST /api/always-on/import imports state', async () => {
      const exportRes = await app.request('/api/always-on/export');
      const exported = await exportRes.json();
      exported.agents.push({
        agentId: 'imported-1',
        name: 'imported-agent',
        sourceAgentId: 'source-1',
        watcher: { type: 'poll', cronExpression: '* * * * *' },
        status: 'stopped',
        runCount: 0,
        restartCount: 0,
        maxRestarts: 5,
        enabled: true,
        lastHeartbeatAt: null,
        lastRunAt: null,
        lastRunResult: null,
        lastError: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        input: {},
        metadata: {},
      });
      const res = await app.request('/api/always-on/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(exported),
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.agents).toBe(1);
    });
  });
});
