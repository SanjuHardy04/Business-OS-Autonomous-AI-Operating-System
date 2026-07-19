import { Hono } from 'hono';
import { createHandler, validateBody } from '../lib/BaseRouter';
import { getEngine } from '../knowledge/graphify/index';
import { GraphQuerySchema, GraphifyConfigSchema } from '../knowledge/graphify/types';

const app = new Hono();

app.get('/health', createHandler(async (c) => {
  const engine = getEngine();
  const health = engine.health();
  return c.json(health);
}));

app.get('/config', createHandler(async (c) => {
  const engine = getEngine();
  return c.json(engine.config);
}));

app.put('/config', createHandler(async (c) => {
  const engine = getEngine();
  const body = await validateBody(c, GraphifyConfigSchema.partial());
  const ok = engine.updateConfig(body);
  return c.json({ ok, config: engine.config });
}));

app.post('/reindex', createHandler(async (c) => {
  const engine = getEngine();
  const idx = await engine.reindex();
  return c.json({
    ok: true,
    fileCount: idx.fileCount,
    entityCount: idx.entityCount,
    lastIndexedAt: idx.lastIndexedAt,
  });
}));

app.post('/search', createHandler(async (c) => {
  const engine = getEngine();
  const body = await validateBody(c, GraphQuerySchema);
  const results = engine.search(body);
  return c.json({ results, count: results.length });
}));

app.get('/dependencies/:nodeId', createHandler(async (c) => {
  const engine = getEngine();
  const nodeId = c.req.param('nodeId');
  const results = engine.dependencies(nodeId);
  return c.json({ results, count: results.length });
}));

app.get('/dependents/:nodeId', createHandler(async (c) => {
  const engine = getEngine();
  const nodeId = c.req.param('nodeId');
  const results = engine.dependents(nodeId);
  return c.json({ results, count: results.length });
}));

app.get('/subgraph/:nodeId', createHandler(async (c) => {
  const engine = getEngine();
  const nodeId = c.req.param('nodeId');
  const depthStr = c.req.query('depth');
  const depth = depthStr ? parseInt(depthStr, 10) : 2;
  const sub = engine.subgraph(nodeId, depth);
  return c.json({ nodes: sub.nodes, edges: sub.edges, nodeCount: sub.nodes.length });
}));

app.get('/nodes/:nodeId', createHandler(async (c) => {
  const engine = getEngine();
  const nodeId = c.req.param('nodeId');
  const node = engine.index.nodes[nodeId];
  if (!node) return c.json({ error: 'Node not found' }, 404);
  return c.json(node);
}));

export default app;
