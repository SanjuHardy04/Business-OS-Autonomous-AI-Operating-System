import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { Hono } from 'hono';
import generativeUiRoutes from '../generative-ui';
import { generativeUiEngine } from '../../agents/advanced/generative-ui';

function createApp() {
  const app = new Hono();
  app.route('/api/generative-ui', generativeUiRoutes);
  return app;
}

describe('Generative UI Routes', () => {
  let app: Hono;

  beforeEach(() => {
    app = createApp();
  });

  afterEach(() => {
    // Destroy all sessions between tests to avoid state leakage
    for (const s of generativeUiEngine.listSessions()) {
      generativeUiEngine.destroySession(s.id);
    }
  });

  describe('POST /api/generative-ui/sessions', () => {
    it('creates a session with valid agentId', async () => {
      const res = await app.request('/api/generative-ui/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId: 'test-agent' }),
      });
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.id).toBeTruthy();
      expect(body.agentId).toBe('test-agent');
      expect(body.status).toBe('active');
    });

    it('returns 400 for missing agentId', async () => {
      const res = await app.request('/api/generative-ui/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      expect(res.status).toBe(400);
    });

    it('returns 400 for empty agentId', async () => {
      const res = await app.request('/api/generative-ui/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId: '' }),
      });
      expect(res.status).toBe(400);
    });

    it('returns 400 for invalid JSON', async () => {
      const res = await app.request('/api/generative-ui/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: 'not-json',
      });
      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/generative-ui/sessions', () => {
    it('returns empty array when no sessions', async () => {
      const res = await app.request('/api/generative-ui/sessions');
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual([]);
    });

    it('returns all sessions', async () => {
      generativeUiEngine.createSession('agent-1');
      generativeUiEngine.createSession('agent-2');
      const res = await app.request('/api/generative-ui/sessions');
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toHaveLength(2);
    });

    it('filters by agentId query param', async () => {
      generativeUiEngine.createSession('alice');
      generativeUiEngine.createSession('bob');
      const res = await app.request('/api/generative-ui/sessions?agentId=alice');
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toHaveLength(1);
      expect(body[0].agentId).toBe('alice');
    });
  });

  describe('GET /api/generative-ui/sessions/:id', () => {
    it('returns session by id', async () => {
      const session = generativeUiEngine.createSession('agent-1');
      const res = await app.request(`/api/generative-ui/sessions/${session.id}`);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.id).toBe(session.id);
    });

    it('returns 404 for unknown session', async () => {
      const res = await app.request('/api/generative-ui/sessions/unknown-id');
      expect(res.status).toBe(404);
    });
  });

  describe('PUT /api/generative-ui/sessions/:id', () => {
    it('updates schema and returns session', async () => {
      const session = generativeUiEngine.createSession('agent-1');
      const schema = { type: 'text', props: { content: 'Hello' } };
      const res = await app.request(`/api/generative-ui/sessions/${session.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(schema),
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.schema.type).toBe('text');
    });

    it('returns 400 for invalid schema', async () => {
      const session = generativeUiEngine.createSession('agent-1');
      const res = await app.request(`/api/generative-ui/sessions/${session.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'invalid-type', props: {} }),
      });
      expect(res.status).toBe(400);
    });

    it('returns 404 for destroyed session', async () => {
      const session = generativeUiEngine.createSession('agent-1');
      generativeUiEngine.destroySession(session.id);
      const res = await app.request(`/api/generative-ui/sessions/${session.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'text', props: {} }),
      });
      expect(res.status).toBe(404);
    });

    it('returns 404 for non-existent session', async () => {
      const res = await app.request('/api/generative-ui/sessions/non-existent', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'text', props: {} }),
      });
      expect(res.status).toBe(404);
    });
  });

  describe('DELETE /api/generative-ui/sessions/:id', () => {
    it('destroys an existing session', async () => {
      const session = generativeUiEngine.createSession('agent-1');
      const res = await app.request(`/api/generative-ui/sessions/${session.id}`, {
        method: 'DELETE',
      });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true });
    });

    it('returns 404 for non-existent session', async () => {
      const res = await app.request('/api/generative-ui/sessions/non-existent', {
        method: 'DELETE',
      });
      expect(res.status).toBe(404);
    });
  });

  describe('GET /api/generative-ui/sessions/:id/stream', () => {
    it('returns SSE stream for valid session', async () => {
      const session = generativeUiEngine.createSession('agent-1');
      const res = await app.request(`/api/generative-ui/sessions/${session.id}/stream`);
      expect(res.status).toBe(200);
      expect(res.headers.get('Content-Type')).toBe('text/event-stream');
    });

    it('returns 404 for unknown session', async () => {
      const res = await app.request('/api/generative-ui/sessions/unknown/stream');
      expect(res.status).toBe(404);
    });
  });
});
