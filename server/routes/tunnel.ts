import { Hono } from 'hono';
import { z } from 'zod';
import { tunnelEngine } from '../tunnel/tunnel-engine';
import { getTunnel, listTunnels } from '../tunnel/tunnel-store';
import { TunnelConfigSchema } from '../tunnel/tunnel-types';

const app = new Hono();

const OpenTunnelSchema = z.object({
  agentId: z.string().min(1, 'agentId is required'),
  port: z.number().int().min(1024).max(65535).optional(),
  host: z.string().optional(),
  sshHost: z.string().optional(),
  sshUser: z.string().optional(),
  keyPath: z.string().optional(),
  mode: z.enum(['local', 'remote']).optional(),
});

app.get('/health', (c) => {
  const stats = tunnelEngine.getStats();
  return c.json({
    stats,
    sshAvailable: tunnelEngine.isSshAvailable(),
    timestamp: new Date().toISOString(),
  });
});

app.get('/list', (c) => {
  const tunnels = listTunnels();
  return c.json({ tunnels, total: tunnels.length });
});

app.post('/open', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Invalid JSON body' }, 400);

  const parsed = OpenTunnelSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid tunnel config', details: parsed.error.flatten() }, 400);
  }

  const record = await tunnelEngine.startTunnel(parsed.data.agentId, parsed.data);
  return c.json(record);
});

app.post('/close/:agentId', async (c) => {
  const agentId = c.req.param('agentId');
  const stopped = await tunnelEngine.stopTunnel(agentId);
  if (!stopped) return c.json({ error: `No tunnel found for agent "${agentId}"` }, 404);
  const record = getTunnel(agentId);
  return c.json({ agentId, status: record?.status ?? 'stopped' });
});

app.get('/:agentId', (c) => {
  const agentId = c.req.param('agentId');
  const record = getTunnel(agentId);
  if (!record) return c.json({ error: `No tunnel found for agent "${agentId}"` }, 404);
  return c.json(record);
});

app.post('/reconnect/:agentId', async (c) => {
  const agentId = c.req.param('agentId');
  const record = getTunnel(agentId);
  if (!record) return c.json({ error: `No tunnel found for agent "${agentId}"` }, 404);
  const result = await tunnelEngine.reconnectTunnel(agentId);
  return c.json(result);
});

export default app;
