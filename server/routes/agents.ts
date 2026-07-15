import { Hono } from 'hono';
import { getAgents, getAgent, addAgent, updateAgent, deleteAgent, addLog } from '../store';
import type { Agent } from '../types';
import { agentRuntime, steeringController, lifecycleManager } from '../agents';
import type { Tool } from '../agents/types';
import type { ToolPlanContext } from '../tools/descriptor-types';

const app = new Hono();

app.get('/', async (c) => {
  const agents = await getAgents();
  const status = c.req.query('status');
  if (status && ['active', 'paused', 'killed', 'error', 'degraded'].includes(status)) {
    return c.json(agents.filter(a => a.status === status));
  }
  return c.json(agents);
});

app.get('/:id', async (c) => {
  const agent = await getAgent(c.req.param('id'));
  if (!agent) return c.json({ error: 'Agent not found' }, 404);
  return c.json(agent);
});

app.post('/', async (c) => {
  const body = await c.req.json<Partial<Agent>>().catch(() => null);
  if (!body || !body.name) return c.json({ error: 'Name is required' }, 400);

  const agent: Agent = {
    id: body.id || `agent-${Date.now()}`,
    name: body.name,
    role: body.role || '',
    model: body.model || 'Claude Sonnet 4',
    backupModel: body.backupModel || 'GPT-4o',
    autonomyLevel: body.autonomyLevel || 1,
    tier: body.tier || 'worker',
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

  const created = await addAgent(agent);
  await addLog({
    timestamp: new Date().toTimeString().slice(0, 8),
    department: agent.name,
    message: `Agent provisioned: ${agent.name}`,
    type: 'info',
    color: 'teal',
  });
  return c.json(created, 201);
});

app.patch('/:id', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json<Partial<Agent>>().catch(() => null);
  if (!body) return c.json({ error: 'JSON body required' }, 400);

  const updated = await updateAgent(id, body);
  if (!updated) return c.json({ error: 'Agent not found' }, 404);
  return c.json(updated);
});

app.delete('/:id', async (c) => {
  const deleted = await deleteAgent(c.req.param('id'));
  if (!deleted) return c.json({ error: 'Agent not found' }, 404);
  return c.json({ success: true });
});

app.post('/:id/pause', async (c) => {
  const agent = await getAgent(c.req.param('id'));
  if (!agent) return c.json({ error: 'Agent not found' }, 404);

  const nextStatus = agent.status === 'paused' ? 'active' : 'paused';
  const updated = await updateAgent(agent.id, { status: nextStatus });
  await addLog({
    timestamp: new Date().toTimeString().slice(0, 8),
    department: agent.name,
    message: nextStatus === 'paused' ? 'Agent paused — tasks suspended' : 'Agent resumed — active',
    type: nextStatus === 'paused' ? 'warning' : 'info',
    color: nextStatus === 'paused' ? 'amber' : 'teal',
  });
  return c.json(updated);
});

app.post('/:id/kill', async (c) => {
  const agent = await getAgent(c.req.param('id'));
  if (!agent) return c.json({ error: 'Agent not found' }, 404);

  const nextStatus = agent.status === 'killed' ? 'active' : 'killed';
  const updated = await updateAgent(agent.id, { status: nextStatus, progress: nextStatus === 'killed' ? 0 : agent.progress });
  await addLog({
    timestamp: new Date().toTimeString().slice(0, 8),
    department: agent.name,
    message: nextStatus === 'killed' ? 'Agent terminated — all tasks stopped' : 'Agent rebooted — systems restored',
    type: 'security',
    color: nextStatus === 'killed' ? 'rose' : 'teal',
  });
  return c.json(updated);
});

app.post('/:id/execute', async (c) => {
  const agent = await getAgent(c.req.param('id'));
  if (!agent) return c.json({ error: 'Agent not found' }, 404);

  if (agent.status === 'killed') {
    return c.json({ error: 'Agent is killed — cannot execute' }, 409);
  }

  const body = await c.req.json<{
    task: string; model?: string; maxIterations?: number; maxToolErrors?: number;
    planContext?: ToolPlanContext;
  }>().catch(() => null);
  if (!body || !body.task) return c.json({ error: 'task is required' }, 400);

  const signal = steeringController.getSignal(agent.id);
  if (signal === 'STOP') {
    steeringController.setSignal(agent.id, 'RUN', 'execute cleared STOP');
  }

  await updateAgent(agent.id, {
    status: 'active',
    currentTask: body.task,
    progress: 0,
    lastAction: 'Executing task...',
    lastActionTime: new Date().toISOString(),
  });

  const runtimePromise = agentRuntime.run({
    agentId: agent.id,
    task: body.task,
    model: body.model ?? agent.model,
    maxIterations: body.maxIterations,
    maxToolErrors: body.maxToolErrors,
    planContext: body.planContext,
  }).then(async (result) => {
    await updateAgent(agent.id, {
      progress: 100,
      lastAction: `Completed — ${result.stoppedReason}`,
      lastActionTime: new Date().toISOString(),
    });
    if (result.stoppedReason === 'error') {
      await updateAgent(agent.id, { status: 'error' });
    }
    return result;
  }).catch(async (err) => {
    const msg = err instanceof Error ? err.message : String(err);
    await updateAgent(agent.id, {
      status: 'error',
      currentTask: '',
      lastAction: `Failed: ${msg}`,
      lastActionTime: new Date().toISOString(),
    });
    throw err;
  });

  const result = await runtimePromise;
  return c.json(result);
});

