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

const app = new Hono();

app.get('/health', (c) => {
  try {
    const h = health();
    return c.json({ ...h, status: 'healthy' });
  } catch (err) {
    return c.json({ error: 'Hallucination system health check failed', status: 'unhealthy' }, 503);
  }
});

app.get('/', (c) => {
  try {
    const limit = Math.min(parseInt(c.req.query('limit') || '50', 10), 500);
    const offset = parseInt(c.req.query('offset') || '0', 10);
    const data = getResults(limit, offset);
    return c.json(data);
  } catch (err) {
    return c.json({ error: `Failed to list results: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.get('/summary', (c) => {
  try {
    return c.json(getFleetSummary());
  } catch (err) {
    return c.json({ error: 'Failed to get summary' }, 500);
  }
});

app.get('/stats', (c) => {
  try {
    return c.json(computeStats());
  } catch (err) {
    return c.json({ error: 'Failed to get stats' }, 500);
  }
});

app.get('/config', (c) => {
  try {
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
  } catch (err) {
    return c.json({ error: 'Failed to get config' }, 500);
  }
});

app.put('/config', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const updated = await updateConfig(body);
    return c.json(updated);
  } catch (err) {
    return c.json({ error: `Failed to update config: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.get('/agents', (c) => {
  try {
    const stats = computeStats();
    const agents = Object.entries(stats.byAgent).map(([agentId, data]) => ({
      agentId,
      checks: data.checks,
      blocked: data.blocked,
      avgConfidence: data.avgConfidence,
      summary: getAgentSummary(agentId),
    }));
    return c.json({ agents, total: agents.length });
  } catch (err) {
    return c.json({ error: 'Failed to list agents' }, 500);
  }
});

app.get('/agents/:agentId', (c) => {
  try {
    const summary = getAgentSummary(c.req.param('agentId'));
    if (!summary) return c.json({ error: 'No data for this agent' }, 404);
    return c.json(summary);
  } catch (err) {
    return c.json({ error: 'Failed to get agent summary' }, 500);
  }
});

app.get('/agents/:agentId/results', (c) => {
  try {
    const limit = Math.min(parseInt(c.req.query('limit') || '50', 10), 200);
    const results = getResultsByAgent(c.req.param('agentId'), limit);
    return c.json({ agentId: c.req.param('agentId'), results, total: results.length });
  } catch (err) {
    return c.json({ error: 'Failed to get agent results' }, 500);
  }
});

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

app.post('/check', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const parsed = CheckOutputSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: `Validation error: ${parsed.error.message}` }, 400);
    const result = runPipeline(parsed.data);
    return c.json(result);
  } catch (err) {
    return c.json({ error: `Check failed: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

const FeedbackSchema = z.object({
  resultId: z.string().min(1),
  systemAction: z.enum(['pass', 'pass_with_warning', 'flag', 'block']),
  founderAction: z.enum(['approve_blocked', 'reject_passed', 'override_threshold']),
  founderNote: z.string().default(''),
});

app.post('/feedback', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const parsed = FeedbackSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: `Validation error: ${parsed.error.message}` }, 400);
    const entry = addFeedback({ ...parsed.data, applied: false, timestamp: new Date().toISOString() });
    return c.json(entry);
  } catch (err) {
    return c.json({ error: `Failed to record feedback: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.get('/feedback', (c) => {
  try {
    const windowDays = parseInt(c.req.query('window') || '0', 10) || undefined;
    const feedback = getFeedback(windowDays);
    return c.json({ feedback, total: feedback.length });
  } catch (err) {
    return c.json({ error: 'Failed to get feedback' }, 500);
  }
});

app.post('/auto-tune', async (c) => {
  try {
    const results = applyFeedbackAutoTune();
    return c.json({ applied: results.length > 0, adjustments: results });
  } catch (err) {
    return c.json({ error: `Auto-tune failed: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/reset', async (c) => {
  try {
    await resetData();
    return c.json({ success: true, message: 'All hallucination data reset' });
  } catch (err) {
    return c.json({ error: 'Failed to reset data' }, 500);
  }
});

app.get('/labels', (c) => {
  return c.json({
    intents: INTENT_LABELS,
    riskLevels: { low: 'Low', medium: 'Medium', high: 'High', critical: 'Critical' },
    actions: { pass: 'Pass', pass_with_warning: 'Pass with Warning', flag: 'Flagged for Review', block: 'Blocked' },
  });
});

export default app;
