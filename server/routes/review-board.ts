import { Hono } from 'hono';
import { z } from 'zod';
import { kanbanEngine, KANBAN_LANES } from '../agents/review/kanban';
import type { KanbanCard, KanbanStats } from '../agents/review/kanban';

const router = new Hono();

const CreateCardBodySchema = z.object({
  agentId: z.string().min(1),
  agentName: z.string().optional(),
  title: z.string().min(1, 'Title is required'),
  description: z.string().optional(),
  diffText: z.string().optional(),
});

const MoveCardBodySchema = z.object({
  lane: z.enum(KANBAN_LANES),
  reviewedBy: z.string().optional(),
  note: z.string().optional(),
});

const ListQuerySchema = z.object({
  lane: z.enum(KANBAN_LANES).optional(),
});

const AddCommentBodySchema = z.object({
  author: z.string().min(1, 'Author is required'),
  text: z.string().min(1, 'Comment text is required'),
});

router.get('/', (c) => {
  return c.json({ service: 'review-board', status: 'ok' });
});

router.get('/cards', (c) => {
  const query = ListQuerySchema.safeParse(c.req.query());
  const lane = query.success ? query.data.lane : undefined;
  const cards = kanbanEngine.listCards(lane);
  return c.json({ cards, total: cards.length });
});

router.post('/cards', async (c) => {
  const body: unknown = await c.req.json();
  const parsed = CreateCardBodySchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Validation failed', details: parsed.error.issues }, 400);
  }
  const card = kanbanEngine.createCard(parsed.data);
  return c.json({ card }, 201);
});

router.get('/cards/:id', (c) => {
  const id = c.req.param('id');
  const card = kanbanEngine.getCard(id);
  if (!card) {
    return c.json({ error: 'Card not found' }, 404);
  }
  const comments = kanbanEngine.getComments(id);
  return c.json({ card, comments });
});

router.patch('/cards/:id/move', async (c) => {
  const id = c.req.param('id');
  const body: unknown = await c.req.json();
  const parsed = MoveCardBodySchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Validation failed', details: parsed.error.issues }, 400);
  }
  const card = kanbanEngine.moveCard(id, parsed.data);
  if (!card) {
    return c.json({ error: 'Card not found' }, 404);
  }
  return c.json({ card });
});

router.delete('/cards/:id', (c) => {
  const id = c.req.param('id');
  const deleted = kanbanEngine.deleteCard(id);
  if (!deleted) {
    return c.json({ error: 'Card not found' }, 404);
  }
  return c.json({ success: true });
});

router.post('/cards/:id/comments', async (c) => {
  const id = c.req.param('id');
  const body: unknown = await c.req.json();
  const parsed = AddCommentBodySchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Validation failed', details: parsed.error.issues }, 400);
  }
  const comment = kanbanEngine.addComment(id, parsed.data);
  if (!comment) {
    return c.json({ error: 'Card not found' }, 404);
  }
  return c.json({ comment }, 201);
});

router.get('/cards/:id/comments', (c) => {
  const id = c.req.param('id');
  const comments = kanbanEngine.getComments(id);
  return c.json({ comments, total: comments.length });
});

router.get('/stats', (c) => {
  const stats = kanbanEngine.getStats();
  return c.json(stats);
});

export { router as reviewBoardRoutes };
