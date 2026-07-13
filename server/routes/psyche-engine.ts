import { Hono } from 'hono';
import {
  getInteractions, getInteractionCount, getSegments, getSegment,
  getInsights, getHealth, seedInteractions, seedSegments,
  resetPsycheEngineData, setTrustHealthy, updateState,
} from '../psyche-engine/store';
import { logInteraction, logInteractionBatch } from '../psyche-engine/interaction-logger';
import { runBatchAnalysis, predictChurn } from '../psyche-engine/pattern-engine';
import { getConfig, updateConfig, resetConfig, PsycheEngineConfigSchema } from '../psyche-engine/config';
import { seedInteractions as seedData, seedSegments as seedSegData } from '../psyche-engine/seeds';
import { InteractionSchema } from '../psyche-engine/types';
import { createHandler, validateBody } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';
import { z } from 'zod';

const app = new Hono();

const LogInteractionInputSchema = z.object({
  customerId: z.string().min(1),
  agentId: z.string().min(1),
  channel: z.enum([
    'support_ticket', 'chat', 'email', 'pricing_page', 'onboarding_flow',
    'feature_usage', 'cancellation_form', 'referral_click', 'email_open',
    'ad_view', 'sales_call', 'proposal_view', 'trial_signup', 'upgrade',
    'downgrade', 'review', 'social_media', 'in_app_message',
  ]),
  context: z.string().optional(),
  outcome: z.enum(['positive', 'negative', 'neutral', 'conversion', 'churn', 'referral']).optional(),
  sentiment: z.number().min(-1).max(1).optional(),
  duration: z.number().min(0).optional(),
  text: z.string().optional(),
  sourceReliability: z.number().min(0).max(1).optional(),
  language: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const BatchLogInputSchema = z.object({
  inputs: z.array(LogInteractionInputSchema).min(1).max(100),
});

const InteractionQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(1000).default(100),
  offset: z.coerce.number().int().min(0).default(0),
  agentId: z.string().optional(),
});

app.get('/health', createHandler((c) => {
  const h = getHealth();
  return c.json(h);
}));

app.get('/', createHandler((c) => {
  const segments = getSegments();
  const interactionCount = getInteractionCount();
  const insights = getInsights(10);
  return c.json({
    segments: segments.length,
    interactions: interactionCount,
    recentInsights: insights.length,
  });
}));

app.get('/config', createHandler((c) => {
  return c.json(getConfig());
}));

app.put('/config', createHandler(async (c) => {
  const body = await validateBody(c, PsycheEngineConfigSchema.partial());
  const updated = updateConfig(body);
  return c.json(updated);
}));

app.post('/config/reset', createHandler(async (c) => {
  resetConfig();
  return c.json({ success: true });
}));

app.get('/interactions', createHandler((c) => {
  const query = InteractionQuerySchema.parse(c.req.query());
  const interactions = getInteractions(query.limit, query.offset, query.agentId);
  const total = getInteractionCount();
  return c.json({ interactions, total, limit: query.limit, offset: query.offset });
}));

app.post('/interactions', createHandler(async (c) => {
  const data = await validateBody(c, LogInteractionInputSchema);
  const result = logInteraction(data);
  if (!result) throw ApiError.internal('Failed to log interaction');
  return c.json(result, 201);
}));

app.post('/interactions/batch', createHandler(async (c) => {
  const data = await validateBody(c, BatchLogInputSchema);
  const results = logInteractionBatch(data.inputs);
  return c.json({ results, total: results.length });
}));

app.get('/segments', createHandler((c) => {
  const segments = getSegments();
  return c.json({ segments, total: segments.length });
}));

app.get('/segments/:id', createHandler((c) => {
  const segment = getSegment(c.req.param('id'));
  if (!segment) throw ApiError.notFound('Segment', c.req.param('id'));
  return c.json(segment);
}));

app.get('/insights', createHandler((c) => {
  const severity = c.req.query('severity');
  const insights = getInsights(100, severity);
  return c.json({ insights, total: insights.length });
}));

app.post('/analyze', createHandler(async (c) => {
  const result = runBatchAnalysis();
  return c.json(result, 201);
}));

app.post('/churn-predictions', createHandler(async (c) => {
  const segments = getSegments();
  const interactions = getInteractions(10000, 0);
  const predictions = predictChurn(segments, interactions);
  return c.json({ predictions, total: predictions.length });
}));

app.post('/seed', createHandler(async (c) => {
  const interactionCount = await seedInteractions(seedData);
  const segmentCount = await seedSegments(seedSegData);
  return c.json({
    seeded: interactionCount + segmentCount,
    interactions: interactionCount,
    segments: segmentCount,
    message: interactionCount > 0 || segmentCount > 0
      ? `Seeded ${Math.max(interactionCount, 0)} interactions and ${Math.max(segmentCount, 0)} segments`
      : 'Data already seeded',
  });
}));

app.post('/reset', createHandler(async (c) => {
  await resetPsycheEngineData();
  return c.json({ success: true, message: 'Psychology Engine reset. Run /seed to reinitialize.' });
}));

export default app;
