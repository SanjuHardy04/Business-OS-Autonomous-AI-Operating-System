import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { Hono } from 'hono';
import { existsSync, mkdirSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

const TEST_LOG_DIR = join(tmpdir(), `obs-routes-test-${Date.now()}`);

let app: Hono;

beforeAll(() => {
  if (!existsSync(TEST_LOG_DIR)) mkdirSync(TEST_LOG_DIR, { recursive: true });
  process.env.LOG_DIR = TEST_LOG_DIR;
  process.env.LOG_LEVEL = 'debug';

  const { initLogger, logger } = require('../logger');
  initLogger();
  logger.info('test', 'route test entry', { source: 'test' });
  logger.error('test', 'route error entry', { errCode: 500 });

  app = require('../../routes/observability').default;
});

afterAll(() => {
  rmSync(TEST_LOG_DIR, { recursive: true, force: true });
  delete process.env.LOG_DIR;
  delete process.env.LOG_LEVEL;
});

describe('Observability Routes', () => {
  it('GET /health returns health status', async () => {
    const res = await app.request('/health');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('status');
    expect(body).toHaveProperty('uptime');
    expect(body).toHaveProperty('subsystems');
  });

  it('GET /health/:subsystem returns specific subsystem health', async () => {
    const res = await app.request('/health/memory');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.subsystem).toBe('memory');
  });

  it('GET /health/:subsystem returns 404 for unknown subsystem', async () => {
    const res = await app.request('/health/nonexistent');
    expect(res.status).toBe(404);
  });

  it('GET /logs returns log entries', async () => {
    const res = await app.request('/logs');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('logs');
    expect(body).toHaveProperty('count');
    expect(body.count).toBeGreaterThanOrEqual(1);
  });

  it('GET /logs filters by level', async () => {
    const res = await app.request('/logs?level=error');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.level).toBe('error');
    if (body.count > 0) {
      body.logs.forEach((l: any) => expect(l.l).toBe('error'));
    }
  });

  it('GET /logs enforces limit', async () => {
    const res = await app.request('/logs?limit=1');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.logs.length).toBeLessThanOrEqual(1);
  });

  it('GET /logs with invalid limit returns 400', async () => {
    const res = await app.request('/logs?limit=-1');
    expect(res.status).toBe(400);
  });

  it('GET /metrics returns metrics for all subsystems', async () => {
    const res = await app.request('/metrics');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('metrics');
    expect(body).toHaveProperty('aggregated');
  });

  it('GET /metrics?subsystem=memory returns specific metrics', async () => {
    const { trackRequest } = require('../../observability/metrics');
    trackRequest('memory', 5);

    const res = await app.request('/metrics?subsystem=memory');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.metrics).toHaveProperty('memory');
  });

  it('GET /metrics?subsystem=nonexistent returns 404', async () => {
    const res = await app.request('/metrics?subsystem=nonexistent');
    expect(res.status).toBe(404);
  });

  it('GET /alerts returns active alerts', async () => {
    const { fireAlert } = require('../alerts');
    fireAlert('route_test', 'warning', 'Test alert from routes');

    const res = await app.request('/alerts');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('alerts');
    expect(body).toHaveProperty('stats');
  });

  it('GET /alerts?all=true returns all alerts', async () => {
    const res = await app.request('/alerts?all=true');
    expect(res.status).toBe(200);
  });

  it('GET /alerts filters by severity', async () => {
    const res = await app.request('/alerts?severity=critical');
    expect(res.status).toBe(200);
    const body = await res.json();
    body.alerts.forEach((a: any) => expect(a.severity).toBe('critical'));
  });

  it('POST /alerts/:id/acknowledge acknowledges an alert', async () => {
    const { fireAlert } = require('../alerts');
    const alert = fireAlert('ack_route', 'info', 'Please acknowledge');

    const res = await app.request(`/alerts/${alert.id}/acknowledge`, { method: 'POST' });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
  });

  it('POST /alerts/:id/acknowledge for unknown alert returns 404', async () => {
    const res = await app.request('/alerts/nonexistent/acknowledge', { method: 'POST' });
    expect(res.status).toBe(404);
  });

  it('GET /traces/:traceId returns trace entries', async () => {
    const { logger } = require('../logger');
    logger.info('test', 'trace test', { source: 'trace-test' }, 'trace_testid_001');

    const res = await app.request('/traces/trace_testid_001');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.traceId).toBe('trace_testid_001');
    expect(body.totalEntries).toBeGreaterThanOrEqual(1);
  });

  it('GET /traces/:traceId with invalid format returns 400', async () => {
    const res = await app.request('/traces/invalid_format');
    expect(res.status).toBe(400);
  });

  it('GET /errors/types returns taxonomy', async () => {
    const res = await app.request('/errors/types');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.taxonomy).toHaveProperty('system_error');
    expect(body.taxonomy).toHaveProperty('hallucination');
    expect(body.taxonomy).toHaveProperty('security_event');
  });

  it('POST /errors/classify classifies an error', async () => {
    const res = await app.request('/errors/classify', {
      method: 'POST',
      body: JSON.stringify({ error: 'Hallucination detected', module: 'test' }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.classified.type).toBe('hallucination');
  });

  it('POST /errors/classify without error returns 400', async () => {
    const res = await app.request('/errors/classify', {
      method: 'POST',
      body: JSON.stringify({ module: 'test' }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(400);
  });

  it('GET /costs returns cost entries', async () => {
    const { logCostAttribution } = require('../logger');
    logCostAttribution('dec-route-001', 'agent-005', 'gpt-4o-mini', 100, 200, 0.0006);

    const res = await app.request('/costs');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('costs');
    expect(body.count).toBeGreaterThanOrEqual(1);
  });

  it('GET /costs filters by agentId', async () => {
    const res = await app.request('/costs?agentId=agent-005');
    expect(res.status).toBe(200);
    const body = await res.json();
    body.costs.forEach((c: any) => expect((c.d as any).agentId).toBe('agent-005'));
  });

  it('POST /costs records a cost entry', async () => {
    const res = await app.request('/costs', {
      method: 'POST',
      body: JSON.stringify({
        decisionId: 'dec-post-001',
        agentId: 'agent-099',
        model: 'claude-haiku-4-5',
        tokensIn: 200,
        tokensOut: 300,
        cost: 0.00075,
        traceId: 'trace_cost_test',
      }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.cost).toBe(0.00075);
  });

  it('POST /costs with invalid data returns 400', async () => {
    const res = await app.request('/costs', {
      method: 'POST',
      body: JSON.stringify({ decisionId: 'bad' }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(400);
  });
});
