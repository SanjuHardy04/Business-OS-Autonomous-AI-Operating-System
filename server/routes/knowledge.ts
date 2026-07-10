import { Hono } from 'hono';
import { z } from 'zod';
import {
  getAllEntries, getConfig, updateConfig,
  getEntry, health,
} from '../knowledge/store';
import { getStats } from '../knowledge/store';
import { queryKnowledge } from '../knowledge/retrieval';
import { syncKnowledge, recordKnowledgeGap, decayConfidence } from '../knowledge/sync';
import { seedKnowledgeBase } from '../knowledge/seeds';
import { getStateRaw } from '../knowledge/store';
import {
  KnowledgeQuerySchema, KnowledgeCategoryEnum, CATEGORY_LABELS,
} from '../knowledge/types';
import { createHandler, parseBody, validateBody } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';

const app = new Hono();

app.get('/health', createHandler((c) => {
  const h = health();
  return c.json(h);
}));

app.get('/', createHandler((c) => {
  const entries = getAllEntries();
  return c.json({ entries, total: entries.length });
}));

app.get('/stats', createHandler((c) => {
  return c.json(getStats());
}));

app.get('/config', createHandler((c) => {
  return c.json(getConfig());
}));

app.put('/config', createHandler(async (c) => {
  const body = await parseBody(c);
  if (!body) throw ApiError.badRequest('Invalid JSON body');
  const updated = await updateConfig(body);
  return c.json(updated);
}));

app.get('/categories', createHandler((c) => {
  const entries = getAllEntries();
  const counts: Record<string, number> = {};
  for (const e of entries) {
    if (!e.archived) counts[e.category] = (counts[e.category] || 0) + 1;
  }
  return c.json({ categories: counts, labels: CATEGORY_LABELS });
}));

app.get('/:id', createHandler((c) => {
  const entry = getEntry(c.req.param('id')!);
  if (!entry) throw ApiError.notFound('Knowledge entry', c.req.param('id')!);
  return c.json(entry);
}));

const WriteEntrySchema = z.object({
  content: z.string().min(1).max(100000),
  category: KnowledgeCategoryEnum,
  title: z.string().min(1).max(500),
  sourceAgent: z.string().min(1),
  sourceAgentTrustLevel: z.number().min(1).max(5).default(3),
  sourceAgentScore: z.number().min(0).max(10).default(6),
  tags: z.array(z.string()).default([]),
  accessLevel: z.enum(['public', 'l3', 'l4', 'l5', 'founder']).default('public'),
});

const SearchSchema = z.object({
  query: z.string().min(1).max(2000),
  category: KnowledgeCategoryEnum.optional(),
  tags: z.array(z.string()).optional(),
  minConfidence: z.number().min(0).max(1).optional(),
  maxResults: z.number().min(1).max(50).default(10),
  agentTrustLevel: z.number().min(1).max(5).default(3),
  agentDepartment: z.string().optional(),
});

app.post('/search', createHandler(async (c) => {
  const data = await validateBody(c, SearchSchema);
  const query = await queryKnowledge(data);
  return c.json(query);
}));

app.post('/write', createHandler(async (c) => {
  const data = await validateBody(c, WriteEntrySchema);
  const result = await syncKnowledge(
    data.content,
    data.category,
    data.title,
    data.sourceAgent,
    data.sourceAgentTrustLevel,
    data.sourceAgentScore,
    data.tags,
    data.accessLevel,
  );
  if (!result.accepted) {
    return c.json({ accepted: false, reason: result.reason }, 422);
  }
  return c.json({ accepted: true, entry: result.entry });
}));

app.post('/record-gap', createHandler(async (c) => {
  const body = await parseBody(c);
  if (!body || !body.topic) throw ApiError.badRequest('Missing topic field');
  await recordKnowledgeGap(body.topic as string, (body.agentId as string) || 'unknown');
  return c.json({ success: true });
}));

app.post('/seed', createHandler(async (c) => {
  const count = await seedKnowledgeBase();
  return c.json({ seeded: count, message: count > 0 ? `Seeded ${count} knowledge entries` : 'Nothing seeded' });
}));

app.post('/decay', createHandler(async (c) => {
  const count = await decayConfidence();
  return c.json({ decayed: count, message: `Decayed ${count} stale entries` });
}));

export default app;
