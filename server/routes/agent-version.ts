import { Hono } from 'hono';
import { versionControlEngine } from '../agents/advanced/version-control';

const app = new Hono();

// ─── Config ───────────────────────────────────────────────────────

app.get('/config', (c) => {
  return c.json(versionControlEngine.getConfig());
});

app.put('/config', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const config = versionControlEngine.updateConfig(body);
  return c.json(config);
});

// ─── Versions ─────────────────────────────────────────────────────

app.get('/versions/:agentId', (c) => {
  const agentId = c.req.param('agentId');
  try {
    return c.json(versionControlEngine.getVersions(agentId));
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.get('/versions/:agentId/:version', (c) => {
  const agentId = c.req.param('agentId');
  const version = c.req.param('version');
  try {
    const entry = versionControlEngine.getVersion(agentId, version);
    if (!entry) return c.json({ error: 'Version not found' }, 404);
    return c.json(entry);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.post('/versions/:agentId', async (c) => {
  const agentId = c.req.param('agentId');
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const entry = versionControlEngine.record(agentId, body.config, body.reason);
    return c.json(entry, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

// ─── Restore ──────────────────────────────────────────────────────

app.post('/restore/:agentId', async (c) => {
  const agentId = c.req.param('agentId');
  const body = await c.req.json().catch(() => null);
  if (!body || !body.version) return c.json({ error: 'version is required' }, 400);
  try {
    const config = versionControlEngine.restore(agentId, body.version);
    return c.json(config);
  } catch (e: any) {
    if (e.message?.includes('not found')) return c.json({ error: e.message }, 404);
    return c.json({ error: e.message }, 400);
  }
});

// ─── Rollback ─────────────────────────────────────────────────────

app.post('/rollback/:agentId', async (c) => {
  const agentId = c.req.param('agentId');
  const body = await c.req.json().catch(() => null);
  if (!body || body.deltaMs === undefined) return c.json({ error: 'deltaMs is required' }, 400);
  try {
    const config = versionControlEngine.rollbackTime(agentId, body.deltaMs);
    if (!config) return c.json({ error: 'No versions found for agent' }, 404);
    return c.json(config);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

// ─── Diff ─────────────────────────────────────────────────────────

app.get('/diff/:agentId', (c) => {
  const agentId = c.req.param('agentId');
  const v1 = c.req.query('v1');
  const v2 = c.req.query('v2');
  if (!v1 || !v2) return c.json({ error: 'v1 and v2 query params required' }, 400);
  try {
    const diffs = versionControlEngine.diffVersions(agentId, v1, v2);
    return c.json(diffs);
  } catch (e: any) {
    if (e.message?.includes('not found')) return c.json({ error: e.message }, 404);
    return c.json({ error: e.message }, 400);
  }
});

// ─── Health & Stats ───────────────────────────────────────────────

app.get('/health', (c) => {
  return c.json(versionControlEngine.getHealth());
});

app.get('/stats', (c) => {
  return c.json(versionControlEngine.getStats());
});

// ─── Data ─────────────────────────────────────────────────────────

app.get('/export', (c) => {
  return c.json(versionControlEngine.exportData());
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    versionControlEngine.importData(body);
    return c.json({ success: true });
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

export default app;
