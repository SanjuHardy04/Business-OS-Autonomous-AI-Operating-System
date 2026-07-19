import { describe, it, expect, beforeAll } from 'bun:test';
import { Hono } from 'hono';
import agentUiRoutes from '../agent-ui';
import { agentUiEngine } from '../../agents/advanced/agent-ui';

const app = new Hono();
app.route('/api/agent-ui', agentUiRoutes);

describe('POST /api/agent-ui/dashboard', () => {
  it('returns 201 with HTML for valid dashboard', async () => {
    const res = await app.request('/api/agent-ui/dashboard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Test',
        agentId: 'a1',
        sections: [
          { title: 'Overview', cols: 2, components: [{ type: 'kpi-card', data: { label: 'X', value: '1' } }] },
        ],
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.html).toContain('<!DOCTYPE html>');
  });

  it('returns 400 for invalid dashboard', async () => {
    const res = await app.request('/api/agent-ui/dashboard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ invalid: true }),
    });
    expect(res.status).toBe(400);
  });

  it('returns 400 for non-JSON body', async () => {
    const res = await app.request('/api/agent-ui/dashboard', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: 'not json',
    });
    expect(res.status).toBe(400);
  });
});

describe('POST /api/agent-ui/live-monitor', () => {
  it('returns 201 with HTML for valid monitor', async () => {
    const res = await app.request('/api/agent-ui/live-monitor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Monitor',
        agentId: 'a2',
        metrics: [{ label: 'CPU', value: '45%', severity: 'ok' }],
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.html).toContain('Monitor');
  });

  it('returns 400 for invalid monitor', async () => {
    const res = await app.request('/api/agent-ui/live-monitor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bad: true }),
    });
    expect(res.status).toBe(400);
  });
});

describe('POST /api/agent-ui/component', () => {
  it('returns 201 for valid component', async () => {
    const res = await app.request('/api/agent-ui/component', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'kpi-card', data: { label: 'Test', value: '42' } }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.html).toContain('42');
  });

  it('returns 400 for invalid type', async () => {
    const res = await app.request('/api/agent-ui/component', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'invalid-type', data: {} }),
    });
    expect(res.status).toBe(400);
  });
});

describe('POST /api/agent-ui/kpi-card', () => {
  it('returns 201 for valid KPI card', async () => {
    const res = await app.request('/api/agent-ui/kpi-card', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: 'Revenue', value: '$10K' }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.html).toContain('Revenue');
  });

  it('returns 400 for missing label', async () => {
    const res = await app.request('/api/agent-ui/kpi-card', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value: '100' }),
    });
    expect(res.status).toBe(400);
  });
});

describe('POST /api/agent-ui/table', () => {
  it('returns 201 for valid table', async () => {
    const res = await app.request('/api/agent-ui/table', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        headers: ['Name', 'Status'],
        rows: [{ cells: ['Alice', 'Active'] }],
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.html).toContain('Alice');
  });
});

describe('POST /api/agent-ui/chart/bar', () => {
  it('returns 201 for valid bar chart', async () => {
    const res = await app.request('/api/agent-ui/chart/bar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ labels: ['A', 'B'], values: [10, 20] }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.html).toContain('A');
  });
});

describe('POST /api/agent-ui/chart/line', () => {
  it('returns 201 for valid line chart', async () => {
    const res = await app.request('/api/agent-ui/chart/line', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ labels: ['Jan', 'Feb'], values: [10, 20] }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.html).toContain('<svg');
  });
});

describe('POST /api/agent-ui/chart/pie', () => {
  it('returns 201 for valid pie chart', async () => {
    const res = await app.request('/api/agent-ui/chart/pie', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ labels: ['X', 'Y'], values: [30, 70] }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.html).toContain('<svg');
  });

  it('returns 400 for invalid pie chart data', async () => {
    const res = await app.request('/api/agent-ui/chart/pie', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ labels: [], values: [] }),
    });
    expect(res.status).toBe(400);
  });
});
