import { Hono } from 'hono';
import {
  blueprintMarketplace,
  PublishBlueprintInputSchema,
  BlueprintSearchQuerySchema,
  InstallBlueprintInputSchema,
} from '../agents/advanced/blueprint-marketplace';

const app = new Hono();

// ─── Config ───────────────────────────────────────────────────────

app.get('/config', (c) => {
  return c.json(blueprintMarketplace.getConfig());
});

app.put('/config', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const config = blueprintMarketplace.updateConfig(body);
  return c.json(config);
});

// ─── Blueprints ───────────────────────────────────────────────────

app.get('/', (c) => {
  const filters: any = {};
  const cat = c.req.query('category'); if (cat) filters.category = cat;
  const author = c.req.query('author'); if (author) filters.author = author;
  const tag = c.req.query('tag'); if (tag) filters.tag = tag;
  const sandbox = c.req.query('sandbox'); if (sandbox) filters.sandbox = sandbox;
  const dep = c.req.query('deprecated');
  if (dep === 'true') filters.deprecated = true;
  else if (dep === 'false') filters.deprecated = false;
  return c.json(blueprintMarketplace.list(Object.keys(filters).length > 0 ? filters : undefined));
});

app.post('/', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const parsed = PublishBlueprintInputSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
  const id = c.req.query('id') || body.id || `bp-${Date.now()}`;
  try {
    const bp = blueprintMarketplace.publish(id, parsed.data);
    return c.json(bp, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 409);
  }
});

app.get('/search', (c) => {
  const q = BlueprintSearchQuerySchema.safeParse({
    query: c.req.query('q') || '',
    category: c.req.query('category') || undefined,
    author: c.req.query('author') || undefined,
    tag: c.req.query('tag') || undefined,
    sandbox: c.req.query('sandbox') || undefined,
    deprecated: c.req.query('deprecated') ? c.req.query('deprecated') === 'true' : undefined,
    offset: parseInt(c.req.query('offset') || '0', 10),
    limit: parseInt(c.req.query('limit') || '20', 10),
    sortBy: c.req.query('sortBy') || 'updatedAt',
    sortOrder: c.req.query('sortOrder') || 'desc',
  });
  if (!q.success) return c.json({ error: q.error.issues }, 400);
  return c.json(blueprintMarketplace.search(q.data));
});

app.get('/:id', (c) => {
  const version = c.req.query('version') || undefined;
  const bp = blueprintMarketplace.get(c.req.param('id'), version);
  if (!bp) return c.json({ error: 'Blueprint not found' }, 404);
  return c.json(bp);
});

app.delete('/:id', (c) => {
  const removed = blueprintMarketplace.unpublish(c.req.param('id'));
  if (!removed) return c.json({ error: 'Blueprint not found' }, 404);
  return c.json({ success: true });
});

// ─── Versions ─────────────────────────────────────────────────────

app.get('/:id/versions/:constraint', (c) => {
  const v = blueprintMarketplace.getVersion(c.req.param('id'), c.req.param('constraint'));
  if (!v) return c.json({ error: 'Version not found' }, 404);
  return c.json(v);
});

app.get('/:id/resolve', (c) => {
  const constraint = c.req.query('constraint') || '*';
  const resolved = blueprintMarketplace.resolveVersion(c.req.param('id'), constraint);
  if (!resolved) return c.json({ error: 'No version satisfies constraint' }, 404);
  return c.json({ version: resolved, constraint });
});

app.get('/:id/pin', (c) => {
  const constraint = c.req.query('constraint') || '*';
  const pinned = blueprintMarketplace.pin(c.req.param('id'), constraint);
  if (!pinned) return c.json({ error: 'No version satisfies constraint' }, 404);
  return c.json(pinned);
});

// ─── Deprecation ──────────────────────────────────────────────────

app.post('/:id/deprecate', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const ok = blueprintMarketplace.deprecate(c.req.param('id'), body.reason);
  if (!ok) return c.json({ error: 'Blueprint not found' }, 404);
  return c.json({ success: true });
});

app.post('/:id/undeprecate', (c) => {
  const ok = blueprintMarketplace.undeprecate(c.req.param('id'));
  if (!ok) return c.json({ error: 'Blueprint not found' }, 404);
  return c.json({ success: true });
});

// ─── Installs ─────────────────────────────────────────────────────

app.get('/installs', (c) => {
  const sandbox = c.req.query('sandbox') || undefined;
  const outdated = c.req.query('outdated') === 'true';
  if (outdated && sandbox) return c.json(blueprintMarketplace.checkOutdated(sandbox));
  return c.json(blueprintMarketplace.getInstalled(sandbox));
});

app.post('/installs', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const parsed = InstallBlueprintInputSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
  try {
    const inst = blueprintMarketplace.install(parsed.data);
    return c.json(inst, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.delete('/installs/:sandboxId/:blueprintId', (c) => {
  const ok = blueprintMarketplace.uninstall(c.req.param('sandboxId'), c.req.param('blueprintId'));
  if (!ok) return c.json({ error: 'Install not found' }, 404);
  return c.json({ success: true });
});

app.put('/installs/:sandboxId/:blueprintId', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const constraint = body.versionConstraint || '*';
  try {
    const updated = blueprintMarketplace.updateInstall(c.req.param('sandboxId'), c.req.param('blueprintId'), constraint);
    if (!updated) return c.json({ error: 'Install not found' }, 404);
    return c.json(updated);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

// ─── Stats & Health ───────────────────────────────────────────────

app.get('/stats', (c) => {
  return c.json(blueprintMarketplace.getStats());
});

app.get('/health', (c) => {
  return c.json(blueprintMarketplace.getHealth());
});

// ─── Data ─────────────────────────────────────────────────────────

app.get('/export', (c) => {
  return c.json(blueprintMarketplace.exportData());
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const result = blueprintMarketplace.importData(body);
    return c.json(result);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

export default app;
