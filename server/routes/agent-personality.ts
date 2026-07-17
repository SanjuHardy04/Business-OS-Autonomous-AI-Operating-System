import { Hono } from 'hono';
import { agentPersonalityEngine } from '../agents/advanced/personality';

const app = new Hono();

// ─── Config ───────────────────────────────────────────────────────

app.get('/config', (c) => {
  return c.json(agentPersonalityEngine.getConfig());
});

app.put('/config', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const config = agentPersonalityEngine.updateConfig(body);
  return c.json(config);
});

// ─── Profiles ─────────────────────────────────────────────────────

app.get('/profiles', (c) => {
  return c.json(agentPersonalityEngine.listProfiles());
});

app.get('/profiles/:id', (c) => {
  const id = c.req.param('id');
  const profile = agentPersonalityEngine.getProfile(id);
  if (!profile) return c.json({ error: 'Profile not found' }, 404);
  return c.json(profile);
});

app.post('/profiles', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const profile = agentPersonalityEngine.createProfile(body);
    return c.json(profile, 201);
  } catch (e: any) {
    if (e.message?.includes('already exists')) return c.json({ error: e.message }, 409);
    return c.json({ error: e.message }, 400);
  }
});

app.put('/profiles/:id', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    const profile = agentPersonalityEngine.updateProfile(id, body);
    return c.json(profile);
  } catch (e: any) {
    if (e.message?.includes('not found')) return c.json({ error: e.message }, 404);
    return c.json({ error: e.message }, 400);
  }
});

app.delete('/profiles/:id', (c) => {
  const id = c.req.param('id');
  const deleted = agentPersonalityEngine.deleteProfile(id);
  if (!deleted) return c.json({ error: 'Profile not found' }, 404);
  return c.json({ success: true });
});

// ─── Render ───────────────────────────────────────────────────────

app.post('/profiles/:id/render', (c) => {
  const id = c.req.param('id');
  try {
    const prompt = agentPersonalityEngine.buildPromptInfluence(id);
    return c.json({ prompt });
  } catch (e: any) {
    if (e.message?.includes('not found')) return c.json({ error: e.message }, 404);
    return c.json({ error: e.message }, 400);
  }
});

// ─── Assignments ──────────────────────────────────────────────────

app.get('/assignments', (c) => {
  return c.json(agentPersonalityEngine.listAssignments());
});

app.post('/assignments', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !body.agentId || !body.profileId) {
    return c.json({ error: 'agentId and profileId are required' }, 400);
  }
  try {
    const assignment = agentPersonalityEngine.assignProfile(body.agentId, body.profileId);
    return c.json(assignment, 201);
  } catch (e: any) {
    if (e.message?.includes('not found')) return c.json({ error: e.message }, 404);
    return c.json({ error: e.message }, 400);
  }
});

app.delete('/assignments/:agentId', (c) => {
  const agentId = c.req.param('agentId');
  const deleted = agentPersonalityEngine.unassignProfile(agentId);
  if (!deleted) return c.json({ error: 'No assignment found for agent' }, 404);
  return c.json({ success: true });
});

// ─── Agent ─────────────────────────────────────────────────────────

app.get('/agents/:agentId/profile', (c) => {
  const agentId = c.req.param('agentId');
  const profile = agentPersonalityEngine.getAgentProfile(agentId);
  if (!profile) return c.json({ error: 'No personality profile assigned to agent' }, 404);
  return c.json(profile);
});

app.get('/agents/:agentId/prompt', (c) => {
  const agentId = c.req.param('agentId');
  const basePrompt = c.req.query('basePrompt') || '';
  const prompt = agentPersonalityEngine.renderAgentPrompt(agentId, basePrompt);
  return c.json({ prompt });
});

// ─── Health & Stats ───────────────────────────────────────────────

app.get('/health', (c) => {
  return c.json(agentPersonalityEngine.getHealth());
});

app.get('/stats', (c) => {
  return c.json(agentPersonalityEngine.getStats());
});

// ─── Data ─────────────────────────────────────────────────────────

app.get('/export', (c) => {
  return c.json(agentPersonalityEngine.exportData());
});

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  try {
    agentPersonalityEngine.importData(body);
    return c.json({ success: true });
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

export default app;
