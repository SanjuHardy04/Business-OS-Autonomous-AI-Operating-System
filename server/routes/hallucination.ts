import { Hono } from 'hono';
import { z } from 'zod';
import {
  getConfig, updateConfig, addResult, getResults, getResultsByAgent,
  addFeedback, getFeedback, computeStats, resetData, health,
} from '../hallucination/store';
import {
  runPipeline, getAgentSummary, getFleetSummary, applyFeedbackAutoTune,
} from '../hallucination/engine';
import {
  HallucinationResultSchema, FeedbackEntrySchema, INTENT_LABELS, RISK_LABELS,
  RISK_COLORS, ACTION_COLORS,
} from '../hallucination/types';
import { createHandler, parseBody, validateBody, safeInt } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';

const app = new Hono();

app.get('/health', createHandler((c) => {
  const h = health();
  return c.json({ ...h, status: 'healthy' });
}));

app.get('/', createHandler((c) => {
  const limit = safeInt(c.req.query('limit'), 50, 1, 500);
  const offset = safeInt(c.req.query('offset'), 0, 0);
  const data = getResults(limit, offset);
  return c.json(data);
}));

app.get('/summary', createHandler((c) => {
  return c.json(getFleetSummary());
}));

app.get('/stats', createHandler((c) => {
  return c.json(computeStats());
}));

app.get('/config', createHandler((c) => {
  const config = getConfig();
  const { weights, confidenceThreshold, riskThresholds, perAgentOverrides, ...rest } = config;
  return c.json({
    ...rest,
    weights,
    weightsSum: Object.values(weights).reduce((a, b) => a + b, 0),
    thresholds: confidenceThreshold,
    riskThresholds,
    perAgentOverrides,
  });
}));

app.put('/config', createHandler(async (c) => {
  const body = await parseBody(c);
  if (!body) throw ApiError.badRequest('Invalid JSON body');
  const updated = await updateConfig(body);
  return c.json(updated);
}));

app.get('/agents', createHandler((c) => {
  const stats = computeStats();
  const agents = Object.entries(stats.byAgent).map(([agentId, data]) => ({
    agentId,
    checks: data.checks,
    blocked: data.blocked,
    avgConfidence: data.avgConfidence,
    summary: getAgentSummary(agentId),
  }));
  return c.json({ agents, total: agents.length });
}));

app.get('/agents/:agentId', createHandler((c) => {
  const summary = getAgentSummary(c.req.param('agentId')!);
  if (!summary) throw ApiError.notFound('Agent data', c.req.param('agentId')!);
  return c.json(summary);
}));

app.get('/agents/:agentId/results', createHandler((c) => {
  const limit = safeInt(c.req.query('limit'), 50, 1, 200);
  const results = getResultsByAgent(c.req.param('agentId')!, limit);
  return c.json({ agentId: c.req.param('agentId')!, results, total: results.length });
}));

const CheckOutputSchema = z.object({
  agentId: z.string().min(1),
  prompt: z.string().min(1),
  output: z.string().min(1),
  system: z.string().optional(),
  policyCompliance: z.number().min(0).max(1).optional(),
  knowledgeResults: z.array(z.object({
    sourceId: z.string(),
    excerpt: z.string(),
    similarity: z.number().min(0).max(1),
  })).optional(),
  verifierResults: z.array(z.object({
    verifierModel: z.string(),
    supported: z.boolean(),
    score: z.number().min(0).max(10),
    issues: z.array(z.string()).default([]),
  })).optional(),
});

app.post('/check', createHandler(async (c) => {
  const data = await validateBody(c, CheckOutputSchema);
  const result = runPipeline(data);
  return c.json(result);
}));

const FeedbackSchema = z.object({
  resultId: z.string().min(1),
  systemAction: z.enum(['pass', 'pass_with_warning', 'flag', 'block']),
  founderAction: z.enum(['approve_blocked', 'reject_passed', 'override_threshold']),
  founderNote: z.string().default(''),
});

app.post('/feedback', createHandler(async (c) => {
  const data = await validateBody(c, FeedbackSchema);
  const entry = addFeedback({ ...data, applied: false, timestamp: new Date().toISOString() });
  return c.json(entry);
}));

app.get('/feedback', createHandler((c) => {
  const windowDays = parseInt(c.req.query('window') || '0', 10) || undefined;
  const feedback = getFeedback(windowDays);
  return c.json({ feedback, total: feedback.length });
}));

app.post('/auto-tune', createHandler(async (c) => {
  const results = applyFeedbackAutoTune();
  return c.json({ applied: results.length > 0, adjustments: results });
}));

app.post('/reset', createHandler(async (c) => {
  await resetData();
  return c.json({ success: true, message: 'All hallucination data reset' });
}));

app.get('/labels', (c) => {
  return c.json({
    intents: INTENT_LABELS,
    riskLevels: { low: 'Low', medium: 'Medium', high: 'High', critical: 'Critical' },
    actions: { pass: 'Pass', pass_with_warning: 'Pass with Warning', flag: 'Flagged for Review', block: 'Blocked' },
  });
});

export default app;