app.post('/:id/steer', async (c) => {
  const agent = await getAgent(c.req.param('id'));
  if (!agent) return c.json({ error: 'Agent not found' }, 404);

  const body = await c.req.json<{ signal: string; reason?: string }>().catch(() => null);
  if (!body || !body.signal) return c.json({ error: 'signal is required (RUN, PAUSE, STOP, RESTART)' }, 400);

  const signal = body.signal.toUpperCase();
  if (!['RUN', 'PAUSE', 'STOP', 'RESTART'].includes(signal)) {
    return c.json({ error: 'signal must be one of: RUN, PAUSE, STOP, RESTART' }, 400);
  }

  const state = steeringController.setSignal(agent.id, signal as any, body.reason);

  let agentStatus = agent.status;
  if (signal === 'PAUSE') agentStatus = 'paused';
  else if (signal === 'STOP') {
    agentStatus = 'killed';
    await updateAgent(agent.id, { currentTask: '', progress: 0 });
  } else if (signal === 'RUN' && agentStatus === 'paused') agentStatus = 'active';
  await updateAgent(agent.id, {
    status: agentStatus,
    lastAction: `Steering signal: ${signal}${body.reason ? ` — ${body.reason}` : ''}`,
    lastActionTime: new Date().toISOString(),
  });

  await addLog({
    timestamp: new Date().toTimeString().slice(0, 8),
    department: agent.name,
    message: `Steering ${signal} sent to ${agent.name}${body.reason ? `: ${body.reason}` : ''}`,
    type: signal === 'STOP' ? 'security' : signal === 'PAUSE' ? 'warning' : 'info',
    color: signal === 'STOP' ? 'rose' : signal === 'PAUSE' ? 'amber' : 'teal',
  });

  return c.json({ signal: state.signal, reason: state.reason, timestamp: state.timestamp });
});

// ─── Lifecycle Management ──────────────────────────────────────────

app.get('/lifecycle', (c) => {
  return c.json(lifecycleManager.getAllRecords());
});

app.get('/:id/lifecycle', async (c) => {
  const agent = await getAgent(c.req.param('id'));
  if (!agent) return c.json({ error: 'Agent not found' }, 404);
  const record = lifecycleManager.getRecord(agent.id);
  return c.json(record ?? { agentId: agent.id, state: 'idle', startedAt: null, lastTransitionAt: null, currentRunId: null, error: null });
});

app.post('/:id/lifecycle/start', async (c) => {
  const agent = await getAgent(c.req.param('id'));
  if (!agent) return c.json({ error: 'Agent not found' }, 404);
  try {
    const record = lifecycleManager.start(agent.id);
    await updateAgent(agent.id, { status: 'active', lastAction: 'Lifecycle: started', lastActionTime: new Date().toISOString() });
    return c.json(record);
  } catch (e: any) {
    return c.json({ error: e?.message || String(e) }, 409);
  }
});

app.post('/:id/lifecycle/pause', async (c) => {
  const agent = await getAgent(c.req.param('id'));
  if (!agent) return c.json({ error: 'Agent not found' }, 404);
  try {
    const record = lifecycleManager.pause(agent.id);
    await updateAgent(agent.id, { status: 'paused', lastAction: 'Lifecycle: paused', lastActionTime: new Date().toISOString() });
    return c.json(record);
  } catch (e: any) {
    return c.json({ error: e?.message || String(e) }, 409);
  }
});

app.post('/:id/lifecycle/resume', async (c) => {
  const agent = await getAgent(c.req.param('id'));
  if (!agent) return c.json({ error: 'Agent not found' }, 404);
  try {
    const record = lifecycleManager.resume(agent.id);
    await updateAgent(agent.id, { status: 'active', lastAction: 'Lifecycle: resumed', lastActionTime: new Date().toISOString() });
    return c.json(record);
  } catch (e: any) {
    return c.json({ error: e?.message || String(e) }, 409);
  }
});

app.post('/:id/lifecycle/stop', async (c) => {
  const agent = await getAgent(c.req.param('id'));
  if (!agent) return c.json({ error: 'Agent not found' }, 404);
  try {
    const record = lifecycleManager.stop(agent.id);
    await updateAgent(agent.id, { currentTask: '', progress: 0, lastAction: 'Lifecycle: stopping (graceful drain)', lastActionTime: new Date().toISOString() });
    return c.json(record);
  } catch (e: any) {
    return c.json({ error: e?.message || String(e) }, 409);
  }
});

app.post('/:id/lifecycle/reset', async (c) => {
  const agent = await getAgent(c.req.param('id'));
  if (!agent) return c.json({ error: 'Agent not found' }, 404);
  try {
    const record = lifecycleManager.reset(agent.id);
    await updateAgent(agent.id, { status: 'active', lastAction: 'Lifecycle: reset', lastActionTime: new Date().toISOString() });
    return c.json(record);
  } catch (e: any) {
    return c.json({ error: e?.message || String(e) }, 409);
  }
});

app.post('/:id/lifecycle/restart', async (c) => {
  const agent = await getAgent(c.req.param('id'));
  if (!agent) return c.json({ error: 'Agent not found' }, 404);
  try {
    const record = lifecycleManager.restart(agent.id);
    await updateAgent(agent.id, { status: 'active', lastAction: 'Lifecycle: restarted', lastActionTime: new Date().toISOString() });
    return c.json(record);
  } catch (e: any) {
    return c.json({ error: e?.message || String(e) }, 409);
  }
});

export default app;