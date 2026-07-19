import { describe, it, expect, beforeEach } from 'bun:test';
import { Hono } from 'hono';
import { blueprintSystem } from '../../agents/blueprint';
import { agentConfigStore } from '../../agents/agent-config-store';
import blueprintCatalogRoutes from '../blueprint-catalog';

function createApp() {
  const app = new Hono();
  app.route('/api/blueprint-catalog', blueprintCatalogRoutes);
  return app;
}

describe('Blueprint Catalog Routes', () => {
  let app: Hono;

  beforeEach(() => {
    agentConfigStore.reset();
    blueprintSystem.reset();
    app = createApp();
  });

  it('GET / returns all blueprints', async () => {
    const res = await app.request('/api/blueprint-catalog');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total).toBe(7);
    expect(body.items).toHaveLength(7);
  });

  it('GET /?category=support filters by category', async () => {
    const res = await app.request('/api/blueprint-catalog?category=support');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total).toBe(1);
    expect(body.items[0].id).toBe('customer-support-standard');
  });

  it('GET /search?q=monitor finds matching blueprints', async () => {
    const res = await app.request('/api/blueprint-catalog/search?q=monitor');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total).toBeGreaterThan(0);
    expect(body.items.some((e: any) => e.id === 'monitor')).toBe(true);
  });

  it('GET /search respects limit', async () => {
    const res = await app.request('/api/blueprint-catalog/search?limit=2');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items).toHaveLength(2);
  });

  it('GET /:name returns a blueprint by id', async () => {
    const res = await app.request('/api/blueprint-catalog/data-analyst');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.id).toBe('data-analyst');
    expect(body.name).toBe('Data Analyst');
  });

  it('GET /:name returns 404 for unknown', async () => {
    const res = await app.request('/api/blueprint-catalog/nonexistent');
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toContain('not found');
  });

  it('POST /deploy deploys a blueprint', async () => {
    const res = await app.request('/api/blueprint-catalog/deploy', {
      method: 'POST',
      body: JSON.stringify({ name: 'customer-support-standard' }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.status).toBe('deployed');
    expect(body.agentId).toBeTruthy();
  });

  it('POST /deploy returns 400 for missing body', async () => {
    const res = await app.request('/api/blueprint-catalog/deploy', {
      method: 'POST',
      body: JSON.stringify({}),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(400);
  });

  it('POST /deploy returns 400 for invalid body', async () => {
    const res = await app.request('/api/blueprint-catalog/deploy', {
      method: 'POST',
      body: JSON.stringify({ name: '' }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(400);
  });

  it('POST /deploy returns 409 for duplicate deploy', async () => {
    await app.request('/api/blueprint-catalog/deploy', {
      method: 'POST',
      body: JSON.stringify({ name: 'data-analyst' }),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await app.request('/api/blueprint-catalog/deploy', {
      method: 'POST',
      body: JSON.stringify({ name: 'data-analyst' }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.status).toBe('failed');
  });

  it('GET /recommend returns recommendations', async () => {
    const res = await app.request('/api/blueprint-catalog/recommend?task=code+review');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);
    expect(body.length).toBeGreaterThan(0);
  });

  it('GET /recommend respects limit', async () => {
    const res = await app.request('/api/blueprint-catalog/recommend?task=help&limit=1');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveLength(1);
  });
});
