import { Hono } from 'hono';
import { z } from 'zod';
import { agentConfigStore } from '../agents/agent-config-store';
import { AgentConfigSchema, buildAgent } from '../agents/agent-config-types';

const router = new Hono();

router.get('/health', (c) => {
  return c.json({ ok: true, count: agentConfigStore.size });
});

router.get('/', (c) => {
  const configs = agentConfigStore.getAll();
  return c.json({ configs, count: configs.length });
});

router.get('/:id', (c) => {
  const config = agentConfigStore.get(c.req.param('id'));
  if (!config) return c.json({ error: 'Agent config not found' }, 404);
  return c.json({ config });
});

router.post('/', async (c) => {
  const body: unknown = await c.req.json();
  const parsed = AgentConfigSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Validation failed', details: parsed.error.issues }, 400);
  }
  if (agentConfigStore.has(parsed.data.id)) {
    return c.json({ error: `Agent config "${parsed.data.id}" already exists` }, 409);
  }
  const saved = agentConfigStore.save(parsed.data);
  return c.json({ config: saved }, 201);
});

router.put('/:id', async (c) => {
  const existing = agentConfigStore.get(c.req.param('id'));
  if (!existing) return c.json({ error: 'Agent config not found' }, 404);
  const body: unknown = await c.req.json();
  const parsed = AgentConfigSchema.safeParse({ ...existing, ...body as Record<string, unknown>, id: c.req.param('id') });
  if (!parsed.success) {
    return c.json({ error: 'Validation failed', details: parsed.error.issues }, 400);
  }
  const saved = agentConfigStore.save(parsed.data);
  return c.json({ config: saved });
});

router.delete('/:id', (c) => {
  const id = c.req.param('id');
  if (!agentConfigStore.has(id)) return c.json({ error: 'Agent config not found' }, 404);
  agentConfigStore.delete(id);
  return c.json({ deleted: true, id });
});

router.post('/build-agent', async (c) => {
  const body: unknown = await c.req.json();
  const parsed = AgentConfigSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Validation failed', details: parsed.error.issues }, 400);
  }
  const agent = buildAgent({ config: parsed.data });
  return c.json({ agent });
});

const BulkImportSchema = z.object({
  configs: z.array(AgentConfigSchema).min(1).max(100),
});

router.post('/bulk-import', async (c) => {
  const body: unknown = await c.req.json();
  const parsed = BulkImportSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Validation failed', details: parsed.error.issues }, 400);
  }
  const results: { id: string; status: 'created' | 'skipped' }[] = [];
  for (const config of parsed.data.configs) {
    const exists = agentConfigStore.has(config.id);
    if (!exists) {
      agentConfigStore.save(config);
    }
    results.push({ id: config.id, status: exists ? 'skipped' : 'created' });
  }
  return c.json({ results, total: results.length, created: results.filter(r => r.status === 'created').length });
});

export { router as agentConfigRoutes };
