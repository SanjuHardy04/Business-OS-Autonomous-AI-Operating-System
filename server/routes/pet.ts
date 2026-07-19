import { Hono } from 'hono';
import { petEngine } from '../agents/pet/pet-engine';

const app = new Hono();

app.get('/export/:agentId', (c) => {
  const agentId = c.req.param('agentId');
  try {
    const bundle = petEngine.exportAgent(agentId);
    return c.json(bundle);
  } catch (e: any) {
    return c.json({ error: e.message }, 404);
  }
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const overrides: { id?: string; name?: string } = {};
    const id = c.req.query('id');
    const name = c.req.query('name');
    if (id) overrides.id = id;
    if (name) overrides.name = name;
    const result = petEngine.importPet(body, overrides);
    return c.json(result, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.post('/deploy', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const overrides: { id?: string; name?: string } = {};
    const id = c.req.query('id');
    const name = c.req.query('name');
    if (id) overrides.id = id;
    if (name) overrides.name = name;
    const result = petEngine.deployFromPet(body, overrides);
    return c.json(result, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.post('/validate', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const result = petEngine.validatePet(body);
  return c.json(result, result.valid ? 200 : 422);
});

export default app;
