import { describe, test, expect, beforeEach } from 'bun:test';
import { Hono } from 'hono';
import sandboxSecurityRoutes from '../sandbox-security';
import { resetStore, setSandboxConfig, recordViolation } from '../../agents/security/sandbox-store';
import { resetAllQuotas } from '../../agents/security/sandbox-fs';

const app = new Hono().route('/api/sandbox-security', sandboxSecurityRoutes);

beforeEach(() => {
  resetStore();
  resetAllQuotas();
});

describe('Sandbox Security Routes', () => {
  test('GET /status returns agent states', async () => {
    setSandboxConfig('agent-1', { enabled: true });
    const res = await app.fetch(new Request(`http://localhost/api/sandbox-security/status?agentId=agent-1`));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.agents).toHaveLength(1);
    expect(body.agents[0].agentId).toBe('agent-1');
    expect(body.agents[0].enabled).toBe(true);
  });

  test('GET /status without agentId returns all states', async () => {
    setSandboxConfig('agent-a', { enabled: true });
    setSandboxConfig('agent-b', { enabled: true });
    const res = await app.fetch(new Request(`http://localhost/api/sandbox-security/status`));
    const body = await res.json();
    expect(body.total).toBe(2);
  });

  test('GET /violations returns violations', async () => {
    recordViolation('agent-1', 'path_traversal', 'test violation', 'read');
    const res = await app.fetch(new Request(`http://localhost/api/sandbox-security/violations`));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total).toBe(1);
    expect(body.violations[0].type).toBe('path_traversal');
  });

  test('GET /violations filters by agentId', async () => {
    recordViolation('agent-a', 'path_traversal', 'a', 'read');
    recordViolation('agent-b', 'injection', 'b', 'exec');
    const res = await app.fetch(new Request(`http://localhost/api/sandbox-security/violations?agentId=agent-a`));
    const body = await res.json();
    expect(body.total).toBe(1);
    expect(body.violations[0].agentId).toBe('agent-a');
  });

  test('POST /config updates sandbox config', async () => {
    const res = await app.fetch(
      new Request(`http://localhost/api/sandbox-security/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId: 'agent-1', config: { enabled: true, maxFileBytes: 2048 } }),
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.config.enabled).toBe(true);
    expect(body.config.maxFileBytes).toBe(2048);
  });

  test('POST /config with invalid body returns 400', async () => {
    const res = await app.fetch(
      new Request(`http://localhost/api/sandbox-security/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId: 'agent-1', config: { enabled: 'not-boolean' } }),
      }),
    );
    expect(res.status).toBe(400);
  });

  test('GET /config/:agentId returns config', async () => {
    setSandboxConfig('agent-1', { enabled: false });
    const res = await app.fetch(new Request(`http://localhost/api/sandbox-security/config/agent-1`));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.agentId).toBe('agent-1');
    expect(body.config.enabled).toBe(false);
  });

  test('POST /reset-quota/:agentId resets quota', async () => {
    const res = await app.fetch(
      new Request(`http://localhost/api/sandbox-security/reset-quota/agent-1`, { method: 'POST' }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('quota_reset');
  });
});
