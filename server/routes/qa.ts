import { Hono } from 'hono';
import type { QARule, QAMessage } from '../qa/types';
import { QARuleSchema, QAMessageSchema } from '../qa/types';
import { QAEngine } from '../qa/engine';
import { createHandler } from '../lib/BaseRouter';

let engine: QAEngine | null = null;

export function initQAEngine(dataDir: string, existingRules?: QARule[]): QAEngine {
  engine = new QAEngine(dataDir, existingRules);
  return engine;
}

export function getQAEngine(): QAEngine {
  if (!engine) throw new Error('QA engine not initialized. Call initQAEngine() first.');
  return engine;
}

const app = new Hono();

app.get('/health', createHandler(async (c) => {
  const eng = getQAEngine();
  return c.json(eng.getHealth());
}));

app.get('/stats', createHandler(async (c) => {
  const eng = getQAEngine();
  return c.json(eng.getStats());
}));

app.get('/rules', createHandler(async (c) => {
  const eng = getQAEngine();
  const department = c.req.query('department');
  if (department) {
    return c.json(eng.getRulesForDepartment(department));
  }
  return c.json(eng.rules);
}));

app.get('/rules/:id', createHandler(async (c) => {
  const eng = getQAEngine();
  const id = c.req.param('id');
  const rule = eng.rules.find(r => r.id === id);
  if (!rule) {
    c.status(404);
    return c.json({ error: 'Rule not found' });
  }
  return c.json(rule);
}));

app.post('/rules', createHandler(async (c) => {
  const eng = getQAEngine();
  const body = await c.req.json();
  const parsed = QARuleSchema.parse(body);
  const ok = eng.addRule(parsed);
  if (!ok) {
    c.status(409);
    return c.json({ error: 'Rule already exists with this ID' });
  }
  c.status(201);
  return c.json(parsed);
}));

app.patch('/rules/:id', createHandler(async (c) => {
  const eng = getQAEngine();
  const id = c.req.param('id');
  const body = await c.req.json();
  const updated = eng.updateRule(id, body);
  if (!updated) {
    c.status(404);
    return c.json({ error: 'Rule not found or invalid update' });
  }
  return c.json(updated);
}));

app.delete('/rules/:id', createHandler(async (c) => {
  const eng = getQAEngine();
  const id = c.req.param('id');
  const ok = eng.deleteRule(id);
  if (!ok) {
    c.status(404);
    return c.json({ error: 'Rule not found' });
  }
  return c.json({ success: true });
}));

app.post('/check', createHandler(async (c) => {
  const eng = getQAEngine();
  const body = await c.req.json();
  const message = QAMessageSchema.parse(body);
  const result = eng.checkMessage(message);
  return c.json(result);
}));

app.post('/seed', createHandler(async (c) => {
  const eng = getQAEngine();
  const count = eng.seedDefaultRules();
  return c.json({ seeded: count });
}));

app.get('/agent/:agentId', createHandler(async (c) => {
  const eng = getQAEngine();
  const agentId = c.req.param('agentId');
  const scores = eng.getAgentScores(agentId);
  if (!scores) {
    c.status(404);
    return c.json({ error: 'No scores found for agent' });
  }
  return c.json(scores);
}));

app.get('/config', createHandler(async (c) => {
  return c.json(getQAEngine().getConfig());
}));

app.patch('/config', createHandler(async (c) => {
  const body = await c.req.json();
  const updated = getQAEngine().updateConfig(body);
  return c.json(updated);
}));

export default app;
