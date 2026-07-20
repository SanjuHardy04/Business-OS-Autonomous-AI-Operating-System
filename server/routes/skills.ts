import { Hono } from 'hono';
import { skillsEngine } from '../agents/skills/skills-engine';
import { SkillInstallRequestSchema } from '../agents/skills/skills-types';

const app = new Hono();

app.get('/', (c) => {
  const category = c.req.query('category');
  const skills = skillsEngine.list(category || undefined);
  return c.json({ total: skills.length, items: skills });
});

app.get('/search', (c) => {
  const query = c.req.query('q') ?? '';
  const category = c.req.query('category');
  const tag = c.req.query('tag');
  const limit = parseInt(c.req.query('limit') ?? '20', 10);
  const offset = parseInt(c.req.query('offset') ?? '0', 10);
  const result = skillsEngine.search({ query, category: category || undefined, tag: tag || undefined, limit, offset });
  return c.json(result);
});

app.get('/recommend', (c) => {
  const task = c.req.query('task') ?? '';
  const limit = parseInt(c.req.query('limit') ?? '3', 10);
  const recs = skillsEngine.recommend(task, Math.min(limit, 10));
  return c.json(recs);
});

app.post('/install', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);

  const parsed = SkillInstallRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid request', details: parsed.error.flatten() }, 400);
  }

  const result = skillsEngine.install(parsed.data.agentId, parsed.data.skillId);
  const status = result.status === 'installed' ? 201 : 409;
  return c.json(result, status);
});

app.post('/uninstall', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);

  const parsed = SkillInstallRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid request', details: parsed.error.flatten() }, 400);
  }

  const result = skillsEngine.uninstall(parsed.data.agentId, parsed.data.skillId);
  const status = result.status === 'uninstalled' ? 200 : 409;
  return c.json(result, status);
});

app.get('/installed', (c) => {
  const agentId = c.req.query('agentId');
  if (agentId) {
    const skills = skillsEngine.getInstalledSkills(agentId);
    return c.json({ agentId, total: skills.length, items: skills });
  }
  return c.json({ total: skillsEngine.countInstalls() });
});

app.get('/:id', (c) => {
  const id = c.req.param('id');
  const skill = skillsEngine.get(id);
  if (!skill) return c.json({ error: `Skill "${id}" not found` }, 404);
  return c.json(skill);
});

export default app;
