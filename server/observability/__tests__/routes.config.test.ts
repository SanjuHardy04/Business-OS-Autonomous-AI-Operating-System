import { describe, it, expect, afterAll } from 'bun:test';

const ORIGINAL_CONFIG_WRITE = process.env.OBSERVABILITY_CONFIG_WRITE;

afterAll(() => {
  if (ORIGINAL_CONFIG_WRITE !== undefined) process.env.OBSERVABILITY_CONFIG_WRITE = ORIGINAL_CONFIG_WRITE;
  else delete process.env.OBSERVABILITY_CONFIG_WRITE;
  delete require.cache[require.resolve('../../routes/observability')];
  delete require.cache[require.resolve('../../observability/tracing')];
});

describe('Config Gating', () => {
  it('POST /traces/config returns 200 when OBSERVABILITY_CONFIG_WRITE is not set (default)', async () => {
    delete process.env.OBSERVABILITY_CONFIG_WRITE;
    delete require.cache[require.resolve('../../routes/observability')];
    delete require.cache[require.resolve('../../observability/tracing')];
    const app = require('../../routes/observability').default;

    const res = await app.request('/traces/config', {
      method: 'POST',
      body: JSON.stringify({ sampleRate: 0.5 }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.config.sampleRate).toBe(0.5);

    // Reset
    await app.request('/traces/config', {
      method: 'POST',
      body: JSON.stringify({ sampleRate: 1 }),
      headers: { 'Content-Type': 'application/json' },
    });
  });

  it('POST /traces/config returns 403 when OBSERVABILITY_CONFIG_WRITE=false', async () => {
    process.env.OBSERVABILITY_CONFIG_WRITE = 'false';

    delete require.cache[require.resolve('../../routes/observability')];
    delete require.cache[require.resolve('../../observability/tracing')];
    const app = require('../../routes/observability').default;

    const res = await app.request('/traces/config', {
      method: 'POST',
      body: JSON.stringify({ enabled: false }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.status).toBe('error');
    expect(body.code).toBe('CONFIG_WRITE_DISABLED');
  });

  it('GET /traces/config still works when write is disabled', async () => {
    process.env.OBSERVABILITY_CONFIG_WRITE = 'false';

    delete require.cache[require.resolve('../../routes/observability')];
    delete require.cache[require.resolve('../../observability/tracing')];
    const app = require('../../routes/observability').default;

    const res = await app.request('/traces/config');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.config).toHaveProperty('enabled');
  });

  it('POST /traces/config returns 200 when OBSERVABILITY_CONFIG_WRITE=true', async () => {
    process.env.OBSERVABILITY_CONFIG_WRITE = 'true';

    delete require.cache[require.resolve('../../routes/observability')];
    delete require.cache[require.resolve('../../observability/tracing')];
    const app = require('../../routes/observability').default;

    const res = await app.request('/traces/config', {
      method: 'POST',
      body: JSON.stringify({ maxSpansInMemory: 5000 }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.config.maxSpansInMemory).toBe(5000);
  });
});
