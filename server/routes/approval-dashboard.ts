import { Hono } from 'hono';
import { z } from 'zod';
import { approvalDashboardService } from '../agents/advanced/approval-dashboard';
import type {
  DashboardConfig, UnifiedApprovalItem, LlmResponseReview,
  DashboardStats, DashboardHealth,
} from '../agents/advanced/approval-dashboard';

const router = new Hono();

const CreateReviewSchema = z.object({
  agentId: z.string().min(1),
  agentName: z.string().optional(),
  prompt: z.string().min(1),
  response: z.string().min(1),
  toolCalls: z.array(z.object({
    toolName: z.string(),
    args: z.record(z.string(), z.unknown()),
  })).optional().default([]),
});

const ReviewActionSchema = z.object({
  approved: z.boolean(),
  decidedBy: z.string().optional(),
  note: z.string().optional(),
});

const ConfigUpdateSchema = z.object({
  maxFeedItems: z.number().int().positive().optional(),
  autoRefreshMs: z.number().int().nonnegative().optional(),
  enabled: z.boolean().optional(),
  logRetention: z.number().int().positive().optional(),
});

const FeedQuerySchema = z.object({
  status: z.string().optional(),
  source: z.enum(['tool-guard', 'business']).optional(),
  riskLevel: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  limit: z.coerce.number().int().positive().optional(),
});

const ExportImportSchema = z.object({
  config: ConfigUpdateSchema.optional(),
  llmReviews: z.array(z.any()).optional(),
});

router.get('/', (c) => {
  return c.json({ service: 'approval-dashboard', status: 'ok' });
});

router.get('/config', (c) => {
  return c.json(approvalDashboardService.getConfig());
});

router.patch('/config', async (c) => {
  const body: unknown = await c.req.json();
  const parsed = ConfigUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Validation failed', details: parsed.error.issues }, 400);
  }
  return c.json(approvalDashboardService.updateConfig(parsed.data));
});

router.get('/guards', (c) => {
  return c.json(approvalDashboardService.getAllToolGuards());
});

router.get('/feed', (c) => {
  const query = FeedQuerySchema.safeParse(c.req.query());
  const feed = approvalDashboardService.getUnifiedFeed(query.success ? query.data : undefined);
  return c.json({ items: feed, total: feed.length });
});

router.post('/approve', async (c) => {
  const body: unknown = await c.req.json();
  if (!body || typeof body !== 'object' || !('itemId' in (body as any))) {
    return c.json({ error: 'itemId is required' }, 400);
  }
  const { itemId, source, decidedBy } = body as { itemId: string; source?: string; decidedBy?: string };
  const src = source === 'business' ? 'business' : 'tool-guard';
  const result = approvalDashboardService.approve(itemId, src, decidedBy);
  return result ? c.json({ success: true }) : c.json({ error: 'Item not found' }, 404);
});

router.post('/reject', async (c) => {
  const body: unknown = await c.req.json();
  if (!body || typeof body !== 'object' || !('itemId' in (body as any))) {
    return c.json({ error: 'itemId is required' }, 400);
  }
  const { itemId, source, decidedBy } = body as { itemId: string; source?: string; decidedBy?: string };
  const src = source === 'business' ? 'business' : 'tool-guard';
  const result = approvalDashboardService.reject(itemId, src, decidedBy);
  return result ? c.json({ success: true }) : c.json({ error: 'Item not found' }, 404);
});

router.get('/llm-reviews', (c) => {
  const reviewed = c.req.query('reviewed');
  const filter = reviewed !== undefined ? { reviewed: reviewed === 'true' } : undefined;
  return c.json(approvalDashboardService.getAllLlmReviews(filter));
});

router.post('/llm-reviews', async (c) => {
  const body: unknown = await c.req.json();
  const parsed = CreateReviewSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Validation failed', details: parsed.error.issues }, 400);
  }
  const review = approvalDashboardService.createLlmReview({
    ...parsed.data,
    agentName: parsed.data.agentName ?? parsed.data.agentId,
  });
  return c.json(review, 201);
});

router.get('/llm-reviews/pending', (c) => {
  return c.json(approvalDashboardService.getPendingLlmReviews());
});

router.get('/llm-reviews/:id', (c) => {
  const review = approvalDashboardService.getLlmReview(c.req.param('id'));
  if (!review) return c.json({ error: 'Review not found' }, 404);
  return c.json(review);
});

router.post('/llm-reviews/:id/review', async (c) => {
  const body: unknown = await c.req.json();
  const parsed = ReviewActionSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Validation failed', details: parsed.error.issues }, 400);
  }
  const result = approvalDashboardService.reviewLlmResponse(
    c.req.param('id'), parsed.data.approved, parsed.data.decidedBy, parsed.data.note,
  );
  if (!result) return c.json({ error: 'Review not found' }, 404);
  return c.json(result);
});

router.get('/stats', (c) => {
  return c.json(approvalDashboardService.getStats());
});

router.get('/health', (c) => {
  return c.json(approvalDashboardService.getHealth());
});

router.get('/export', (c) => {
  return c.json(approvalDashboardService.exportData());
});

router.post('/import', async (c) => {
  const body: unknown = await c.req.json();
  const parsed = ExportImportSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Validation failed', details: parsed.error.issues }, 400);
  }
  return c.json(approvalDashboardService.importData(parsed.data as any));
});

export { router as approvalDashboardRoutes };
