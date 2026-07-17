import { Hono } from 'hono';
import { agentWorkspaceEngine, CreateFileInputSchema, UpdateFileInputSchema } from '../agents/advanced/agent-workspace';

const app = new Hono();

// ─── Workspace CRUD ────────────────────────────────────────────────────

app.post('/workspaces', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !body.name) return c.json({ error: 'name required' }, 400);
  try {
    const ws = agentWorkspaceEngine.createWorkspace(body.name, body);
    return c.json(ws, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.get('/workspaces', (_c) => {
  return _c.json(agentWorkspaceEngine.listWorkspaces());
});

app.get('/workspaces/by-agent/:agentId', (c) => {
  return c.json(agentWorkspaceEngine.listWorkspacesByAgent(c.req.param('agentId')));
});

app.get('/workspaces/:id', (c) => {
  const ws = agentWorkspaceEngine.getWorkspace(c.req.param('id'));
  if (!ws) return c.json({ error: 'Workspace not found' }, 404);
  return c.json(ws);
});

app.put('/workspaces/:id', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const ws = agentWorkspaceEngine.updateWorkspace(c.req.param('id'), body);
    return c.json(ws);
  } catch (e: any) {
    return c.json({ error: e.message }, 404);
  }
});

app.delete('/workspaces/:id', (c) => {
  const removed = agentWorkspaceEngine.deleteWorkspace(c.req.param('id'));
  if (!removed) return c.json({ error: 'Workspace not found' }, 404);
  return c.json({ removed });
});

// ─── File CRUD ─────────────────────────────────────────────────────────

app.post('/workspaces/:id/files', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !body.name || !body.createdBy) return c.json({ error: 'name and createdBy required' }, 400);
  try {
    const input = CreateFileInputSchema.parse(body);
    const f = agentWorkspaceEngine.createFile(c.req.param('id'), input);
    return c.json(f, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.get('/workspaces/:id/files', (c) => {
  return c.json(agentWorkspaceEngine.listFiles(c.req.param('id')));
});

app.get('/files/:id', (c) => {
  const f = agentWorkspaceEngine.getFile(c.req.param('id'));
  if (!f) return c.json({ error: 'File not found' }, 404);
  return c.json(f);
});

app.put('/files/:id', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !body.content || !body.updatedBy) return c.json({ error: 'content and updatedBy required' }, 400);
  try {
    const input = UpdateFileInputSchema.parse(body);
    const f = agentWorkspaceEngine.updateFile(c.req.param('id'), input);
    return c.json(f);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.delete('/files/:id', (c) => {
  try {
    const removed = agentWorkspaceEngine.deleteFile(c.req.param('id'));
    if (!removed) return c.json({ error: 'File not found' }, 404);
    return c.json({ removed });
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

// ─── Lock / Unlock ─────────────────────────────────────────────────────

app.post('/files/:id/lock', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !body.agentId) return c.json({ error: 'agentId required' }, 400);
  try {
    const f = agentWorkspaceEngine.lockFile(c.req.param('id'), body.agentId);
    return c.json(f);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.post('/files/:id/unlock', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !body.agentId) return c.json({ error: 'agentId required' }, 400);
  try {
    const f = agentWorkspaceEngine.unlockFile(c.req.param('id'), body.agentId);
    return c.json(f);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.post('/files/:id/force-unlock', (c) => {
  try {
    const f = agentWorkspaceEngine.forceUnlockFile(c.req.param('id'));
    return c.json(f);
  } catch (e: any) {
    return c.json({ error: e.message }, 404);
  }
});

// ─── Version History ──────────────────────────────────────────────────

app.get('/files/:id/versions', (c) => {
  try {
    return c.json(agentWorkspaceEngine.getFileVersions(c.req.param('id')));
  } catch (e: any) {
    return c.json({ error: e.message }, 404);
  }
});

app.get('/files/:id/versions/:version', (c) => {
  const ver = parseInt(c.req.param('version'), 10);
  if (isNaN(ver)) return c.json({ error: 'invalid version' }, 400);
  const v = agentWorkspaceEngine.getFileVersion(c.req.param('id'), ver);
  if (!v) return c.json({ error: 'Version not found' }, 404);
  return c.json(v);
});

app.post('/files/:id/revert/:version', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !body.revertedBy) return c.json({ error: 'revertedBy required' }, 400);
  const ver = parseInt(c.req.param('version'), 10);
  if (isNaN(ver)) return c.json({ error: 'invalid version' }, 400);
  try {
    const f = agentWorkspaceEngine.revertFile(c.req.param('id'), ver, body.revertedBy);
    return c.json(f);
  } catch (e: any) {
    return c.json({ error: e.message }, 404);
  }
});

// ─── Config ────────────────────────────────────────────────────────────

app.get('/config', (_c) => {
  return _c.json(agentWorkspaceEngine.getConfig());
});

app.put('/config', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const cfg = agentWorkspaceEngine.updateConfig(body);
    return c.json(cfg);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

// ─── Stats & Health ────────────────────────────────────────────────────

app.get('/stats', (_c) => {
  return _c.json(agentWorkspaceEngine.getStats());
});

app.get('/health', (_c) => {
  return _c.json(agentWorkspaceEngine.getHealth());
});

// ─── Export / Import / Clear ───────────────────────────────────────────

app.get('/export', (_c) => {
  return _c.json(agentWorkspaceEngine.exportData());
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = agentWorkspaceEngine.importData(body);
    return c.json(result, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.delete('/clear', (_c) => {
  agentWorkspaceEngine.clear();
  return _c.json({ cleared: true });
});

export default app;
