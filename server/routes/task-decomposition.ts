import { Hono } from 'hono';
import { taskDecompositionEngine } from '../agents/advanced/task-decomposition';

const app = new Hono();

// ─── Decompose ──────────────────────────────────────────────────────────

app.post('/decompose', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !body.description) return c.json({ error: 'description required' }, 400);
  try {
    const plan = taskDecompositionEngine.decompose(body.description, body.config);
    return c.json(plan, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

// ─── Get Plan(s) ────────────────────────────────────────────────────────

app.get('/plan/:planId', (c) => {
  const plan = taskDecompositionEngine.getPlan(c.req.param('planId'));
  if (!plan) return c.json({ error: 'Plan not found' }, 404);
  return c.json(plan);
});

app.get('/plans', (_c) => {
  return _c.json(taskDecompositionEngine.listPlans());
});

// ─── Task Status ────────────────────────────────────────────────────────

app.put('/plan/:planId/task/:taskId/status', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !body.status) return c.json({ error: 'status required' }, 400);
  try {
    const task = taskDecompositionEngine.updateTaskStatus(c.req.param('planId'), c.req.param('taskId'), body.status);
    return c.json(task);
  } catch (e: any) {
    return c.json({ error: e.message }, 404);
  }
});

// ─── Pending Tasks ──────────────────────────────────────────────────────

app.get('/plan/:planId/pending', (c) => {
  return c.json(taskDecompositionEngine.getPendingTasks(c.req.param('planId')));
});

app.get('/pending', (_c) => {
  return _c.json(taskDecompositionEngine.getPendingTasks());
});

// ─── Ready Tasks ────────────────────────────────────────────────────────

app.get('/plan/:planId/ready', (c) => {
  return c.json(taskDecompositionEngine.getTasksReadyForExecution(c.req.param('planId')));
});

// ─── Parallel Batches ───────────────────────────────────────────────────

app.get('/plan/:planId/batches', (c) => {
  return c.json(taskDecompositionEngine.getParallelBatches(c.req.param('planId')));
});

// ─── Critical Path ──────────────────────────────────────────────────────

app.get('/plan/:planId/critical-path', (c) => {
  return c.json(taskDecompositionEngine.getCriticalPath(c.req.param('planId')));
});

// ─── Assign Task ────────────────────────────────────────────────────────

app.put('/plan/:planId/task/:taskId/assign', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !body.agentId) return c.json({ error: 'agentId required' }, 400);
  try {
    const task = taskDecompositionEngine.assignTask(c.req.param('planId'), c.req.param('taskId'), body.agentId);
    return c.json(task);
  } catch (e: any) {
    return c.json({ error: e.message }, 404);
  }
});

// ─── Remove Plan ────────────────────────────────────────────────────────

app.delete('/plan/:planId', (c) => {
  const removed = taskDecompositionEngine.removePlan(c.req.param('planId'));
  if (!removed) return c.json({ error: 'Plan not found' }, 404);
  return c.json({ removed });
});

// ─── Stats & Health ─────────────────────────────────────────────────────

app.get('/stats', (_c) => {
  return _c.json(taskDecompositionEngine.getStats());
});

app.get('/health', (_c) => {
  return _c.json(taskDecompositionEngine.getHealth());
});

// ─── Export / Import ────────────────────────────────────────────────────

app.get('/export', (_c) => {
  return _c.json(taskDecompositionEngine.exportData());
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = taskDecompositionEngine.importData(body);
    return c.json(result, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

export default app;
