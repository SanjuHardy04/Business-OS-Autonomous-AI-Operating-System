import { Hono } from 'hono';
import { AgentHealthMonitor } from '../agents/advanced/health-score';
import { ABTestingFramework } from '../agents/advanced/ab-testing';
import { EvolutionEngine } from '../agents/advanced/self-evolving';

export const evolutionEngine = new EvolutionEngine(
  new AgentHealthMonitor(),
  new ABTestingFramework(),
);

const app = new Hono();

app.post('/:agentId/run', async (c) => {
  const agentId = c.req.param('agentId');
  let body: Record<string, unknown> | undefined;
  try { body = await c.req.json(); } catch { }
  try {
    const run = evolutionEngine.startEvolution(agentId, body && Object.keys(body).length > 0 ? body as any : undefined);
    return c.json(run, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.get('/:agentId/status', (c) => {
  const agentId = c.req.param('agentId');
  const status = evolutionEngine.getStatus(agentId);
  if (!status) return c.json({ error: 'No evolution run found' }, 404);
  return c.json(status);
});

app.post('/:agentId/tick', (c) => {
  const agentId = c.req.param('agentId');
  try {
    const run = evolutionEngine.tick(agentId);
    return c.json(run);
  } catch (e: any) {
    return c.json({ error: e.message }, 404);
  }
});

app.post('/:agentId/deploy', (c) => {
  const agentId = c.req.param('agentId');
  const success = evolutionEngine.deployBest(agentId);
  if (!success) return c.json({ error: 'Nothing to deploy' }, 400);
  return c.json({ success: true, agentId });
});

app.post('/:agentId/converge', (c) => {
  const agentId = c.req.param('agentId');
  try {
    const run = evolutionEngine.converge(agentId);
    return c.json(run);
  } catch (e: any) {
    return c.json({ error: e.message }, 404);
  }
});

app.get('/history', (c) => {
  return c.json(evolutionEngine.getHistory());
});

app.get('/stats', (c) => {
  return c.json(evolutionEngine.getStats());
});

app.get('/health', (c) => {
  return c.json(evolutionEngine.getHealth());
});

app.get('/config', (c) => {
  return c.json(evolutionEngine.getConfig());
});

app.put('/config', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    evolutionEngine.updateConfig(body);
    return c.json({ success: true });
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

export default app;
