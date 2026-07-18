import { Hono } from 'hono';
import { tokenCompressor } from '../agents/advanced/token-compression';

const app = new Hono();

app.post('/compress', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (typeof body?.text !== 'string') return c.json({ error: 'text (string) is required' }, 400);
  const result = tokenCompressor.compress(body.text);
  return c.json(result);
});

app.post('/analyze', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (typeof body?.text !== 'string') return c.json({ error: 'text (string) is required' }, 400);
  const result = tokenCompressor.analyze(body.text);
  return c.json(result);
});

app.get('/config', (c) => c.json(tokenCompressor.getConfig()));

app.put('/config', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const config = tokenCompressor.updateConfig(body);
  return c.json(config);
});

app.get('/stats', (c) => c.json(tokenCompressor.getStats()));

app.get('/health', (c) => c.json(tokenCompressor.getHealth()));

app.post('/reset', (c) => {
  tokenCompressor.reset();
  return c.json({ success: true });
});

app.get('/export', (c) => c.json({ state: tokenCompressor.exportState() }));

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (typeof body?.state !== 'string') return c.json({ error: 'state (string) is required' }, 400);
  try {
    tokenCompressor.importState(body.state);
  } catch {
    return c.json({ error: 'Invalid state JSON' }, 400);
  }
  return c.json({ success: true });
});

export default app;
