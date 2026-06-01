import { Hono } from 'hono';
import { getAgents, getAgent, addAgent, updateAgent, deleteAgent, addLog } from '../store';
import type { Agent } from '../types';

const app = new Hono();

app.get('/', (c) => {
  const agents = getAgents();
  const status = c.req.query('status');
  if (status && ['active', 'paused', 'killed', 'error', 'degraded'].includes(status)) {
    return c.json(agents.filter(a => a.status === status));
  }
  return c.json(agents);
});

app.get('/:id', (c) => {
  const agent = getAgent(c.req.param('id'));
  if (!agent) return c.json({ error: 'Agent not found' }, 404);
  return c.json(agent);
});

app.post('/', (c) => c.json({ error: 'JSON body required' }, 400));
app.post('/', async (c) => {
  const body = await c.req.json<Agent>().catch(() => null);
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

  addAgent(agent);
  addLog({ timestamp: new Date().toTimeString().slice(0, 8), department: agent.name, message: `Agent provisioned: ${agent.name}`, type: 'info', color: 'teal' });
  return c.json(agent, 201);
});

app.patch('/:id', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json<Partial<Agent>>().catch(() => null);
  if (!body) return c.json({ error: 'JSON body required' }, 400);

  const updated = updateAgent(id, body);
  if (!updated) return c.json({ error: 'Agent not found' }, 404);
  return c.json(updated);
});

app.delete('/:id', (c) => {
  const deleted = deleteAgent(c.req.param('id'));
  if (!deleted) return c.json({ error: 'Agent not found' }, 404);
  return c.json({ success: true });
});

app.post('/:id/pause', (c) => {
  const agent = getAgent(c.req.param('id'));
  if (!agent) return c.json({ error: 'Agent not found' }, 404);

  const nextStatus = agent.status === 'paused' ? 'active' : 'paused';
  const updated = updateAgent(agent.id, { status: nextStatus });
  addLog({
    timestamp: new Date().toTimeString().slice(0, 8),
    department: agent.name,
    message: nextStatus === 'paused' ? 'Agent paused — tasks suspended' : 'Agent resumed — active',
    type: nextStatus === 'paused' ? 'warning' : 'info',
    color: nextStatus === 'paused' ? 'amber' : 'teal',
  });
  return c.json(updated);
});

app.post('/:id/kill', (c) => {
  const agent = getAgent(c.req.param('id'));
  if (!agent) return c.json({ error: 'Agent not found' }, 404);

  const nextStatus = agent.status === 'killed' ? 'active' : 'killed';
  const updated = updateAgent(agent.id, { status: nextStatus });
  addLog({
    timestamp: new Date().toTimeString().slice(0, 8),
    department: agent.name,
    message: nextStatus === 'killed' ? 'Agent terminated — all tasks stopped' : 'Agent rebooted — systems restored',
    type: 'security',
    color: nextStatus === 'killed' ? 'rose' : 'teal',
  });
  return c.json(updated);
});

export default app;
