import { Hono } from 'hono';
import {
  AgentDashboardSchema, LiveMonitorSchema,
  AgentUiComponentSchema, KpiCardSchema, AgentTableSchema,
  BarChartSchema, LineChartSchema, PieChartSchema,
  type AgentDashboard, type LiveMonitor, type AgentUiComponent,
  type KpiCard, type AgentTable, type BarChart, type LineChart, type PieChart,
} from '../agents/advanced/agent-ui-types';
import { agentUiEngine } from '../agents/advanced/agent-ui';

const app = new Hono();

app.post('/dashboard', async (c) => {
  let body: AgentDashboard;
  try { body = await c.req.json(); }
  catch { return c.json({ error: 'Invalid JSON' }, 400); }

  const parsed = AgentDashboardSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid dashboard schema', details: parsed.error.issues }, 400);
  }

  try {
    const html = agentUiEngine.createDashboardHtml(parsed.data);
    return c.json({ html }, 201);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 500);
  }
});

app.post('/live-monitor', async (c) => {
  let body: LiveMonitor;
  try { body = await c.req.json(); }
  catch { return c.json({ error: 'Invalid JSON' }, 400); }

  const parsed = LiveMonitorSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid monitor schema', details: parsed.error.issues }, 400);
  }

  try {
    const html = agentUiEngine.createLiveMonitorHtml(parsed.data);
    return c.json({ html }, 201);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 500);
  }
});

app.post('/component', async (c) => {
  let body: AgentUiComponent;
  try { body = await c.req.json(); }
  catch { return c.json({ error: 'Invalid JSON' }, 400); }

  const parsed = AgentUiComponentSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid component schema', details: parsed.error.issues }, 400);
  }

  try {
    const html = agentUiEngine.createComponentHtml(parsed.data);
    return c.json({ html }, 201);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 500);
  }
});

app.post('/kpi-card', async (c) => {
  let body: KpiCard;
  try { body = await c.req.json(); }
  catch { return c.json({ error: 'Invalid JSON' }, 400); }

  const parsed = KpiCardSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid KPI card schema', details: parsed.error.issues }, 400);
  }

  try {
    const html = agentUiEngine.createKpiCardHtml(parsed.data);
    return c.json({ html }, 201);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 500);
  }
});

app.post('/table', async (c) => {
  let body: AgentTable;
  try { body = await c.req.json(); }
  catch { return c.json({ error: 'Invalid JSON' }, 400); }

  const parsed = AgentTableSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid table schema', details: parsed.error.issues }, 400);
  }

  try {
    const html = agentUiEngine.createTableHtml(parsed.data);
    return c.json({ html }, 201);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 500);
  }
});

app.post('/chart/bar', async (c) => {
  let body: BarChart;
  try { body = await c.req.json(); }
  catch { return c.json({ error: 'Invalid JSON' }, 400); }

  const parsed = BarChartSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid bar chart schema', details: parsed.error.issues }, 400);
  }

  try {
    const html = agentUiEngine.createBarChartHtml(parsed.data);
    return c.json({ html }, 201);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 500);
  }
});

app.post('/chart/line', async (c) => {
  let body: LineChart;
  try { body = await c.req.json(); }
  catch { return c.json({ error: 'Invalid JSON' }, 400); }

  const parsed = LineChartSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid line chart schema', details: parsed.error.issues }, 400);
  }

  try {
    const html = agentUiEngine.createLineChartHtml(parsed.data);
    return c.json({ html }, 201);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 500);
  }
});

app.post('/chart/pie', async (c) => {
  let body: PieChart;
  try { body = await c.req.json(); }
  catch { return c.json({ error: 'Invalid JSON' }, 400); }

  const parsed = PieChartSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid pie chart schema', details: parsed.error.issues }, 400);
  }

  try {
    const html = agentUiEngine.createPieChartHtml(parsed.data);
    return c.json({ html }, 201);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 500);
  }
});

export default app;
