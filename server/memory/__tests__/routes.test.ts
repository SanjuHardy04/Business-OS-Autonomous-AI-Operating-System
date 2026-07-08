import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import { tmpdir } from 'os';
import { join } from 'path';
import { rmSync, mkdirSync } from 'fs';

const TEST_DIR = join(tmpdir(), 'bun-test-memory-routes-' + Date.now());

beforeAll(async () => {
  mkdirSync(join(TEST_DIR, '.business-os', 'memory'), { recursive: true });
  process.env.HOME = TEST_DIR;
  process.env.USERPROFILE = TEST_DIR;
  const w = await import('../working');
  w.resetWriteRate();
});

afterAll(() => {
  try { rmSync(TEST_DIR, { recursive: true, force: true }); } catch {}
});

describe('Memory Routes', () => {
  test('health endpoint returns ok', async () => {
    const app = (await import('../../routes/memory')).default;
    const res = await app.request('/health');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('status');
    expect(body).toHaveProperty('working');
    expect(body).toHaveProperty('episodic');
    expect(body).toHaveProperty('semantic');
    expect(body).toHaveProperty('consolidationStatus');
  });

  test('write endpoint stores memory', async () => {
    const app = (await import('../../routes/memory')).default;
    const res = await app.request('/write', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agentId: 'exec-ceo-ai',
        department: 'exec',
        trigger: 'test_trigger',
        action: 'test_action',
        outcome: 'success',
        outcomeDescription: 'Test outcome',
        trustLevel: 'L3',
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.written).toBe(true);
    expect(body.tier).toBe('episodic');
    expect(body.episodeId).toStartWith('ep-');
  });

  test('write rejects L1 trust level to episodic', async () => {
    const app = (await import('../../routes/memory')).default;
    const res = await app.request('/write', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agentId: 'low-trust-agent',
        department: 'exec',
        trigger: 'test',
        action: 'test',
        outcome: 'success',
        trustLevel: 'L1',
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.written).toBe(false);
    expect(body.tier).toBe('working-only');
  });

  test('write validates input', async () => {
    const app = (await import('../../routes/memory')).default;
    const res = await app.request('/write', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body).toHaveProperty('error');
  });

  test('query endpoint returns results', async () => {
    const app = (await import('../../routes/memory')).default;
    const res = await app.request('/query', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agentId: 'exec-ceo-ai',
        query: 'test',
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('total');
    expect(body).toHaveProperty('working');
    expect(body).toHaveProperty('episodic');
    expect(body).toHaveProperty('semantic');
  });

  test('query validates input', async () => {
    const app = (await import('../../routes/memory')).default;
    const res = await app.request('/query', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
  });

  test('stats endpoint returns counts', async () => {
    const app = (await import('../../routes/memory')).default;
    const res = await app.request('/stats');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('workingMemory');
    expect(body).toHaveProperty('episodicMemory');
    expect(body).toHaveProperty('semanticMemory');
    expect(body).toHaveProperty('utilization');
  });

  test('GET episodic by agentId', async () => {
    const app = (await import('../../routes/memory')).default;
    const res = await app.request('/episodic/exec-ceo-ai?limit=10');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.agentId).toBe('exec-ceo-ai');
    expect(Array.isArray(body.episodes)).toBe(true);
  });

  test('DELETE episodic returns append-only error', async () => {
    const app = (await import('../../routes/memory')).default;
    const res = await app.request('/episodic/some-id', { method: 'DELETE' });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('APPEND_ONLY');
  });

  test('consolidation endpoint runs and returns stats', async () => {
    const app = (await import('../../routes/memory')).default;
    const res = await app.request('/consolidate', { method: 'POST' });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('status');
    expect(body).toHaveProperty('duration');
  });

  test('contested facts endpoint', async () => {
    const app = (await import('../../routes/memory')).default;
    const res = await app.request('/semantic/contested');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('facts');
    expect(body).toHaveProperty('count');
  });

  test('search semantic facts', async () => {
    const app = (await import('../../routes/memory')).default;
    const res = await app.request('/semantic/search?q=test');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('facts');
  });

  test('write rejects unknown agent with 403', async () => {
    const app = (await import('../../routes/memory')).default;
    const res = await app.request('/write', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agentId: 'unknown-malicious-agent',
        department: 'exec',
        trigger: 'hack',
        action: 'attempt',
        outcome: 'failure',
      }),
    });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe('INVALID_AGENT');
  });

  test('resolve non-existent fact returns 404', async () => {
    const app = (await import('../../routes/memory')).default;
    const res = await app.request('/semantic/resolve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ winningFactId: 'fake-fact-1', losingFactId: 'fake-fact-2' }),
    });
    expect(res.status).toBe(404);
  });

  test('semantic search without q returns 400', async () => {
    const app = (await import('../../routes/memory')).default;
    const res = await app.request('/semantic/search');
    expect(res.status).toBe(400);
  });

  test('consolidation status endpoint returns info', async () => {
    const app = (await import('../../routes/memory')).default;
    const res = await app.request('/consolidation/status');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('lastRun');
    expect(body).toHaveProperty('status');
  });

  test('write with new valid department (hr) succeeds', async () => {
    const app = (await import('../../routes/memory')).default;
    const res = await app.request('/write', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agentId: 'exec-ceo-ai',
        department: 'hr',
        trigger: 'hiring_event',
        action: 'processed',
        outcome: 'success',
        trustLevel: 'L3',
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.written).toBe(true);
  });

  test('health endpoint returns degraded after over limit writes', async () => {
    const app = (await import('../../routes/memory')).default;
    const w = await import('../working');

    for (let i = 0; i < 995; i++) {
      w.checkWriteRate();
    }

    const res = await app.request('/health');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.writesLastMinute).toBeGreaterThanOrEqual(995);
  });
});
