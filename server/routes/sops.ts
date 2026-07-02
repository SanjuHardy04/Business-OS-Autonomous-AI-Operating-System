import { Hono } from 'hono';
import { getAllSops, getSop, createSop, updateSop, deleteSop, getAllExecutions, getExecution, resetSopsToSeed, isSopRunning } from '../sop/store';
import { runSop, runAllEnabledSops } from '../sop/engine';
import { CreateSopSchema, UpdateSopSchema } from '../sop/types';

const app = new Hono();

app.get('/', async (c) => {
  const dept = c.req.query('departmentId');
  const sops = getAllSops(dept || undefined);
  return c.json(sops);
});

app.get('/health', async (c) => {
  const all = getAllSops();
  const execs = getAllExecutions();
  const running = execs.filter(e => e.status === 'running');
  return c.json({
    totalSops: all.length,
    enabledSops: all.filter(s => s.enabled).length,
    totalExecutions: execs.length,
    runningNow: running.length,
    recentErrors: execs.filter(e => e.status === 'failed').slice(0, 5).map(e => ({
      sopName: e.sopName, error: e.error, time: e.completedAt,
    })),
  });
});

app.get('/:id', async (c) => {
  const sop = getSop(c.req.param('id'));
  if (!sop) return c.json({ error: 'SOP not found' }, 404);
  return c.json(sop);
});

app.post('/', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
  const parsed = CreateSopSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  const sop = createSop(parsed.data);
  return c.json(sop, 201);
});

app.put('/:id', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
  const parsed = UpdateSopSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  const sop = updateSop(c.req.param('id'), parsed.data);
  if (!sop) return c.json({ error: 'SOP not found' }, 404);
  return c.json(sop);
});

app.delete('/:id', async (c) => {
  const id = c.req.param('id');
  if (isSopRunning(id)) return c.json({ error: 'Cannot delete SOP while it is running' }, 409);
  const deleted = deleteSop(id);
  if (!deleted) return c.json({ error: 'SOP not found' }, 404);
  return c.json({ success: true });
});

app.post('/:id/run', async (c) => {
  const id = c.req.param('id');
  if (isSopRunning(id)) return c.json({ error: 'SOP is already running' }, 409);
  const execution = await runSop(id);
  if (!execution) return c.json({ error: 'SOP not found or disabled' }, 404);
  return c.json(execution);
});

app.post('/run-all', async (c) => {
  const results = await runAllEnabledSops();
  return c.json({ executed: results.length, results });
});

app.get('/executions', async (c) => {
  const sopId = c.req.query('sopId');
  const execs = getAllExecutions(sopId || undefined);
  return c.json(execs);
});

app.get('/executions/:id', async (c) => {
  const exec = getExecution(c.req.param('id'));
  if (!exec) return c.json({ error: 'Execution not found' }, 404);
  return c.json(exec);
});

app.post('/reset', async (c) => {
  resetSopsToSeed();
  return c.json({ success: true, message: 'SOPs reset to seed data' });
});

export default app;
