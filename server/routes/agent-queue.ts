import { Hono } from 'hono';
import { z } from 'zod';
import { agentQueue, type TaskPriority } from '../agents/queue';

const router = new Hono();

const EnqueueSchema = z.object({
  agentId: z.string().min(1),
  task: z.string().min(1),
  priority: z.coerce.number().int().min(1).max(5).optional(),
  metadata: z.object({}).passthrough().optional(),
});

const PrioritySchema = z.object({
  priority: z.number().int().min(1).max(5),
});

const ResultSchema = z.object({
  result: z.string(),
});

const ErrorSchema = z.object({
  error: z.string().min(1),
});

router.get('/health', (c) => {
  const s = agentQueue.stats();
  return c.json({ ok: true, ...s });
});

router.post('/', async (c) => {
  const body: unknown = await c.req.json();
  const parsed = EnqueueSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Validation failed', details: parsed.error.issues }, 400);
  }
  const priority = (parsed.data.priority ?? 3) as TaskPriority;
  const task = agentQueue.enqueue(parsed.data.agentId, parsed.data.task, priority, parsed.data.metadata);
  return c.json({ task }, 201);
});

router.get('/', (c) => {
  const agentId = c.req.query('agentId');
  const status = c.req.query('status');
  const all = agentQueue.getAll(agentId || undefined);
  if (status) {
    return c.json({ tasks: all.filter(t => t.status === status) });
  }
  return c.json({ tasks: all });
});

router.get('/peek', (c) => {
  const agentId = c.req.query('agentId');
  if (!agentId) return c.json({ error: 'agentId query param required' }, 400);
  const task = agentQueue.peek(agentId);
  return c.json({ task: task ?? null });
});

router.get('/:id', (c) => {
  const task = agentQueue.get(c.req.param('id'));
  if (!task) return c.json({ error: 'Task not found' }, 404);
  return c.json({ task });
});

router.post('/:id/dequeue', (c) => {
  const { id } = c.req.param();
  const taskRecord = agentQueue.get(id);
  if (!taskRecord) return c.json({ error: 'Task not found' }, 404);
  const task = agentQueue.dequeue(taskRecord.agentId);
  if (!task) return c.json({ error: 'Queue empty or task already dequeued' }, 409);
  return c.json({ task });
});

router.post('/:id/complete', async (c) => {
  const body: unknown = await c.req.json();
  const parsed = ResultSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'Validation failed', details: parsed.error.issues }, 400);
  const task = agentQueue.complete(c.req.param('id'), parsed.data.result);
  if (!task) return c.json({ error: 'Task not found or not running' }, 404);
  return c.json({ task });
});

router.post('/:id/fail', async (c) => {
  const body: unknown = await c.req.json();
  const parsed = ErrorSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'Validation failed', details: parsed.error.issues }, 400);
  const task = agentQueue.fail(c.req.param('id'), parsed.data.error);
  if (!task) return c.json({ error: 'Task not found' }, 404);
  return c.json({ task });
});

router.post('/:id/cancel', (c) => {
  const ok = agentQueue.cancel(c.req.param('id'));
  if (!ok) return c.json({ error: 'Task not found or cannot be cancelled' }, 404);
  return c.json({ ok });
});

router.post('/:id/promote', (c) => {
  const ok = agentQueue.promote(c.req.param('id'));
  if (!ok) return c.json({ error: 'Task not found or already at highest priority' }, 404);
  return c.json({ ok });
});

router.get('/stats', () => {
  return Response.json(agentQueue.stats());
});

router.get('/size/:agentId', (c) => {
  const size = agentQueue.size(c.req.param('agentId'));
  return c.json({ agentId: c.req.param('agentId'), size, hasNext: size > 0 });
});

router.delete('/clear', (c) => {
  const agentId = c.req.query('agentId');
  agentQueue.clear(agentId || undefined);
  return c.json({ ok: true });
});

router.delete('/clear-completed', (c) => {
  const agentId = c.req.query('agentId');
  agentQueue.clearCompleted(agentId || undefined);
  return c.json({ ok: true });
});

export { router as agentQueueRoutes };
