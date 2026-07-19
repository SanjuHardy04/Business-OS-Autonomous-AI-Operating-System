import { Hono } from 'hono';
import { saasGateway } from '../saas-bridge';

const app = new Hono();

// ─── Dashboard ──────────────────────────────────────────────────────

app.get('/', (c) => {
  return c.json(saasGateway.getStats());
});

app.get('/health', (c) => {
  return c.json(saasGateway.getHealth());
});

// ─── Adapters ────────────────────────────────────────────────────────

app.get('/adapters', (c) => {
  return c.json(saasGateway.listAdapters());
});

// ─── Connector CRUD ──────────────────────────────────────────────────

app.post('/connectors', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const connector = await saasGateway.createConnector(body);
    return c.json(connector, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.get('/connectors', (c) => {
  const adapterType = c.req.query('adapterType');
  return c.json(saasGateway.listConnectors(adapterType));
});

app.get('/connectors/:id', (c) => {
  const connector = saasGateway.getConnector(c.req.param('id'));
  if (!connector) return c.json({ error: 'Connector not found' }, 404);
  return c.json(connector);
});

app.put('/connectors/:id', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const connector = saasGateway.updateConnector(c.req.param('id'), body);
    return c.json(connector);
  } catch (e: any) {
    return c.json({ error: e.message }, 404);
  }
});

app.delete('/connectors/:id', (c) => {
  const ok = saasGateway.deleteConnector(c.req.param('id'));
  if (!ok) return c.json({ error: 'Connector not found' }, 404);
  return c.json({ success: true });
});

// ─── Connect / Disconnect ────────────────────────────────────────────

app.post('/connectors/:id/connect', async (c) => {
  try {
    const connector = await saasGateway.connectConnector(c.req.param('id'));
    return c.json(connector);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.post('/connectors/:id/disconnect', async (c) => {
  try {
    const connector = await saasGateway.disconnectConnector(c.req.param('id'));
    return c.json(connector);
  } catch (e: any) {
    return c.json({ error: e.message }, 404);
  }
});

// ─── Tool Execution ──────────────────────────────────────────────────

app.post('/call', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  if (!body.connectorId || !body.toolName) {
    return c.json({ error: 'connectorId and toolName are required' }, 400);
  }
  const result = await saasGateway.callTool(body.connectorId, body.toolName, body.args || {});
  return c.json(result, result.success ? 200 : 400);
});

// ─── Tool Discovery ──────────────────────────────────────────────────

app.get('/tools', (c) => {
  const connectorId = c.req.query('connectorId');
  return c.json(saasGateway.listAvailableTools(connectorId));
});

// ─── Management ──────────────────────────────────────────────────────

app.post('/reset-limits/:id', (c) => {
  const connector = saasGateway.getConnector(c.req.param('id'));
  if (!connector) return c.json({ error: 'Connector not found' }, 404);
  saasGateway.resetRateLimits(c.req.param('id'));
  return c.json({ success: true });
});

export default app;
