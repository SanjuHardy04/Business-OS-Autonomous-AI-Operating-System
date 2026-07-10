import { Hono } from 'hono';
import { z } from 'zod';
import {
  createExperiment, runSandbox, runSafetyValidation, runCostValidation,
  approveExperiment, rejectExperiment, getExperiments, getExperiment,
  cancelExperiment, getAgentState, getAllAgentStates, getSummary,
  updateConfig, getConfig, runFullPipeline, runScheduledChecks,
  health, resetData,
} from '../sandbox/orchestrator';
import {
  getObservations, recordObservation, getObservationStats, getObservationCount,
} from '../sandbox/observations';
import { createHandler, parseBody } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';

const app = new Hono();

app.get('/health', createHandler((c) => {
  const h = health();
  return c.json(h);
}));

app.get('/', createHandler((c) => {
  const agentId = c.req.query('agentId');
  const status = c.req.query('status');
  const exps = getExperiments(agentId || undefined, status as any || undefined);
  return c.json({ experiments: exps, total: exps.length });
}));

app.post('/', createHandler(async (c) => {
  const body = await parseBody(c);
  if (!body) throw ApiError.badRequest('Invalid JSON body');
  const result = createExperiment(body);
  if (result.error) return c.json({ error: result.error }, 400);
  return c.json({ experiment: result.experiment }, 201);
}));

app.post('/full-pipeline', createHandler(async (c) => {
  const body = await parseBody(c);
  if (!body) throw ApiError.badRequest('Invalid JSON body');
  const result = runFullPipeline(body);
  if (result.errors.length > 0) {
    return c.json({ experiment: result.experiment, errors: result.errors, warnings: result.warnings }, 400);
  }
  return c.json({ experiment: result.experiment, errors: [], warnings: result.warnings }, 201);
}));

app.post('/:id/run-sandbox', createHandler((c) => {
  const result = runSandbox(c.req.param('id')!);
  if (result.error) return c.json({ error: result.error }, 400);
  return c.json({ experiment: result.experiment });
}));

app.post('/:id/validate-safety', createHandler((c) => {
  const result = runSafetyValidation(c.req.param('id')!);
  if (result.error) return c.json({ error: result.error }, 400);
  return c.json({ experiment: result.experiment });
}));

app.post('/:id/validate-cost', createHandler((c) => {
  const result = runCostValidation(c.req.param('id')!);
  if (result.error) return c.json({ error: result.error }, 400);
  return c.json({ experiment: result.experiment });
}));

const ApproveSchema = z.object({
  approvedBy: z.string().default('founder'),
});

const RejectSchema = z.object({
  reason: z.string().min(1),
  rejectedBy: z.string().default('founder'),
});

app.post('/:id/approve', createHandler(async (c) => {
  const body = await parseBody(c);
  const parsed = ApproveSchema.safeParse(body ?? {});
  if (!parsed.success) throw ApiError.badRequest('Invalid approval data');
  const result = approveExperiment(c.req.param('id')!, parsed.data.approvedBy);
  if (result.error) return c.json({ error: result.error }, 400);
  return c.json({ experiment: result.experiment });
}));

app.post('/:id/reject', createHandler(async (c) => {
  const body = await parseBody(c);
  const parsed = RejectSchema.safeParse(body ?? {});
  if (!parsed.success) throw ApiError.badRequest('Rejection reason required');
  const result = rejectExperiment(c.req.param('id')!, parsed.data.reason, parsed.data.rejectedBy);
  if (result.error) return c.json({ error: result.error }, 400);
  return c.json({ experiment: result.experiment });
}));

app.post('/:id/cancel', createHandler((c) => {
  const result = cancelExperiment(c.req.param('id')!);
  if (result.error) return c.json({ error: result.error }, 400);
  return c.json({ experiment: result.experiment });
}));

app.get('/summary', createHandler((c) => {
  return c.json(getSummary());
}));

app.get('/config', createHandler((c) => {
  return c.json(getConfig());
}));

app.put('/config', createHandler(async (c) => {
  const body = await parseBody(c);
  if (!body) throw ApiError.badRequest('Invalid JSON body');
  const updated = updateConfig(body);
  return c.json(updated);
}));

app.get('/observations', createHandler((c) => {
  const agentId = c.req.query('agentId');
  const limit = parseInt(c.req.query('limit') || '100');
  const obs = getObservations(agentId || undefined, Math.min(limit, 1000));
  return c.json({ observations: obs, total: obs.length });
}));

app.post('/observations', createHandler(async (c) => {
  const body = await parseBody(c);
  if (!body) throw ApiError.badRequest('Invalid JSON body');
  const obs = recordObservation(body);
  if (!obs) throw ApiError.badRequest('Invalid observation data');
  return c.json({ observation: obs }, 201);
}));

app.get('/observations/stats', createHandler((c) => {
  const stats = getObservationStats();
  return c.json(stats);
}));

app.get('/agents', createHandler((c) => {
  const states = getAllAgentStates();
  return c.json({ agents: states, total: states.length });
}));

app.get('/agents/:agentId', createHandler((c) => {
  const state = getAgentState(c.req.param('agentId')!);
  if (!state) throw ApiError.notFound('Agent state', c.req.param('agentId')!);
  return c.json(state);
}));

app.post('/scheduled-checks', createHandler((c) => {
  const result = runScheduledChecks();
  return c.json(result);
}));

app.post('/reset', createHandler((c) => {
  resetData();
  return c.json({ status: 'reset' });
}));

// ⚠️ Parameterized routes LAST — prevents static route hijack
app.get('/:id', createHandler((c) => {
  const exp = getExperiment(c.req.param('id')!);
  if (!exp) throw ApiError.notFound('Experiment', c.req.param('id')!);
  return c.json(exp);
}));

export default app;
