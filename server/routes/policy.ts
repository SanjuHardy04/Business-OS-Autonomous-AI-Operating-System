import { Hono } from 'hono';
import {
  getAllPolicies, getPolicy, getPoliciesByCategory,
  createPolicy, updatePolicy, togglePolicy, deletePolicy,
  seedPolicies, resetPolicies, health,
  getAllViolations, getViolationsForAgent, getViolationsByPolicy,
  getViolationsByCategory, getViolationsBySeverity, clearViolations,
  getViolationsCount,
} from '../policy/store';
import { evaluateAction, getPolicyStats } from '../policy/engine';
import { CreatePolicySchema, PolicyEvaluationRequestSchema, POLICY_CATEGORY_INFO, categoryLabel } from '../policy/types';
import { createHandler, validateBody, safeInt } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';

const app = new Hono();

app.get('/health', createHandler((c) => {
  const h = health();
  return c.json({ ...h, status: 'healthy' });
}));

app.get('/', createHandler((c) => {
  const category = c.req.query('category');
  const policies = category ? getPoliciesByCategory(category) : getAllPolicies();
  return c.json({ policies, total: policies.length });
}));

app.get('/categories', createHandler((c) => {
  return c.json({ categories: POLICY_CATEGORY_INFO });
}));

app.get('/stats', createHandler((c) => {
  const stats = getPolicyStats();
  const violations = getViolationsCount();
  const allPolicies = getAllPolicies();
  const bySeverity = { critical: 0, high: 0, medium: 0, low: 0 } as Record<string, number>;
  const byAction = { block: 0, warn: 0, log: 0 } as Record<string, number>;
  for (const p of allPolicies) {
    bySeverity[p.severity] = (bySeverity[p.severity] || 0) + 1;
    byAction[p.action] = (byAction[p.action] || 0) + 1;
  }
  const policyCount = allPolicies.length;
  const enabledCount = stats.totalEnabled;
  return c.json({ ...stats, policyCount, enabledCount, disabledCount: policyCount - enabledCount, violations, bySeverity, byAction });
}));

app.get('/violations', createHandler((c) => {
  const agentId = c.req.query('agentId');
  const policyId = c.req.query('policyId');
  const category = c.req.query('category');
  const severity = c.req.query('severity');
  const limit = safeInt(c.req.query('limit'), 100, 1, 1000);

  let violations;
  if (agentId) violations = getViolationsForAgent(agentId, limit);
  else if (policyId) violations = getViolationsByPolicy(policyId, limit);
  else if (category) violations = getViolationsByCategory(category, limit);
  else if (severity) violations = getViolationsBySeverity(severity, limit);
  else {
    violations = getAllViolations()
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, limit);
  }
  return c.json({ violations, total: violations.length });
}));

app.get('/:id', createHandler((c) => {
  const policy = getPolicy(c.req.param('id')!);
  if (!policy) throw ApiError.notFound('Policy', c.req.param('id')!);
  return c.json(policy);
}));

app.post('/', createHandler(async (c) => {
  const data = await validateBody(c, CreatePolicySchema);
  const policy = await createPolicy(data);
  if (!policy) throw ApiError.internal('Failed to create policy');
  return c.json(policy, 201);
}));

app.put('/:id', createHandler(async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) throw ApiError.badRequest('Invalid JSON body');
  const policy = await updatePolicy(c.req.param('id')!, body);
  if (!policy) throw ApiError.notFound('Policy', c.req.param('id')!);
  return c.json(policy);
}));

app.post('/:id/toggle', createHandler(async (c) => {
  const body = await c.req.json().catch(() => null);
  const enabled = body?.enabled !== undefined ? !!body.enabled : true;
  const policy = await togglePolicy(c.req.param('id')!, enabled);
  if (!policy) throw ApiError.notFound('Policy', c.req.param('id')!);
  return c.json(policy);
}));

app.delete('/:id', createHandler(async (c) => {
  const ok = await deletePolicy(c.req.param('id')!);
  if (!ok) throw ApiError.notFound('Policy', c.req.param('id')!);
  return c.json({ success: true });
}));

app.post('/evaluate', createHandler(async (c) => {
  const data = await validateBody(c, PolicyEvaluationRequestSchema);
  const result = await evaluateAction(data);
  return c.json(result);
}));

app.post('/seed', createHandler(async (c) => {
  const { seedData } = await import('../policy/seeds');
  const count = await seedPolicies(seedData);
  return c.json({ seeded: count, message: count > 0 ? `Seeded ${count} policies` : 'Policies already seeded' });
}));

app.post('/reset', createHandler(async (c) => {
  await resetPolicies();
  return c.json({ success: true, message: 'Policy system reset. Run /seed to reinitialize.' });
}));

app.delete('/violations', createHandler(async (c) => {
  const ok = await clearViolations();
  if (!ok) throw ApiError.internal('Failed to clear violations');
  return c.json({ success: true });
}));

export default app;
