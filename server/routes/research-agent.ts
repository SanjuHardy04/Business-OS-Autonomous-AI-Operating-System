import { Hono } from 'hono';
import { ABTestingFramework } from '../agents/advanced/ab-testing';
import { ResearchAgentEngine } from '../agents/advanced/research-agent';

export const researchAgentEngine = new ResearchAgentEngine(new ABTestingFramework());

const app = new Hono();

// ─── Program CRUD ─────────────────────────────────────────────────

app.post('/program', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const program = researchAgentEngine.setProgram(body);
    return c.json(program, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.get('/program/:id', (c) => {
  const id = c.req.param('id');
  const program = researchAgentEngine.getProgram(id);
  if (!program) return c.json({ error: 'Program not found' }, 404);
  return c.json(program);
});

app.put('/program/:id', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const program = researchAgentEngine.setProgram({ ...body, id });
    return c.json(program);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.delete('/program/:id', (c) => {
  const id = c.req.param('id');
  const removed = researchAgentEngine.removeProgram(id);
  if (!removed) return c.json({ error: 'Program not found' }, 404);
  return c.json({ success: true });
});

app.get('/programs', (c) => {
  return c.json(researchAgentEngine.listPrograms());
});

// ─── Run ─────────────────────────────────────────────────────────

app.post('/:programId/run', async (c) => {
  const programId = c.req.param('programId');
  try {
    const runs = await researchAgentEngine.run(programId);
    return c.json(runs, 201);
  } catch (e: any) {
    if (e.message?.includes('not found')) return c.json({ error: e.message }, 404);
    return c.json({ error: e.message }, 400);
  }
});

app.get('/runs', (c) => {
  const programId = c.req.query('programId');
  return c.json(researchAgentEngine.getRuns(programId || undefined));
});

app.get('/runs/:id', (c) => {
  const id = c.req.param('id');
  const run = researchAgentEngine.getRun(id);
  if (!run) return c.json({ error: 'Run not found' }, 404);
  return c.json(run);
});

// ─── Analysis ─────────────────────────────────────────────────────

app.post('/:programId/analyze', (c) => {
  const programId = c.req.param('programId');
  try {
    const convergence = researchAgentEngine.analyze(programId);
    return c.json(convergence);
  } catch (e: any) {
    return c.json({ error: e.message }, 404);
  }
});

app.get('/:programId/optimal', (c) => {
  const programId = c.req.param('programId');
  const config = researchAgentEngine.getOptimalConfig(programId);
  if (!config) return c.json({ message: 'No optimal config yet' }, 200);
  return c.json(config);
});

app.get('/:programId/convergence', (c) => {
  const programId = c.req.param('programId');
  return c.json(researchAgentEngine.getConvergence(programId));
});

// ─── Stats & Health ──────────────────────────────────────────────

app.get('/stats', (c) => {
  return c.json(researchAgentEngine.getStats());
});

app.get('/health', (c) => {
  return c.json(researchAgentEngine.getHealth());
});

// ─── Data ─────────────────────────────────────────────────────────

app.get('/export', (c) => {
  return c.json(researchAgentEngine.exportData());
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = researchAgentEngine.importData(body);
    return c.json(result, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

export default app;
