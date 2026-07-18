import { Hono } from 'hono';
import { nocoBuilder } from '../agents/advanced/nocobase-builder';

const app = new Hono();

app.get('/', (c) => {
  const stats = nocoBuilder.getStats();
  return c.json(stats);
});

app.get('/health', (c) => {
  return c.json(nocoBuilder.getHealth());
});

app.get('/config', (c) => {
  return c.json(nocoBuilder.getConfig());
});

app.put('/config', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const config = nocoBuilder.updateConfig(body);
  return c.json(config);
});

// ─── Apps ──────────────────────────────────────────────────────────

app.post('/apps', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = nocoBuilder.createApp(body);
    return c.json(result, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.get('/apps', (c) => {
  const apps = nocoBuilder.listApps();
  return c.json(apps);
});

app.get('/apps/:id', (c) => {
  const app = nocoBuilder.getApp(c.req.param('id'));
  if (!app) return c.json({ error: 'App not found' }, 404);
  return c.json(app);
});

app.put('/apps/:id', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = nocoBuilder.updateApp(c.req.param('id'), body);
    return c.json(result);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.delete('/apps/:id', (c) => {
  const ok = nocoBuilder.deleteApp(c.req.param('id'));
  if (!ok) return c.json({ error: 'App not found' }, 404);
  return c.json({ success: true });
});

// ─── Tables ────────────────────────────────────────────────────────

app.post('/tables', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = nocoBuilder.createTable(body);
    return c.json(result, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.get('/tables', (c) => {
  const appId = c.req.query('appId');
  const tables = nocoBuilder.listTables(appId ?? undefined);
  return c.json(tables);
});

app.get('/tables/:id', (c) => {
  const table = nocoBuilder.getTable(c.req.param('id'));
  if (!table) return c.json({ error: 'Table not found' }, 404);
  return c.json(table);
});

app.put('/tables/:id', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = nocoBuilder.updateTable(c.req.param('id'), body);
    return c.json(result);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.delete('/tables/:id', (c) => {
  const ok = nocoBuilder.deleteTable(c.req.param('id'));
  if (!ok) return c.json({ error: 'Table not found' }, 404);
  return c.json({ success: true });
});

// ─── Fields ────────────────────────────────────────────────────────

app.post('/fields', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = nocoBuilder.createField(body);
    return c.json(result, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.get('/fields', (c) => {
  const tableId = c.req.query('tableId');
  if (!tableId) return c.json({ error: 'tableId query param required' }, 400);
  const fields = nocoBuilder.listFields(tableId);
  return c.json(fields);
});

app.get('/fields/:id', (c) => {
  const field = nocoBuilder.getField(c.req.param('id'));
  if (!field) return c.json({ error: 'Field not found' }, 404);
  return c.json(field);
});

app.put('/fields/:id', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = nocoBuilder.updateField(c.req.param('id'), body);
    return c.json(result);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.delete('/fields/:id', (c) => {
  const ok = nocoBuilder.deleteField(c.req.param('id'));
  if (!ok) return c.json({ error: 'Field not found' }, 404);
  return c.json({ success: true });
});

// ─── Forms ─────────────────────────────────────────────────────────

app.post('/forms', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = nocoBuilder.createForm(body);
    return c.json(result, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.get('/forms', (c) => {
  const appId = c.req.query('appId');
  const forms = nocoBuilder.listForms(appId ?? undefined);
  return c.json(forms);
});

app.get('/forms/:id', (c) => {
  const form = nocoBuilder.getForm(c.req.param('id'));
  if (!form) return c.json({ error: 'Form not found' }, 404);
  return c.json(form);
});

app.put('/forms/:id', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = nocoBuilder.updateForm(c.req.param('id'), body);
    return c.json(result);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.delete('/forms/:id', (c) => {
  const ok = nocoBuilder.deleteForm(c.req.param('id'));
  if (!ok) return c.json({ error: 'Form not found' }, 404);
  return c.json({ success: true });
});

// ─── Charts ────────────────────────────────────────────────────────

app.post('/charts', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = nocoBuilder.createChart(body);
    return c.json(result, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.get('/charts', (c) => {
  const appId = c.req.query('appId');
  const charts = nocoBuilder.listCharts(appId ?? undefined);
  return c.json(charts);
});

app.get('/charts/:id', (c) => {
  const chart = nocoBuilder.getChart(c.req.param('id'));
  if (!chart) return c.json({ error: 'Chart not found' }, 404);
  return c.json(chart);
});

app.put('/charts/:id', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = nocoBuilder.updateChart(c.req.param('id'), body);
    return c.json(result);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.delete('/charts/:id', (c) => {
  const ok = nocoBuilder.deleteChart(c.req.param('id'));
  if (!ok) return c.json({ error: 'Chart not found' }, 404);
  return c.json({ success: true });
});

// ─── Dashboards ────────────────────────────────────────────────────

app.post('/dashboards', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = nocoBuilder.createDashboard(body);
    return c.json(result, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.get('/dashboards', (c) => {
  const appId = c.req.query('appId');
  const dashboards = nocoBuilder.listDashboards(appId ?? undefined);
  return c.json(dashboards);
});

app.get('/dashboards/:id', (c) => {
  const dashboard = nocoBuilder.getDashboard(c.req.param('id'));
  if (!dashboard) return c.json({ error: 'Dashboard not found' }, 404);
  return c.json(dashboard);
});

app.put('/dashboards/:id', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = nocoBuilder.updateDashboard(c.req.param('id'), body);
    return c.json(result);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.delete('/dashboards/:id', (c) => {
  const ok = nocoBuilder.deleteDashboard(c.req.param('id'));
  if (!ok) return c.json({ error: 'Dashboard not found' }, 404);
  return c.json({ success: true });
});

// ─── Widgets ───────────────────────────────────────────────────────

app.post('/dashboards/:id/widgets', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = nocoBuilder.addWidget({ dashboardId: c.req.param('id'), ...body });
    return c.json(result, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.put('/dashboards/:id/widgets/:widgetId', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = nocoBuilder.updateWidget(c.req.param('id'), c.req.param('widgetId'), body);
    return c.json(result);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.delete('/dashboards/:id/widgets/:widgetId', (c) => {
  try {
    const result = nocoBuilder.removeWidget(c.req.param('id'), c.req.param('widgetId'));
    return c.json(result);
  } catch (e: any) {
    return c.json({ error: e.message }, 404);
  }
});

// ─── Management ────────────────────────────────────────────────────

app.post('/clear', (c) => {
  nocoBuilder.clear();
  return c.json({ success: true });
});

// ─── Export / Import ──────────────────────────────────────────────

app.get('/export', (c) => {
  return c.json(nocoBuilder.exportData());
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body?.apps && !body?.tables) {
    return c.json({ error: 'Import data with apps or tables required' }, 400);
  }
  const count = nocoBuilder.importData(body);
  return c.json({ imported: count });
});

export default app;
