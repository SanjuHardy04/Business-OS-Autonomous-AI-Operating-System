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

const app = new Hono();

app.get('/health', (c) => {
  try {
    const h = health();
    return c.json(h);
  } catch (err) {
    return c.json({ error: 'Knowledge system health check failed', status: 'unhealthy' }, 503);
  }
});

app.get('/', (c) => {
  try {
    const entries = getAllEntries();
    return c.json({ entries, total: entries.length });
  } catch (err) {
    return c.json({ error: `Failed to list knowledge: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.get('/stats', (c) => {
  try {
    return c.json(getStats());
  } catch (err) {
    return c.json({ error: 'Failed to get stats' }, 500);
  }
});

app.get('/config', (c) => {
  try {
    return c.json(getConfig());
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

app.get('/categories', (c) => {
  try {
    const entries = getAllEntries();
    const counts: Record<string, number> = {};
    for (const e of entries) {
      if (!e.archived) counts[e.category] = (counts[e.category] || 0) + 1;
    }
    return c.json({ categories: counts, labels: CATEGORY_LABELS });
  } catch (err) {
    return c.json({ error: 'Failed to get categories' }, 500);
  }
});

app.get('/:id', (c) => {
  try {
    const entry = getEntry(c.req.param('id'));
    if (!entry) return c.json({ error: 'Knowledge entry not found' }, 404);
    return c.json(entry);
  } catch (err) {
    return c.json({ error: 'Failed to get entry' }, 500);
  }
});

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

app.post('/search', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const parsed = SearchSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
    const query = await queryKnowledge(parsed.data);
    return c.json(query);
  } catch (err) {
    return c.json({ error: `Search failed: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/write', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const parsed = WriteEntrySchema.safeParse(body);
    if (!parsed.success) return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
    const result = await syncKnowledge(
      parsed.data.content,
      parsed.data.category,
      parsed.data.title,
      parsed.data.sourceAgent,
      parsed.data.sourceAgentTrustLevel,
      parsed.data.sourceAgentScore,
      parsed.data.tags,
      parsed.data.accessLevel,
    );
    if (!result.accepted) {
      return c.json({ accepted: false, reason: result.reason }, 422);
    }
    return c.json({ accepted: true, entry: result.entry });
  } catch (err) {
    return c.json({ error: `Write failed: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/record-gap', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body || !body.topic) return c.json({ error: 'Missing topic field' }, 400);
    await recordKnowledgeGap(body.topic, body.agentId || 'unknown');
    return c.json({ success: true });
  } catch (err) {
    return c.json({ error: `Failed to record gap: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/seed', async (c) => {
  try {
    const count = await seedKnowledgeBase();
    return c.json({ seeded: count, message: count > 0 ? `Seeded ${count} knowledge entries` : 'Nothing seeded' });
  } catch (err) {
    return c.json({ error: `Seed failed: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

app.post('/decay', async (c) => {
  try {
    const count = await decayConfidence();
    return c.json({ decayed: count, message: `Decayed ${count} stale entries` });
  } catch (err) {
    return c.json({ error: `Decay failed: ${err instanceof Error ? err.message : 'Unknown'}` }, 500);
  }
});

export default app;
