import { describe, it, expect, afterAll, beforeAll, mock } from 'bun:test';

const ORIGINAL_API_KEY = process.env.OBSERVABILITY_API_KEY;

beforeAll(() => {
  // Mock fetch so health check endpoints don't actually hit localhost (hangs on WSL2)
  global.fetch = mock(async () => new Response(JSON.stringify({ status: 'healthy' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })) as unknown as typeof fetch;
});

afterAll(() => {
  if (ORIGINAL_API_KEY) process.env.OBSERVABILITY_API_KEY = ORIGINAL_API_KEY;
  else delete process.env.OBSERVABILITY_API_KEY;
  // Clear require cache for next test file
  delete require.cache[require.resolve('../../routes/observability')];
  delete require.cache[require.resolve('../../observability/health')];
  delete require.cache[require.resolve('../../observability/config')];
  delete (global as any).fetch;
});

describe('Route Auth Enforcement', () => {
  it('returns 401 when API key is set but not provided', async () => {
    process.env.OBSERVABILITY_API_KEY = 'test-secret-key-123';

    // Fresh require to pick up env var
    delete require.cache[require.resolve('../../routes/observability')];
    delete require.cache[require.resolve('../../observability/health')];
    delete require.cache[require.resolve('../../observability/config')];
    const app = require('../../routes/observability').default;

    const res = await app.request('/health');
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.status).toBe('error');
    expect(body.code).toBe('UNAUTHORIZED');
  });

  it('returns 200 when API key is set and provided via header', async () => {
    process.env.OBSERVABILITY_API_KEY = 'test-secret-key-123';

    delete require.cache[require.resolve('../../routes/observability')];
    delete require.cache[require.resolve('../../observability/health')];
    delete require.cache[require.resolve('../../observability/config')];
    const app = require('../../routes/observability').default;

    const res = await app.request('/health', {
      headers: { 'X-Observability-Key': 'test-secret-key-123' },
    });
    expect(res.status).toBe(200);
  });

  it('returns 401 with wrong API key', async () => {
    process.env.OBSERVABILITY_API_KEY = 'real-key';

    delete require.cache[require.resolve('../../routes/observability')];
    delete require.cache[require.resolve('../../observability/health')];
    delete require.cache[require.resolve('../../observability/config')];
    const app = require('../../routes/observability').default;

    const res = await app.request('/health', {
      headers: { 'X-Observability-Key': 'wrong-key' },
    });
    expect(res.status).toBe(401);
  });

  it('returns 200 when no API key is configured (open access)', async () => {
    delete process.env.OBSERVABILITY_API_KEY;

    delete require.cache[require.resolve('../../routes/observability')];
    delete require.cache[require.resolve('../../observability/health')];
    delete require.cache[require.resolve('../../observability/config')];
    const app = require('../../routes/observability').default;

    const res = await app.request('/health');
    expect(res.status).toBe(200);
  });

  it('auth applies to all routes', async () => {
    process.env.OBSERVABILITY_API_KEY = 'test-key';

    delete require.cache[require.resolve('../../routes/observability')];
    delete require.cache[require.resolve('../../observability/health')];
    delete require.cache[require.resolve('../../observability/config')];
    const app = require('../../routes/observability').default;

    const routes = ['/logs', '/costs', '/metrics', '/alerts', '/traces', '/traces/config', '/traces/status', '/errors/types'];
    for (const route of routes) {
      const res = await app.request(route);
      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.code).toBe('UNAUTHORIZED');
    }
  });
});
