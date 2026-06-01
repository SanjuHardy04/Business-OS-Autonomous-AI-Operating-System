import { Hono } from 'hono';
import { getAgents, getAgent, addAgent, updateAgent, deleteAgent, addLog } from '../store';
import type { Agent } from '../types';

const app = new Hono();

app.get('/', async (c) => {
  const orgId = c.get('orgId') as string | undefined;
  const agents = await getAgents(orgId);
  const status = c.req.query('status');
  if (status && ['active', 'paused', 'killed', 'error', 'degraded'].includes(status)) {
    return c.json(agents.filter(a => a.status === status));
  }
  return c.json(agents);
});

app.get('/:id', async (c) => {
  const orgId = c.get('orgId') as string | undefined;
  const agent = await getAgent(c.req.param('id'), orgId);
  if (!agent) return c.json({ error: 'Agent not found' }, 404);
  return c.json(agent);
});

app.post('/', async (c) => {
  const orgId = c.get('orgId') as string | undefined;
  const body = await c.req.json<Partial<Agent>>().catch(() => null);
  if (!body || !body.name) return c.json({ error: 'Name is required' }, 400);

  const agent: Agent = {
    id: body.id || `agent-${Date.now()}`,
    name: body.name,
    role: body.role || '',
    model: body.model || 'Claude Sonnet 4',
    backupModel: body.backupModel || 'GPT-4o',
    autonomyLevel: body.autonomyLevel || 1,
    status: 'active',
    currentTask: body.currentTask || 'Provisioning...',
    progress: 0,
    metrics: body.metrics || [],
    costToday: 0,
    dailyBudget: body.dailyBudget || 25,
    lastAction: 'Agent created',
    lastActionTime: 'Just now',
    logs: [{ timestamp: new Date().toTimeString().slice(0, 8), message: 'Agent provisioned', type: 'info' }],
    icon: body.icon || '🤖',
    accentColor: body.accentColor || 'teal',
    useSystemKey: body.useSystemKey ?? true,
    apiKey: body.apiKey,
  };

  const created = await addAgent(agent, orgId);
  await addLog({
    timestamp: new Date().toTimeString().slice(0, 8),
    department: agent.name,
    message: `Agent provisioned: ${agent.name}`,
    type: 'info',
    color: 'teal',
  }, orgId);
  return c.json(created, 201);
});

app.patch('/:id', async (c) => {
  const orgId = c.get('orgId') as string | undefined;
  const id = c.req.param('id');
  const body = await c.req.json<Partial<Agent>>().catch(() => null);
  if (!body) return c.json({ error: 'JSON body required' }, 400);

  const updated = await updateAgent(id, body, orgId);
  if (!updated) return c.json({ error: 'Agent not found' }, 404);
  return c.json(updated);
});

app.delete('/:id', async (c) => {
  const orgId = c.get('orgId') as string | undefined;
  const deleted = await deleteAgent(c.req.param('id'), orgId);
  if (!deleted) return c.json({ error: 'Agent not found' }, 404);
  return c.json({ success: true });
});

app.post('/:id/pause', async (c) => {
  const orgId = c.get('orgId') as string | undefined;
  const agent = await getAgent(c.req.param('id'), orgId);
  if (!agent) return c.json({ error: 'Agent not found' }, 404);

  const nextStatus = agent.status === 'paused' ? 'active' : 'paused';
  const updated = await updateAgent(agent.id, { status: nextStatus }, orgId);
  await addLog({
    timestamp: new Date().toTimeString().slice(0, 8),
    department: agent.name,
    message: nextStatus === 'paused' ? 'Agent paused — tasks suspended' : 'Agent resumed — active',
    type: nextStatus === 'paused' ? 'warning' : 'info',
    color: nextStatus === 'paused' ? 'amber' : 'teal',
  }, orgId);
  return c.json(updated);
});

app.post('/:id/kill', async (c) => {
  const orgId = c.get('orgId') as string | undefined;
  const agent = await getAgent(c.req.param('id'), orgId);
  if (!agent) return c.json({ error: 'Agent not found' }, 404);

  const nextStatus = agent.status === 'killed' ? 'active' : 'killed';
  const updated = await updateAgent(agent.id, { status: nextStatus, progress: nextStatus === 'killed' ? 0 : agent.progress }, orgId);
  await addLog({
    timestamp: new Date().toTimeString().slice(0, 8),
    department: agent.name,
    message: nextStatus === 'killed' ? 'Agent terminated — all tasks stopped' : 'Agent rebooted — systems restored',
    type: 'security',
    color: nextStatus === 'killed' ? 'rose' : 'teal',
  }, orgId);
  return c.json(updated);
});

export default app;