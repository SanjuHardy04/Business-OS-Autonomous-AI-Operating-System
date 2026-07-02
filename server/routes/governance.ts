import { Hono } from 'hono';
import { getMatrix, setPermission, resetMatrix, DEFAULT_MATRIX } from '../governance/matrix';
import { getAllBudgets, getBudget, setBudget, resetBudgets } from '../governance/budget';
import { getAuditLog, clearAuditLog } from '../governance/audit';
import { enforce, recordActionComplete } from '../governance/enforcer';
import { ROLES, ACTION_TYPES, AUTHORITY_LEVELS } from '../governance/types';

const app = new Hono();

app.get('/matrix', async (c) => {
  return c.json({ matrix: getMatrix(), defaults: DEFAULT_MATRIX, roles: ROLES, actions: ACTION_TYPES });
});

app.put('/matrix/:role/:action', async (c) => {
  const role = c.req.param('role') as any;
  const action = c.req.param('action') as any;
  const body = await c.req.json().catch(() => null);

  if (!ROLES.includes(role)) return c.json({ error: `Invalid role. Valid: ${ROLES.join(', ')}` }, 400);
  if (!ACTION_TYPES.includes(action)) return c.json({ error: `Invalid action. Valid: ${ACTION_TYPES.join(', ')}` }, 400);

  const level = body?.level || null;
  if (level && !AUTHORITY_LEVELS.includes(level)) {
    return c.json({ error: `Invalid authority level. Valid: ${AUTHORITY_LEVELS.join(', ')}` }, 400);
  }

  setPermission(role, action, level);
  return c.json({ success: true, matrix: getMatrix() });
});

app.post('/matrix/reset', async (c) => {
  resetMatrix();
  return c.json({ success: true });
});

app.get('/budgets', async (c) => {
  return c.json({ budgets: getAllBudgets() });
});

app.get('/budgets/:agentId', async (c) => {
  const budget = getBudget(c.req.param('agentId'));
  if (!budget) return c.json({ error: 'Agent not found' }, 404);
  return c.json(budget);
});

app.put('/budgets/:agentId', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Invalid JSON' }, 400);
  const result = setBudget(c.req.param('agentId'), { daily: body.daily, perAction: body.perAction, monthly: body.monthly });
  if (!result) return c.json({ error: 'Agent not found' }, 404);
  return c.json(result);
});

app.post('/budgets/reset', async (c) => {
  resetBudgets();
  return c.json({ success: true });
});

app.get('/audit', async (c) => {
  const action = c.req.query('action') || undefined;
  const result = c.req.query('result') || undefined;
  const limit = parseInt(c.req.query('limit') || '200', 10);
  return c.json({ entries: getAuditLog(limit, action, result) });
});

app.delete('/audit', async (c) => {
  clearAuditLog();
  return c.json({ success: true });
});

app.post('/enforce', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Invalid JSON' }, 400);
  const { agentId, agentName, agentRole, action, resource, amount, requiredAuthority } = body;
  if (!agentId || !action || !resource) {
    return c.json({ error: 'agentId, action, and resource are required' }, 400);
  }
  const result = await enforce(
    agentId, agentName || 'Unknown', agentRole || 'worker',
    action, resource, amount, requiredAuthority
  );
  return c.json(result);
});

app.post('/complete', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !body.agentId) return c.json({ error: 'agentId required' }, 400);
  recordActionComplete(body.agentId, body.action, body.resource, body.amount, body.success);
  return c.json({ success: true });
});

app.get('/health', async (c) => {
  const budgets = getAllBudgets();
  const audits = getAuditLog(1);
  const recentBlocks = getAuditLog(10, undefined, 'blocked');
  return c.json({
    agentsWithBudget: Object.keys(budgets).length,
    totalAuditEntries: audits.length,
    recentBlocks: recentBlocks.length,
    roles: ROLES,
    actions: ACTION_TYPES,
  });
});

export default app;
