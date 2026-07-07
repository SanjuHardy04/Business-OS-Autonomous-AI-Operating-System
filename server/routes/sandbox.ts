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

const app = new Hono();

app.get('/health', (c) => {
  try {
    const h = health();
    return c.json(h);
  } catch (err) {
    return c.json({ error: 'Sandbox health check failed', status: 'unhealthy' }, 503);
  }
});

app.get('/', (c) => {
  try {
    const agentId = c.req.query('agentId');
    const status = c.req.query('status');
    const exps = getExperiments(agentId || undefined, status as any || undefined);
    return c.json({ experiments: exps, total: exps.length });
  } catch (err) {
    return c.json({ error: `Failed to list experiments: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const result = createExperiment(body);
    if (result.error) return c.json({ error: result.error }, 400);
    return c.json({ experiment: result.experiment }, 201);
  } catch (err) {
    return c.json({ error: `Failed to create experiment: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/full-pipeline', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const result = runFullPipeline(body);
    if (result.errors.length > 0) {
      return c.json({ experiment: result.experiment, errors: result.errors, warnings: result.warnings }, 400);
    }
    return c.json({ experiment: result.experiment, errors: [], warnings: result.warnings }, 201);
  } catch (err) {
    return c.json({ error: `Full pipeline failed: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/:id/run-sandbox', (c) => {
  try {
    const result = runSandbox(c.req.param('id'));
    if (result.error) return c.json({ error: result.error }, 400);
    return c.json({ experiment: result.experiment });
  } catch (err) {
    return c.json({ error: `Failed to run sandbox: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/:id/validate-safety', (c) => {
  try {
    const result = runSafetyValidation(c.req.param('id'));
    if (result.error) return c.json({ error: result.error }, 400);
    return c.json({ experiment: result.experiment });
  } catch (err) {
    return c.json({ error: `Safety validation failed: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/:id/validate-cost', (c) => {
  try {
    const result = runCostValidation(c.req.param('id'));
    if (result.error) return c.json({ error: result.error }, 400);
    return c.json({ experiment: result.experiment });
  } catch (err) {
    return c.json({ error: `Cost validation failed: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

const ApproveSchema = z.object({
  approvedBy: z.string().default('founder'),
});

const RejectSchema = z.object({
  reason: z.string().min(1),
  rejectedBy: z.string().default('founder'),
});

app.post('/:id/approve', async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    const parsed = ApproveSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: 'Invalid approval data' }, 400);
    const result = approveExperiment(c.req.param('id'), parsed.data.approvedBy);
    if (result.error) return c.json({ error: result.error }, 400);
    return c.json({ experiment: result.experiment });
  } catch (err) {
    return c.json({ error: `Approval failed: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/:id/reject', async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    const parsed = RejectSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: 'Rejection reason required' }, 400);
    const result = rejectExperiment(c.req.param('id'), parsed.data.reason, parsed.data.rejectedBy);
    if (result.error) return c.json({ error: result.error }, 400);
    return c.json({ experiment: result.experiment });
  } catch (err) {
    return c.json({ error: `Rejection failed: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/:id/cancel', (c) => {
  try {
    const result = cancelExperiment(c.req.param('id'));
    if (result.error) return c.json({ error: result.error }, 400);
    return c.json({ experiment: result.experiment });
  } catch (err) {
    return c.json({ error: `Cancel failed: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.get('/summary', (c) => {
  try {
    return c.json(getSummary());
  } catch (err) {
    return c.json({ error: 'Failed to get summary' }, 500);
  }
});

app.get('/config', (c) => {
  try {
    return c.json(getConfig());
  } catch (err) {
    return c.json({ error: 'Failed to get config' }, 500);
  }
});

app.put('/config', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const updated = updateConfig(body);
    return c.json(updated);
  } catch (err) {
    return c.json({ error: `Failed to update config: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.get('/observations', (c) => {
  try {
    const agentId = c.req.query('agentId');
    const limit = parseInt(c.req.query('limit') || '100');
    const obs = getObservations(agentId || undefined, Math.min(limit, 1000));
    return c.json({ observations: obs, total: obs.length });
  } catch (err) {
    return c.json({ error: 'Failed to get observations' }, 500);
  }
});

app.post('/observations', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const obs = recordObservation(body);
    if (!obs) return c.json({ error: 'Invalid observation data' }, 400);
    return c.json({ observation: obs }, 201);
  } catch (err) {
    return c.json({ error: `Failed to record observation: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.get('/observations/stats', (c) => {
  try {
    const stats = getObservationStats();
    return c.json(stats);
  } catch (err) {
    return c.json({ error: 'Failed to get observation stats' }, 500);
  }
});

app.get('/agents', (c) => {
  try {
    const states = getAllAgentStates();
    return c.json({ agents: states, total: states.length });
  } catch (err) {
    return c.json({ error: 'Failed to list agent states' }, 500);
  }
});

app.get('/agents/:agentId', (c) => {
  try {
    const state = getAgentState(c.req.param('agentId'));
    if (!state) return c.json({ error: 'Agent state not found' }, 404);
    return c.json(state);
  } catch (err) {
    return c.json({ error: 'Failed to get agent state' }, 500);
  }
});

app.post('/scheduled-checks', (c) => {
  try {
    const result = runScheduledChecks();
    return c.json(result);
  } catch (err) {
    return c.json({ error: 'Scheduled checks failed' }, 500);
  }
});

app.post('/reset', (c) => {
  try {
    resetData();
    return c.json({ status: 'reset' });
  } catch (err) {
    return c.json({ error: 'Reset failed' }, 500);
  }
});

// ⚠️ Parameterized routes LAST — prevents static route hijack
app.get('/:id', (c) => {
  try {
    const exp = getExperiment(c.req.param('id'));
    if (!exp) return c.json({ error: 'Experiment not found' }, 404);
    return c.json(exp);
  } catch (err) {
    return c.json({ error: `Failed to get experiment: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

export default app;
