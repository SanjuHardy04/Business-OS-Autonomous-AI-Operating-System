import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { join } from 'path';
import { rmSync, mkdirSync } from 'fs';
import { setDataDirOverride, getDataDir } from '../../config';
import { initKeystore } from '../../keystore';

const TEST_ROOT = join('/tmp', '.business-os-test-browser');
const DATA_DIR = join(TEST_ROOT, '.business-os');

beforeAll(() => {
  rmSync(TEST_ROOT, { recursive: true, force: true });
  setDataDirOverride(DATA_DIR);
  mkdirSync(getDataDir(), { recursive: true });
  mkdirSync(join(getDataDir(), 'keys'), { recursive: true });
  mkdirSync(join(getDataDir(), 'config'), { recursive: true });
  initKeystore(join(getDataDir(), 'keys'));
  process.env.BROWSER_ENABLED = 'false';
});

afterAll(() => {
  try {
    rmSync(TEST_ROOT, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
});

describe('Browser Routes', () => {
  it('GET /status returns engine info', async () => {
    const { default: app } = await import('../browser');
    const res = await app.request('/status');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('enabled');
    expect(body).toHaveProperty('engineReady');
    expect(body).toHaveProperty('activeSessions');
    expect(body).toHaveProperty('sessions');
    expect(body).toHaveProperty('config');
    expect(body.engineReady).toBe(false);
    expect(body.activeSessions).toBe(0);
    expect(Array.isArray(body.sessions)).toBe(true);
    expect(body.sessions.length).toBe(0);
  });

  it('GET /status returns config details', async () => {
    const { default: app } = await import('../browser');
    const res = await app.request('/status');
    const body = await res.json();
    expect(body.config).toHaveProperty('maxConcurrentSessions');
    expect(body.config).toHaveProperty('headless');
    expect(body.config).toHaveProperty('viewport');
  });

  it('GET /sessions returns empty list', async () => {
    const { default: app } = await import('../browser');
    const res = await app.request('/sessions');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('count');
    expect(body).toHaveProperty('maxConcurrent');
    expect(body.count).toBe(0);
    expect(Array.isArray(body.sessions)).toBe(true);
  });

  it('POST /init returns 200 regardless of engine state', async () => {
    const { default: app } = await import('../browser');
    const res = await app.request('/init', { method: 'POST' });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('message');
    expect(body).toHaveProperty('ready');
  }, 60000);

  it('POST /shutdown returns success', async () => {
    const { default: app } = await import('../browser');
    const res = await app.request('/shutdown', { method: 'POST' });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.message).toContain('shut down');
  });

  it('POST /sessions/destroy returns error for missing sessionId', async () => {
    const { default: app } = await import('../browser');
    const res = await app.request('/sessions/destroy', {
      method: 'POST',
      body: JSON.stringify({}),
      headers: { 'content-type': 'application/json' },
    });
    expect(res.status).toBe(400);
  });

  it('POST /sessions/destroy is idempotent for unknown session', async () => {
    const { default: app } = await import('../browser');
    const res = await app.request('/sessions/destroy', {
      method: 'POST',
      body: JSON.stringify({ sessionId: 'nonexistent' }),
      headers: { 'content-type': 'application/json' },
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.message).toContain('destroyed');
  });

  it('POST /sessions/destroy-all is safe with no sessions', async () => {
    const { default: app } = await import('../browser');
    const res = await app.request('/sessions/destroy-all', { method: 'POST' });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.message).toContain('All sessions destroyed');
  });

  it('POST /init is idempotent', async () => {
    const { default: app } = await import('../browser');
    const res1 = await app.request('/init', { method: 'POST' });
    const res2 = await app.request('/init', { method: 'POST' });
    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
  });
});
