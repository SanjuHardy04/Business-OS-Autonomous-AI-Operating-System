import { Hono } from 'hono';
import { createHandler, validateBody } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';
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

app.get('/:id', createHandler(async (c) => {
  const sop = getSop(c.req.param('id')!);
  if (!sop) throw ApiError.notFound('SOP', c.req.param('id')!);
  return c.json(sop);
}));

app.post('/', createHandler(async (c) => {
  const data = await validateBody(c, CreateSopSchema);
  const sop = createSop(data);
  return c.json(sop, 201);
}));

app.put('/:id', createHandler(async (c) => {
  const data = await validateBody(c, UpdateSopSchema);
  const sop = updateSop(c.req.param('id')!, data);
  if (!sop) throw ApiError.notFound('SOP', c.req.param('id')!);
  return c.json(sop);
}));

app.delete('/:id', createHandler(async (c) => {
  const id = c.req.param('id')!;
  if (isSopRunning(id)) throw ApiError.conflict('Cannot delete SOP while it is running');
  const deleted = deleteSop(id);
  if (!deleted) throw ApiError.notFound('SOP', id);
  return c.json({ success: true });
}));

app.post('/:id/run', createHandler(async (c) => {
  const id = c.req.param('id')!;
  if (isSopRunning(id)) throw ApiError.conflict('SOP is already running');
  const execution = await runSop(id);
  if (!execution) throw ApiError.notFound('SOP', id);
  return c.json(execution);
}));

app.post('/run-all', async (c) => {
  const results = await runAllEnabledSops();
  return c.json({ executed: results.length, results });
});

app.get('/executions', async (c) => {
  const sopId = c.req.query('sopId');
  const execs = getAllExecutions(sopId || undefined);
  return c.json(execs);
});

app.get('/executions/:id', createHandler(async (c) => {
  const exec = getExecution(c.req.param('id')!);
  if (!exec) throw ApiError.notFound('Execution', c.req.param('id')!);
  return c.json(exec);
}));

app.post('/reset', async (c) => {
  resetSopsToSeed();
  return c.json({ success: true, message: 'SOPs reset to seed data' });
});

export default app;
