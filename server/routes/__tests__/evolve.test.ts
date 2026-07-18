import { describe, it, expect, beforeEach } from 'bun:test';
import { Hono } from 'hono';
import { evolutionEngine } from '../evolve';
import evolveRoutes from '../evolve';

function createApp() {
  const app = new Hono();
  app.route('/api/evolve', evolveRoutes);
  return app;
}

describe('Evolve Routes', () => {
  let app: Hono;

  beforeEach(() => {
    evolutionEngine.reset();
    app = createApp();
  });

  describe('POST /api/evolve/:agentId/run', () => {
    it('starts evolution for an agent', async () => {
      const res = await app.request('/api/evolve/agent-1/run', { method: 'POST' });
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.agentId).toBe('agent-1');
      expect(body.status).toBe('running');
      expect(body.genotypes.length).toBeGreaterThan(0);
    });

    it('accepts optional agentConfig body', async () => {
      const res = await app.request('/api/evolve/agent-2/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'claude-3-haiku',
          systemPrompt: 'Be concise',
          toolNames: ['search', 'code'],
          autonomyLevel: 2,
          dailyBudget: 30,
        }),
      });
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.agentId).toBe('agent-2');
    });

    it('returns existing run if already running', async () => {
      const res1 = await app.request('/api/evolve/agent-3/run', { method: 'POST' });
      const res2 = await app.request('/api/evolve/agent-3/run', { method: 'POST' });
      expect(res1.status).toBe(201);
      expect(res2.status).toBe(201);
      const b1 = await res1.json();
      const b2 = await res2.json();
      expect(b2.id).toBe(b1.id);
    });
  });

  describe('GET /api/evolve/:agentId/status', () => {
    it('returns 404 for non-existent agent', async () => {
      const res = await app.request('/api/evolve/no-such-agent/status');
      expect(res.status).toBe(404);
    });

    it('returns status for running evolution', async () => {
      await app.request('/api/evolve/agent-status/run', { method: 'POST' });
      const res = await app.request('/api/evolve/agent-status/status');
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.agentId).toBe('agent-status');
      expect(body.status).toBe('running');
    });
  });

  describe('POST /api/evolve/:agentId/tick', () => {
    it('returns 404 for non-existent agent', async () => {
      const res = await app.request('/api/evolve/no-agent/tick', { method: 'POST' });
      expect(res.status).toBe(404);
    });

    it('advances generation', async () => {
      await app.request('/api/evolve/agent-tick/run', { method: 'POST' });
      const tickRes = await app.request('/api/evolve/agent-tick/tick', { method: 'POST' });
      expect(tickRes.status).toBe(200);
      const body = await tickRes.json();
      expect(body.generation).toBe(1);
    });
  });

  describe('POST /api/evolve/:agentId/deploy', () => {
    it('returns 400 when nothing to deploy', async () => {
      const res = await app.request('/api/evolve/no-agent/deploy', { method: 'POST' });
      expect(res.status).toBe(400);
    });
  });

  describe('POST /api/evolve/:agentId/converge', () => {
    it('returns 404 for non-existent agent', async () => {
      const res = await app.request('/api/evolve/no-agent/converge', { method: 'POST' });
      expect(res.status).toBe(404);
    });

    it('converges a running evolution', async () => {
      await app.request('/api/evolve/agent-conv/run', { method: 'POST' });
      const res = await app.request('/api/evolve/agent-conv/converge', { method: 'POST' });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.status).toBe('converged');
    });
  });

  describe('GET /api/evolve/history', () => {
    it('returns empty array when no evolutions', async () => {
      const res = await app.request('/api/evolve/history');
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual([]);
    });

    it('returns all evolution runs', async () => {
      await app.request('/api/evolve/agent-h1/run', { method: 'POST' });
      await app.request('/api/evolve/agent-h2/run', { method: 'POST' });
      const res = await app.request('/api/evolve/history');
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.length).toBe(2);
    });
  });

  describe('GET /api/evolve/stats', () => {
    it('returns stats object', async () => {
      await app.request('/api/evolve/agent-s1/run', { method: 'POST' });
      const res = await app.request('/api/evolve/stats');
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.totalRuns).toBeGreaterThan(0);
      expect(typeof body.activeRuns).toBe('number');
    });
  });

  describe('GET /api/evolve/health', () => {
    it('returns health object', async () => {
      const res = await app.request('/api/evolve/health');
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toHaveProperty('status');
      expect(body).toHaveProperty('totalRuns');
    });
  });

  describe('GET /api/evolve/config', () => {
    it('returns config object', async () => {
      const res = await app.request('/api/evolve/config');
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toHaveProperty('populationSize');
      expect(body).toHaveProperty('maxGenerations');
    });
  });

  describe('PUT /api/evolve/config', () => {
    it('updates config', async () => {
      const res = await app.request('/api/evolve/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ populationSize: 20, maxGenerations: 50 }),
      });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ success: true });
    });

    it('returns 400 without body', async () => {
      const res = await app.request('/api/evolve/config', { method: 'PUT' });
      expect(res.status).toBe(400);
    });
  });
});
