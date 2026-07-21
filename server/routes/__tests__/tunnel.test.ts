import { describe, test, expect, beforeEach, afterEach } from 'bun:test';
import { Hono } from 'hono';
import tunnelRoutes from '../tunnel';
import { tunnelEngine } from '../../tunnel/tunnel-engine';
import { resetStore } from '../../tunnel/tunnel-store';

const app = new Hono().route('/api/tunnel', tunnelRoutes);

beforeEach(() => {
  resetStore();
});

afterEach(() => {
  tunnelEngine.cleanupAll();
});

describe('Tunnel Routes', () => {
  test('GET /list returns empty list initially', async () => {
    const res = await app.fetch(new Request('http://localhost/api/tunnel/list'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.tunnels).toEqual([]);
    expect(body.total).toBe(0);
  });

  test('POST /open creates and starts a tunnel', async () => {
    const res = await app.fetch(
      new Request('http://localhost/api/tunnel/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId: 'agent-1', port: 3000 }),
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.agentId).toBe('agent-1');
    expect(['running', 'error']).toContain(body.status);
  });

  test('POST /open with invalid body returns 400', async () => {
    const res = await app.fetch(
      new Request('http://localhost/api/tunnel/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId: '' }),
      }),
    );
    expect(res.status).toBe(400);
  });

  test('POST /open with missing agentId returns 400', async () => {
    const res = await app.fetch(
      new Request('http://localhost/api/tunnel/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ port: 3000 }),
      }),
    );
    expect(res.status).toBe(400);
  });

  test('GET /:agentId returns tunnel status', async () => {
    // First create a tunnel
    await app.fetch(
      new Request('http://localhost/api/tunnel/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId: 'agent-1', port: 3000 }),
      }),
    );

    const res = await app.fetch(new Request('http://localhost/api/tunnel/agent-1'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.agentId).toBe('agent-1');
  });

  test('GET /:agentId for unknown returns 404', async () => {
    const res = await app.fetch(new Request('http://localhost/api/tunnel/no-such-agent'));
    expect(res.status).toBe(404);
  });

  test('POST /close/:agentId stops a tunnel', async () => {
    // Create tunnel
    await app.fetch(
      new Request('http://localhost/api/tunnel/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId: 'agent-1', port: 3000 }),
      }),
    );

    const res = await app.fetch(
      new Request('http://localhost/api/tunnel/close/agent-1', { method: 'POST' }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.agentId).toBe('agent-1');
    expect(body.status).toBe('stopped');
  });

  test('POST /close/:agentId for unknown returns 404', async () => {
    const res = await app.fetch(
      new Request('http://localhost/api/tunnel/close/no-such-agent', { method: 'POST' }),
    );
    expect(res.status).toBe(404);
  });

  test('GET /health returns system health', async () => {
    const res = await app.fetch(new Request('http://localhost/api/tunnel/health'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('stats');
    expect(body).toHaveProperty('sshAvailable');
  });

  test('POST /reconnect/:agentId triggers reconnect', async () => {
    // Create tunnel first
    await app.fetch(
      new Request('http://localhost/api/tunnel/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId: 'agent-1', port: 3000 }),
      }),
    );

    const res = await app.fetch(
      new Request('http://localhost/api/tunnel/reconnect/agent-1', { method: 'POST' }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.agentId).toBe('agent-1');
  });

  test('POST /reconnect/:agentId for unknown returns 404', async () => {
    const res = await app.fetch(
      new Request('http://localhost/api/tunnel/reconnect/no-such-agent', { method: 'POST' }),
    );
    expect(res.status).toBe(404);
  });
});
