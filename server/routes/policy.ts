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

const app = new Hono();

app.get('/health', (c) => {
  try {
    const h = health();
    return c.json({ ...h, status: 'healthy' });
  } catch (err) {
    return c.json({ error: 'Policy system health check failed', status: 'unhealthy' }, 503);
  }
});

app.get('/', (c) => {
  try {
    const category = c.req.query('category');
    const policies = category ? getPoliciesByCategory(category) : getAllPolicies();
    return c.json({ policies, total: policies.length });
  } catch (err) {
    return c.json({ error: `Failed to list policies: ${err instanceof Error ? err.message : 'Unknown error'}` }, 500);
  }
});

app.get('/categories', (c) => {
  try {
    return c.json({ categories: POLICY_CATEGORY_INFO });
  } catch (err) {
    return c.json({ error: 'Failed to list categories' }, 500);
  }
});

app.get('/stats', (c) => {
  try {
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
  } catch (err) {
    return c.json({ error: 'Failed to get stats' }, 500);
  }
});

app.get('/violations', (c) => {
  try {
    const agentId = c.req.query('agentId');
    const policyId = c.req.query('policyId');
    const category = c.req.query('category');
    const severity = c.req.query('severity');
    const limit = Math.min(parseInt(c.req.query('limit') || '100', 10), 1000);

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
  } catch (err) {
    return c.json({ error: `Failed to list violations: ${err instanceof Error ? err.message : 'Unknown error'}` }, 500);
  }
});

app.get('/:id', (c) => {
  try {
    const policy = getPolicy(c.req.param('id'));
    if (!policy) return c.json({ error: 'Policy not found' }, 404);
    return c.json(policy);
  } catch (err) {
    return c.json({ error: 'Failed to get policy' }, 500);
  }
});

app.post('/', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const parsed = CreatePolicySchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
    }
    const policy = await createPolicy(parsed.data);
    if (!policy) return c.json({ error: 'Failed to create policy' }, 500);
    return c.json(policy, 201);
  } catch (err) {
    return c.json({ error: `Failed to create policy: ${err instanceof Error ? err.message : 'Unknown error'}` }, 500);
  }
});

app.put('/:id', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const policy = await updatePolicy(c.req.param('id'), body);
    if (!policy) return c.json({ error: 'Policy not found' }, 404);
    return c.json(policy);
  } catch (err) {
    return c.json({ error: `Failed to update policy: ${err instanceof Error ? err.message : 'Unknown error'}` }, 500);
  }
});

app.post('/:id/toggle', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    const enabled = body?.enabled !== undefined ? !!body.enabled : true;
    const policy = await togglePolicy(c.req.param('id'), enabled);
    if (!policy) return c.json({ error: 'Policy not found' }, 404);
    return c.json(policy);
  } catch (err) {
    return c.json({ error: `Failed to toggle policy: ${err instanceof Error ? err.message : 'Unknown error'}` }, 500);
  }
});

app.delete('/:id', async (c) => {
  try {
    const ok = await deletePolicy(c.req.param('id'));
    if (!ok) return c.json({ error: 'Policy not found' }, 404);
    return c.json({ success: true });
  } catch (err) {
    return c.json({ error: `Failed to delete policy: ${err instanceof Error ? err.message : 'Unknown error'}` }, 500);
  }
});

app.post('/evaluate', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const parsed = PolicyEvaluationRequestSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
    }
    const result = await evaluateAction(parsed.data);
    return c.json(result);
  } catch (err) {
    return c.json({ error: `Evaluation failed: ${err instanceof Error ? err.message : 'Unknown error'}` }, 500);
  }
});

app.post('/seed', async (c) => {
  try {
    const { seedData } = await import('../policy/seeds');
    const count = await seedPolicies(seedData);
    return c.json({ seeded: count, message: count > 0 ? `Seeded ${count} policies` : 'Policies already seeded' });
  } catch (err) {
    return c.json({ error: `Seed failed: ${err instanceof Error ? err.message : 'Unknown error'}` }, 500);
  }
});

app.post('/reset', async (c) => {
  try {
    await resetPolicies();
    return c.json({ success: true, message: 'Policy system reset. Run /seed to reinitialize.' });
  } catch (err) {
    return c.json({ error: `Reset failed: ${err instanceof Error ? err.message : 'Unknown error'}` }, 500);
  }
});

app.delete('/violations', async (c) => {
  try {
    const ok = await clearViolations();
    if (!ok) return c.json({ error: 'Failed to clear violations' }, 500);
    return c.json({ success: true });
  } catch (err) {
    return c.json({ error: `Failed to clear violations: ${err instanceof Error ? err.message : 'Unknown error'}` }, 500);
  }
});

export default app;
