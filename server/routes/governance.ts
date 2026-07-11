import { Hono } from 'hono';
import { z } from 'zod';
import { createHandler, safeInt } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';
import { getMatrix, setPermission, resetMatrix, DEFAULT_MATRIX } from '../governance/matrix';
import { getAllBudgets, getBudget, setBudget, resetBudgets } from '../governance/budget';
import { getAuditLog, clearAuditLog } from '../governance/audit';
import { enforce, recordActionComplete } from '../governance/enforcer';
import { ROLES, ACTION_TYPES, AUTHORITY_LEVELS } from '../governance/types';

const EnforceRequestSchema = z.object({
  agentId: z.string().min(1),
  agentName: z.string().optional(),
  agentRole: z.string().optional(),
  action: z.string().min(1),
  resource: z.string().min(1),
  amount: z.number().optional(),
  requiredAuthority: z.enum(AUTHORITY_LEVELS).optional(),
});

const app = new Hono();

app.get('/matrix', async (c) => {
  return c.json({ matrix: getMatrix(), defaults: DEFAULT_MATRIX, roles: ROLES, actions: ACTION_TYPES });
});

app.put('/matrix/:role/:action', createHandler(async (c) => {
  const role = c.req.param('role')! as any;
  const action = c.req.param('action')! as any;
  const body = await c.req.json().catch(() => null);

  if (!ROLES.includes(role)) throw ApiError.badRequest(`Invalid role. Valid: ${ROLES.join(', ')}`);
  if (!ACTION_TYPES.includes(action)) throw ApiError.badRequest(`Invalid action. Valid: ${ACTION_TYPES.join(', ')}`);

  const level = body?.level || null;
  if (level && !AUTHORITY_LEVELS.includes(level)) {
    throw ApiError.badRequest(`Invalid authority level. Valid: ${AUTHORITY_LEVELS.join(', ')}`);
  }

  setPermission(role, action, level);
  return c.json({ success: true, matrix: getMatrix() });
}));

app.post('/matrix/reset', async (c) => {
  resetMatrix();
  return c.json({ success: true });
});

app.get('/budgets', async (c) => {
  return c.json({ budgets: getAllBudgets() });
});

app.get('/budgets/:agentId', createHandler(async (c) => {
  const budget = getBudget(c.req.param('agentId')!);
  if (!budget) throw ApiError.notFound('Agent', c.req.param('agentId')!);
  return c.json(budget);
}));

app.put('/budgets/:agentId', createHandler(async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) throw ApiError.badRequest('Invalid JSON');
  const result = setBudget(c.req.param('agentId')!, { daily: body.daily, perAction: body.perAction, monthly: body.monthly });
  if (!result) throw ApiError.notFound('Agent', c.req.param('agentId')!);
  return c.json(result);
}));

app.post('/budgets/reset', async (c) => {
  resetBudgets();
  return c.json({ success: true });
});

app.get('/audit', async (c) => {
  const action = c.req.query('action') || undefined;
  const result = c.req.query('result') || undefined;
  const limit = safeInt(c.req.query('limit'), 200, 1, 500);
  return c.json({ entries: getAuditLog(limit, action, result) });
});

app.delete('/audit', async (c) => {
  clearAuditLog();
  return c.json({ success: true });
});

app.post('/enforce', createHandler(async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) throw ApiError.badRequest('Invalid JSON');
  const { agentId, agentName, agentRole, action, resource, amount, requiredAuthority } = EnforceRequestSchema.parse(body);
  if (!agentId || !action || !resource) {
    throw ApiError.badRequest('agentId, action, and resource are required');
  }
  const result = await enforce(
    agentId, agentName || 'Unknown', agentRole || 'worker',
    action, resource, amount, requiredAuthority
  );
  return c.json(result);
}));

app.post('/complete', createHandler(async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !body.agentId) throw ApiError.badRequest('agentId required');
  recordActionComplete(body.agentId, body.action, body.resource, body.amount, body.success);
  return c.json({ success: true });
}));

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
