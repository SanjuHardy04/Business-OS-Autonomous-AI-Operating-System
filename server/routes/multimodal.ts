import { Hono } from 'hono';
import { agentMultiModalEngine } from '../agents/advanced/multimodal';

const app = new Hono();

// ─── Config ───────────────────────────────────────────────────────

app.get('/config', (c) => {
  return c.json(agentMultiModalEngine.getConfig());
});

app.put('/config', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const config = agentMultiModalEngine.updateConfig(body);
  return c.json(config);
});

// ─── Process ──────────────────────────────────────────────────────

app.post('/process', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = await agentMultiModalEngine.process(body);
    return c.json(result);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.post('/process/batch', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const requests = body.requests || body;
  try {
    const result = await agentMultiModalEngine.processBatch(
      Array.isArray(requests) ? requests : [requests]
    );
    return c.json(result);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

// ─── Health & Stats ───────────────────────────────────────────────

app.get('/health', (c) => {
  return c.json(agentMultiModalEngine.getHealth());
});

app.get('/stats', (c) => {
  return c.json(agentMultiModalEngine.getStats());
});

// ─── Data ─────────────────────────────────────────────────────────

app.get('/export', (c) => {
  return c.json(agentMultiModalEngine.exportData());
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    agentMultiModalEngine.importData(body);
    return c.json({ success: true });
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

export default app;
