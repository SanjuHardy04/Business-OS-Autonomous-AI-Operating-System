import { Hono } from 'hono';
import { z } from 'zod';
import { createHandler, safeInt } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';
import { ClassificationRequestSchema, ApprovalDecisionSchema, DECISION_LEVELS } from '../approval/types';
import { processDecision, handleFounderDecision, handleUndo } from '../approval/engine';
import {
  getPendingApprovals, getRecentHistory, getApproval, getApprovalsByAgent,
  getApprovalsByStatus, getApprovalsByLevel, getStats, getTrainingExamples,
  getActivityFeed, cancelApproval, recordTraining,
} from '../approval/store';
import { addLog } from '../store';

const app = new Hono();

app.get('/queue', async (c) => {
  const pending = getPendingApprovals();
  const status = c.req.query('status');
  const level = c.req.query('level') as typeof DECISION_LEVELS[number] | undefined;
  const category = c.req.query('category');
  const risk = c.req.query('risk');

  let filtered = pending;
  if (status && status !== 'all') filtered = filtered.filter(a => a.status === status);
  if (level && DECISION_LEVELS.includes(level)) filtered = filtered.filter(a => a.level === level);
  if (category) filtered = filtered.filter(a => a.category === category);
  if (risk) filtered = filtered.filter(a => a.riskLevel === risk);

  return c.json({
    approvals: filtered,
    total: pending.length,
    filtered: filtered.length,
    urgentCount: pending.filter(a => a.riskLevel === 'critical' || a.riskScore >= 80).length,
  });
});

app.get('/history', async (c) => {
  const limit = safeInt(c.req.query('limit'), 50, 1, 200);
  return c.json({ history: getRecentHistory(limit) });
});

app.get('/activity', async (c) => {
  const limit = safeInt(c.req.query('limit'), 20, 1, 100);
  return c.json({ activity: getActivityFeed(limit) });
});

app.get('/stats', async (c) => {
  return c.json(getStats());
});

app.get('/training', async (c) => {
  const limit = safeInt(c.req.query('limit'), 100, 1, 500);
  return c.json({ examples: getTrainingExamples(limit) });
});

app.get('/:id', createHandler(async (c) => {
  const approval = getApproval(c.req.param('id')!);
  if (!approval) throw ApiError.notFound('Approval', c.req.param('id')!);
  return c.json(approval);
}));

app.post('/classify', createHandler(async (c) => {
  const body = await c.req.json();
  const parsed = ClassificationRequestSchema.safeParse(body);
  if (!parsed.success) throw ApiError.validationFailed(parsed.error);

  const result = await processDecision(parsed.data);

  if (result.requiresApproval && result.approval) {
    const timeNow = new Date().toTimeString().slice(0, 8);
    const levelLabel = result.classification.level;
    const riskLabel = result.classification.riskLevel.toUpperCase();
    await addLog({
      timestamp: timeNow,
      department: result.approval.department || 'System',
      message: `🟡 [${levelLabel}/${riskLabel}] Approval needed: "${result.approval.action.slice(0, 60)}" $${result.approval.estimatedCost}`,
      type: 'approval',
      color: result.classification.riskLevel === 'critical' ? 'rose' : result.classification.riskLevel === 'high' ? 'amber' : 'teal',
    });
  }

  return c.json(result);
}));

app.post('/:id/approve', createHandler(async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = ApprovalDecisionSchema.safeParse({
    approvalId: c.req.param('id')!,
    decision: 'approve',
    founderNote: body.founderNote || '',
    decisionTime: Date.now(),
  });
  if (!parsed.success) throw ApiError.badRequest('Invalid decision');

  const result = await handleFounderDecision(parsed.data.approvalId, 'approve', parsed.data.founderNote);

  if (result.success) {
    const appr = getApproval(parsed.data.approvalId);
    const timeNow = new Date().toTimeString().slice(0, 8);
    await addLog({
      timestamp: timeNow,
      department: appr?.department || 'System',
      message: `✅ Approved: "${appr?.action.slice(0, 60)}"`,
      type: 'approval',
      color: 'teal',
    });

    await recordTraining({
      action: appr?.action || '',
      category: appr?.category || 'other',
      amount: appr?.amount || 0,
      founderDecision: 'approved',
      timestamp: new Date().toISOString(),
    });
  }

  return c.json(result);
}));

app.post('/:id/reject', createHandler(async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = ApprovalDecisionSchema.safeParse({
    approvalId: c.req.param('id')!,
    decision: 'reject',
    founderNote: body.founderNote || '',
    decisionTime: Date.now(),
  });
  if (!parsed.success) throw ApiError.badRequest('Invalid decision');

  const result = await handleFounderDecision(parsed.data.approvalId, 'reject', parsed.data.founderNote);

  if (result.success) {
    const appr = getApproval(parsed.data.approvalId);
    const timeNow = new Date().toTimeString().slice(0, 8);
    await addLog({
      timestamp: timeNow,
      department: appr?.department || 'System',
      message: `❌ Rejected: "${appr?.action.slice(0, 60)}"`,
      type: 'approval',
      color: 'rose',
    });

    await recordTraining({
      action: appr?.action || '',
      category: appr?.category || 'other',
      amount: appr?.amount || 0,
      founderDecision: 'rejected',
      timestamp: new Date().toISOString(),
    });
  }

  return c.json(result);
}));

app.post('/:id/undo', async (c) => {
  const result = await handleUndo(c.req.param('id')!);
  if (result.success) {
    const timeNow = new Date().toTimeString().slice(0, 8);
    await addLog({
      timestamp: timeNow,
      department: 'System',
      message: `↩️ Undone approval: ${c.req.param('id')!}`,
      type: 'approval',
      color: 'amber',
    });
  }
  return c.json(result);
});

app.delete('/:id', createHandler(async (c) => {
  const ok = await cancelApproval(c.req.param('id')!, 'Cancelled by founder');
  if (!ok) throw ApiError.notFound('Approval');
  return c.json({ success: true });
}));

export default app;
