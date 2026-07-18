import { describe, it, expect, beforeEach } from 'bun:test';
import app from '../provider-fusion';
import { fusionEngine, FusionEngine } from '../../agents/advanced/provider-fusion';
import { getProvider } from '../../ai/router';

// We cannot rely on real registered providers in unit tests, so we point the
// fusion engine at local mock providers via configure().
function mockProvider(name: string, output: string) {
  return {
    name,
    generate: async () => ({ content: output, model: 'mock', usage: { input: 0, output: 0 } }),
  };
}

describe('provider-fusion routes', () => {
  beforeEach(() => {
    fusionEngine.reset();
    fusionEngine.updateConfig({ enabled: false, providers: [] });
    fusionEngine.configure({
      resolveProvider: (n) => (n === 'mock-a' ? mockProvider('mock-a', 'Answer A.') : n === 'mock-b' ? mockProvider('mock-b', 'Answer B longer and detailed.') : null),
      synthesize: async (_p: string, parts: string[]) => 'SYN:' + parts.join('|'),
    });
  });

  it('POST /fuse runs fusion and returns answer', async () => {
    const res = await app.request('/fuse', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt: 'q', providers: [{ name: 'mock-a' }, { name: 'mock-b' }] }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.okCount).toBe(2);
    expect(typeof data.answer).toBe('string');
    expect(data.answer.length).toBeGreaterThan(0);
  });

  it('POST /fuse rejects missing prompt', async () => {
    const res = await app.request('/fuse', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
  });

  it('GET /config returns default config', async () => {
    const res = await app.request('/config');
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.enabled).toBe(false);
    expect(data.strategy).toBe('weightedVote');
  });

  it('PUT /config updates config', async () => {
    const res = await app.request('/config', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ enabled: true, strategy: 'longest' }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.enabled).toBe(true);
    expect(data.strategy).toBe('longest');
  });

  it('GET /stats returns stats', async () => {
    const res = await app.request('/stats');
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.totalFusions).toBe(0);
  });

  it('GET /health returns health', async () => {
    const res = await app.request('/health');
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(['healthy', 'degraded', 'critical']).toContain(data.status);
  });

  it('POST /reset clears stats', async () => {
    await app.request('/fuse', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt: 'q', providers: [{ name: 'mock-a' }] }),
    });
    const res = await app.request('/reset', { method: 'POST' });
    expect(res.status).toBe(200);
    const stats = await (await app.request('/stats')).json();
    expect(stats.totalFusions).toBe(0);
  });

  it('GET /export then POST /import round-trips state', async () => {
    await app.request('/fuse', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt: 'q', providers: [{ name: 'mock-a' }] }),
    });
    const exp = await (await app.request('/export')).json();
    const res = await app.request('/import', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ state: exp.state }),
    });
    expect(res.status).toBe(200);
  });

  it('POST /import rejects invalid state', async () => {
    const res = await app.request('/import', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ state: 'not-json' }),
    });
    expect(res.status).toBe(400);
  });
});
