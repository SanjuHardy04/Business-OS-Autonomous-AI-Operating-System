import { Hono } from 'hono';
import { TaskEngine } from './engine';
import {
  CreateTaskSchema, UpdateTaskSchema, TaskFilterSchema, GenerateTaskSchema,
  ApproveTaskSchema, TASK_STATUSES, PRIORITY_LEVELS, TASK_SOURCES,
} from './types';

export default function createTaskRoutes(engine: TaskEngine): Hono {
  const app = new Hono();
  const PriorityEnum = ['critical', 'high', 'medium', 'low'] as const;

  app.post('/', async (c) => {
    const body = await c.req.json();
    const parsed = CreateTaskSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: 'Invalid input', details: parsed.error.flatten() }, 400);
    const task = await engine.createTask(parsed.data);
    return c.json(task, 201);
  });

  app.get('/', async (c) => {
    const filter: Record<string, unknown> = {};
    const q = c.req.query('status');
    if (q && TASK_STATUSES.includes(q as typeof TASK_STATUSES[number])) filter.status = q;
    const p = c.req.query('priority');
    if (p && PRIORITY_LEVELS.includes(p as typeof PRIORITY_LEVELS[number])) filter.priority = p;
    const src = c.req.query('source');
    if (src && TASK_SOURCES.includes(src as typeof TASK_SOURCES[number])) filter.source = src;
    if (c.req.query('assignedTo')) filter.assignedTo = c.req.query('assignedTo');
    if (c.req.query('projectId')) filter.projectId = c.req.query('projectId');
    if (c.req.query('tag')) filter.tag = c.req.query('tag');
    if (c.req.query('search')) filter.search = c.req.query('search');
    if (c.req.query('overdue') === 'true') filter.overdue = true;
    if (c.req.query('needsApproval') === 'true') filter.needsApproval = true;
    if (c.req.query('includeDeleted') === 'true') filter.includeDeleted = true;
    if (c.req.query('sortBy')) filter.sortBy = c.req.query('sortBy');
    if (c.req.query('sortOrder')) filter.sortOrder = c.req.query('sortOrder');
    if (c.req.query('limit')) filter.limit = parseInt(c.req.query('limit')!, 10);
    if (c.req.query('offset')) filter.offset = parseInt(c.req.query('offset')!, 10);
    const parsed = TaskFilterSchema.safeParse(filter);
    if (!parsed.success) return c.json({ error: 'Invalid filter', details: parsed.error.flatten() }, 400);
    const result = await engine.listTasks(parsed.data);
    return c.json(result);
  });

  app.get('/stats', async (c) => {
    const stats = await engine.getStats();
    return c.json(stats);
  });

  app.get('/:id', async (c) => {
    const task = await engine.getTask(c.req.param('id'));
    if (!task) return c.json({ error: 'Task not found' }, 404);
    return c.json(task);
  });

  app.patch('/:id', async (c) => {
    const body = await c.req.json();
    const parsed = UpdateTaskSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: 'Invalid input', details: parsed.error.flatten() }, 400);
    try {
      const task = await engine.updateTask(c.req.param('id'), parsed.data);
      if (!task) return c.json({ error: 'Task not found' }, 404);
      return c.json(task);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Invalid update';
      return c.json({ error: message }, 400);
    }
  });

  app.delete('/:id', async (c) => {
    const deleted = await engine.deleteTask(c.req.param('id'));
    if (!deleted) return c.json({ error: 'Task not found' }, 404);
    return c.json({ success: true });
  });

  app.post('/approve', async (c) => {
    const body = await c.req.json();
    const parsed = ApproveTaskSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: 'Invalid input', details: parsed.error.flatten() }, 400);
    const tasks = await engine.approveTasks(parsed.data.taskIds);
    return c.json({ approved: tasks.length, tasks });
  });

  app.post('/assign/:id', async (c) => {
    const body = await c.req.json();
    if (!body.assignee || typeof body.assignee !== 'string') return c.json({ error: 'assignee required' }, 400);
    const task = await engine.assignTask(c.req.param('id'), body.assignee);
    if (!task) return c.json({ error: 'Task not found' }, 404);
    return c.json(task);
  });

  app.post('/reorder/:id', async (c) => {
    const body = await c.req.json();
    if (!PriorityEnum.includes(body.priority)) return c.json({ error: 'Invalid priority. Use: critical, high, medium, low' }, 400);
    const task = await engine.reorderTask(c.req.param('id'), body.priority);
    if (!task) return c.json({ error: 'Task not found' }, 404);
    return c.json(task);
  });

  app.post('/generate', async (c) => {
    const body = await c.req.json();
    const parsed = GenerateTaskSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: 'Invalid input', details: parsed.error.flatten() }, 400);
    const tasks = await engine.generateTasks(parsed.data.source, parsed.data.context, parsed.data.instructions);
    return c.json({ count: tasks.length, tasks }, 201);
  });

  app.get('/:id/timeline', async (c) => {
    const timeline = await engine.getTimeline(c.req.param('id'));
    if (timeline.length === 0) return c.json({ error: 'Task not found' }, 404);
    return c.json(timeline);
  });

  app.post('/archive', async (c) => {
    const archived = await engine.autoArchive();
    return c.json({ archived });
  });

  app.post('/prune', async (c) => {
    const pruned = await engine.prune();
    return c.json({ pruned });
  });

  return app;
}
