import { describe, it, expect, beforeEach } from 'bun:test';
import { Hono } from 'hono';
import { agentConfigStore } from '../../agents/agent-config-store';
import skillsRoutes from '../skills';
import type { AgentConfig } from '../../agents/agent-config-types';

const TEST_AGENT: AgentConfig = {
  id: 'test-agent',
  name: 'Test Agent',
  role: 'Testing purposes',
  model: 'claude-sonnet-4',
  autonomyLevel: 2,
  tier: 'worker',
  departmentId: 'engineering',
  dailyBudget: 50,
  icon: '🤖',
  accentColor: 'teal',
  systemPrompt: 'You are a test agent.',
  toolNames: ['search', 'calculate'],
  useSystemKey: true,
};

function createApp() {
  const app = new Hono();
  app.route('/api/skills', skillsRoutes);
  return app;
}

describe('Skills Routes', () => {
  let app: Hono;

  beforeEach(() => {
    agentConfigStore.reset();
    app = createApp();
  });

  it('GET / returns all skills', async () => {
    const res = await app.request('/api/skills');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total).toBe(7);
    expect(body.items).toHaveLength(7);
  });

  it('GET /?category=devops filters by category', async () => {
    const res = await app.request('/api/skills?category=devops');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total).toBe(1);
    expect(body.items[0].manifest.id).toBe('monitoring');
  });

  it('GET /search?q=monitor finds matching skills', async () => {
    const res = await app.request('/api/skills/search?q=monitor');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total).toBeGreaterThan(0);
    expect(body.items.some((s: any) => s.manifest.id === 'monitoring')).toBe(true);
  });

  it('GET /search respects limit', async () => {
    const res = await app.request('/api/skills/search?limit=2');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items).toHaveLength(2);
  });

  it('GET /:id returns a skill by id', async () => {
    const res = await app.request('/api/skills/report-writing');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.manifest.id).toBe('report-writing');
    expect(body.manifest.name).toBe('Report Writing');
  });

  it('GET /:id returns 404 for unknown', async () => {
    const res = await app.request('/api/skills/nonexistent');
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toContain('not found');
  });

  it('POST /install installs a skill', async () => {
    agentConfigStore.save(TEST_AGENT);
    const res = await app.request('/api/skills/install', {
      method: 'POST',
      body: JSON.stringify({ agentId: 'test-agent', skillId: 'report-writing' }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.status).toBe('installed');
    expect(body.skillName).toBe('Report Writing');
  });

  it('POST /install returns 400 for missing body', async () => {
    const res = await app.request('/api/skills/install', {
      method: 'POST',
      body: JSON.stringify({}),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(400);
  });

  it('POST /install returns 400 for invalid body', async () => {
    const res = await app.request('/api/skills/install', {
      method: 'POST',
      body: JSON.stringify({ agentId: '', skillId: '' }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(400);
  });

  it('POST /install returns 409 if skill already installed', async () => {
    agentConfigStore.save(TEST_AGENT);
    await app.request('/api/skills/install', {
      method: 'POST',
      body: JSON.stringify({ agentId: 'test-agent', skillId: 'report-writing' }),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await app.request('/api/skills/install', {
      method: 'POST',
      body: JSON.stringify({ agentId: 'test-agent', skillId: 'report-writing' }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(409);
  });

  it('POST /uninstall uninstalls a skill', async () => {
    agentConfigStore.save(TEST_AGENT);
    await app.request('/api/skills/install', {
      method: 'POST',
      body: JSON.stringify({ agentId: 'test-agent', skillId: 'report-writing' }),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await app.request('/api/skills/uninstall', {
      method: 'POST',
      body: JSON.stringify({ agentId: 'test-agent', skillId: 'report-writing' }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('uninstalled');
  });

  it('POST /uninstall returns 409 if skill not installed', async () => {
    agentConfigStore.save(TEST_AGENT);
    const res = await app.request('/api/skills/uninstall', {
      method: 'POST',
      body: JSON.stringify({ agentId: 'test-agent', skillId: 'report-writing' }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(409);
  });

  it('GET /recommend returns recommendations', async () => {
    const res = await app.request('/api/skills/recommend?task=code+review');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);
    expect(body.length).toBeGreaterThan(0);
  });

  it('GET /recommend respects limit', async () => {
    const res = await app.request('/api/skills/recommend?task=help&limit=1');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveLength(1);
  });

  it('GET /installed returns install count', async () => {
    const res = await app.request('/api/skills/installed');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total).toBe(0);
  });

  it('GET /installed?agentId= returns installed skills for agent', async () => {
    agentConfigStore.save(TEST_AGENT);
    await app.request('/api/skills/install', {
      method: 'POST',
      body: JSON.stringify({ agentId: 'test-agent', skillId: 'report-writing' }),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await app.request('/api/skills/installed?agentId=test-agent');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total).toBe(1);
    expect(body.items[0].manifest.id).toBe('report-writing');
  });
});
