import { Hono } from 'hono';
import { cronScheduler, CronTaskSpecSchema } from '../agents/advanced/cron-scheduler';
import { getEngine, getHistoryStore } from '../scheduler';

const app = new Hono();

// ─── Config ───────────────────────────────────────────────────────

app.get('/config', (c) => {
  return c.json(cronScheduler.getConfig());
});

app.put('/config', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const config = cronScheduler.updateConfig(body);
  return c.json(config);
});

// ─── Tasks ─────────────────────────────────────────────────────────

app.get('/tasks', (c) => {
  return c.json(cronScheduler.getAllTasks());
});

app.get('/tasks/:taskId', (c) => {
  const task = cronScheduler.getTask(c.req.param('taskId'));
  if (!task) return c.json({ error: 'Task not found' }, 404);
  return c.json(task);
});

app.post('/tasks', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const parsed = CronTaskSpecSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
  const task = cronScheduler.registerTask(parsed.data);
  return c.json(task, 201);
});

app.delete('/tasks/:taskId', (c) => {
  const removed = cronScheduler.removeTask(c.req.param('taskId'));
  if (!removed) return c.json({ error: 'Task not found' }, 404);
  return c.json({ success: true });
});

// ─── Trigger ───────────────────────────────────────────────────────

app.post('/tasks/:taskId/trigger', (c) => {
  const task = cronScheduler.getTask(c.req.param('taskId'));
  if (!task) return c.json({ error: 'Task not found' }, 404);
  if (!task.enabled) return c.json({ error: 'Task is disabled' }, 400);
  const updated = cronScheduler.markTaskRun(task.taskId, 'triggered');
  return c.json(updated);
});

// ─── Due Tasks ─────────────────────────────────────────────────────

app.get('/due', (c) => {
  const tasks = cronScheduler.getDueTasks();
  return c.json(tasks);
});

// ─── Stats & Health ────────────────────────────────────────────────

app.get('/stats', (c) => {
  return c.json(cronScheduler.getStats());
});

app.get('/health', (c) => {
  return c.json(cronScheduler.getHealth());
});

// ─── Data ──────────────────────────────────────────────────────────

app.get('/export', (c) => {
  return c.json(cronScheduler.exportData());
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = cronScheduler.importData(body);
    return c.json(result);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

// ─── Run History ───────────────────────────────────────────────

app.get('/run-history', (c) => {
  const history = getHistoryStore();
  if (!history) return c.json({ error: 'Scheduler not initialized' }, 503);
  const limit = Math.min(Math.max(parseInt(c.req.query('limit') || '50', 10) || 50, 1), 1000);
  const taskId = c.req.query('taskId');
  if (taskId) return c.json(history.getByTaskId(taskId));
  return c.json(history.getRecent(limit));
});

// ─── Next Runs ─────────────────────────────────────────────────

app.get('/next-runs', (c) => {
  const engine = getEngine();
  if (!engine) return c.json({ error: 'Scheduler not initialized' }, 503);
  const tasks = cronScheduler.getAllTasks();
  const nextRuns = tasks.map(task => ({
    taskId: task.taskId,
    name: task.name,
    enabled: task.enabled,
    cronExpression: task.cronExpression,
    nextRun: engine.computeNextRunTime(task)?.toISOString() ?? null,
  }));
  return c.json(nextRuns);
});

// ─── Engine Control ────────────────────────────────────────────

app.post('/start', (c) => {
  const engine = getEngine();
  if (!engine) return c.json({ error: 'Scheduler not initialized' }, 503);
  engine.start();
  return c.json({ status: 'started' });
});

app.post('/stop', (c) => {
  const engine = getEngine();
  if (!engine) return c.json({ error: 'Scheduler not initialized' }, 503);
  engine.stop();
  return c.json({ status: 'stopped' });
});

export default app;
