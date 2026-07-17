import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Hono } from 'hono';
import agentHealthRoutes from '../agent-health';
import { agentHealthMonitor } from '../../agents/advanced/health-score';
import { agentQueue } from '../../agents/queue';
import { agentPerformanceAnalytics } from '../../agents/advanced/analytics';

beforeEach(() => {
  agentHealthMonitor.resetAgent('test-agent-1');
  agentHealthMonitor.resetAgent('test-agent-2');
  agentQueue.clear();
  agentPerformanceAnalytics.clear();
});

afterEach(() => {
  agentHealthMonitor.removeAgent('test-agent-1');
  agentHealthMonitor.removeAgent('test-agent-2');
  agentQueue.clear();
  agentPerformanceAnalytics.clear();
});

describe('agent-health REST endpoints', () => {
  it('GET / returns empty array when no agents tracked', async () => {
    const app = new Hono().route('/', agentHealthRoutes);
    const res = await app.request('/');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual([]);
  });

  it('GET / returns scores for tracked agents', async () => {
    agentHealthMonitor.recordRun('test-agent-1', true, 100, 0.05);
    agentHealthMonitor.recordRun('test-agent-2', true, 200, 0.03);

    const app = new Hono().route('/', agentHealthRoutes);
    const res = await app.request('/');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.length).toBe(2);
    expect(body[0].agentId).toBe('test-agent-1');
    expect(body[0].score).toBeGreaterThan(0);
    expect(body[0].status).toBeDefined();
  });

  it('GET /?status=healthy filters by status', async () => {
    agentHealthMonitor.recordRun('test-agent-1', true, 100, 0.05);
    agentHealthMonitor.recordRun('test-agent-2', true, 200, 0.03);

    const app = new Hono().route('/', agentHealthRoutes);
    const res = await app.request('/?status=healthy');
    expect(res.status).toBe(200);
    const body = await res.json();
    body.forEach((s: any) => expect(s.status).toBe('healthy'));
  });

  it('GET /?limit=1 caps results', async () => {
    agentHealthMonitor.recordRun('test-agent-1', true, 100, 0.05);
    agentHealthMonitor.recordRun('test-agent-2', true, 200, 0.03);

    const app = new Hono().route('/', agentHealthRoutes);
    const res = await app.request('/?limit=1');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.length).toBe(1);
  });

  it('GET /stats returns aggregated stats', async () => {
    agentHealthMonitor.recordRun('test-agent-1', true, 100, 0.05);

    const app = new Hono().route('/', agentHealthRoutes);
    const res = await app.request('/stats');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.totalMonitored).toBeGreaterThanOrEqual(1);
    expect(body.healthy).toBeGreaterThanOrEqual(0);
    expect(typeof body.avgScore).toBe('number');
  });

  it('GET /alerts returns empty array when no alerts', async () => {
    const app = new Hono().route('/', agentHealthRoutes);
    const res = await app.request('/alerts');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual([]);
  });

  it('GET /:agentId returns per-agent score', async () => {
    agentHealthMonitor.recordRun('test-agent-1', true, 100, 0.05);

    const app = new Hono().route('/', agentHealthRoutes);
    const res = await app.request('/test-agent-1');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.agentId).toBe('test-agent-1');
  });

  it('GET /:agentId returns 404 for unknown agent', async () => {
    const app = new Hono().route('/', agentHealthRoutes);
    const res = await app.request('/unknown-agent');
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toBe('Agent not found');
  });

  it('POST /record records a run and returns score', async () => {
    const app = new Hono().route('/', agentHealthRoutes);
    const res = await app.request('/record', {
      method: 'POST',
      body: JSON.stringify({ agentId: 'test-agent-1', success: true, latencyMs: 150, cost: 0.02 }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.score).toBeGreaterThan(0);
    expect(body.totalRuns).toBe(1);
  });

  it('POST /record returns 400 when agentId missing', async () => {
    const app = new Hono().route('/', agentHealthRoutes);
    const res = await app.request('/record', {
      method: 'POST',
      body: JSON.stringify({ success: true }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(400);
  });

  it('POST /:agentId/reset resets the agent', async () => {
    agentHealthMonitor.recordRun('test-agent-1', false, 9999, 5);

    const app = new Hono().route('/', agentHealthRoutes);
    const res = await app.request('/test-agent-1/reset', { method: 'POST' });
    expect(res.status).toBe(200);
    expect((await res.json()).success).toBe(true);

    const score = agentHealthMonitor.getScore('test-agent-1')!;
    expect(score.totalRuns).toBe(0);
  });

  it('POST /:agentId/reset returns 404 for unknown agent', async () => {
    const app = new Hono().route('/', agentHealthRoutes);
    const res = await app.request('/unknown/reset', { method: 'POST' });
    expect(res.status).toBe(404);
  });

  it('DELETE /:agentId removes the agent', async () => {
    agentHealthMonitor.recordRun('test-agent-1', true, 100, 0.05);

    const app = new Hono().route('/', agentHealthRoutes);
    const res = await app.request('/test-agent-1', { method: 'DELETE' });
    expect(res.status).toBe(200);
    expect(agentHealthMonitor.getScore('test-agent-1')).toBeNull();
  });
});

async function collectStream(res: Response, timeoutMs = 400): Promise<string> {
  const reader = res.body!.getReader()!;
  const decoder = new TextDecoder();
  let allText = '';

  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const result = await Promise.race([
      reader.read().then(r => ({ ok: true as const, done: r.done, value: r.value })),
      new Promise<{ ok: false; done: true; value: undefined }>(resolve =>
        setTimeout(() => resolve({ ok: false, done: true, value: undefined }), 100)
      ),
    ]);
    if (!result.ok || result.done) break;
    allText += decoder.decode(result.value, { stream: true });
  }
  reader.cancel().catch(() => {});
  return allText;
}

describe('agent-health SSE stream', () => {
  it('GET /stream returns SSE content type', async () => {
    const app = new Hono().route('/', agentHealthRoutes);
    const res = await app.request('/stream');
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('text/event-stream');
    expect(res.headers.get('Cache-Control')).toBe('no-cache');
  });

  it('GET /stream sends a connected event', async () => {
    const app = new Hono().route('/', agentHealthRoutes);
    const allText = await collectStream(await app.request('/stream'));
    expect(allText).toContain('event: connected');
    expect(allText).toContain('event: health-snapshot');
  });

  it('GET /stream includes health data when agents tracked', async () => {
    agentHealthMonitor.recordRun('test-agent-1', true, 100, 0.05);
    const app = new Hono().route('/', agentHealthRoutes);
    const allText = await collectStream(await app.request('/stream'));
    expect(allText).toContain('test-agent-1');
  });

  it('GET /stream handles empty state (no agents)', async () => {
    const app = new Hono().route('/', agentHealthRoutes);
    const allText = await collectStream(await app.request('/stream'));
    expect(allText).toContain('event: connected');
    expect(allText).toContain('event: health-snapshot');
  });
});
