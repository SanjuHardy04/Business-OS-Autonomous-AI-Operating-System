import { Hono } from 'hono';
import { z } from 'zod';
import { SandboxConfigSchema } from '../agents/security/sandbox-types';
import { setSandboxConfig, getSandboxConfig, getViolations, getAllAgentStates } from '../agents/security/sandbox-store';
import { getQuota, resetQuota } from '../agents/security/sandbox-fs';

const app = new Hono();

app.get('/status', (c) => {
  const agentId = c.req.query('agentId');
  const states = agentId
    ? getAllAgentStates().filter(s => s.agentId === agentId)
    : getAllAgentStates();
  const result = states.map(s => ({
    agentId: s.agentId,
    enabled: s.config.enabled,
    quota: getQuota(s.agentId) ?? null,
    violationCount: s.violations.length,
  }));
  return c.json({ agents: result, total: result.length });
});

app.get('/violations', (c) => {
  const agentId = c.req.query('agentId') ?? undefined;
  const violations = getViolations(agentId);
  return c.json({ violations, total: violations.length });
});

const ConfigUpdateSchema = z.object({
  agentId: z.string().min(1),
  config: SandboxConfigSchema.partial(),
});

app.post('/config', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Invalid JSON body' }, 400);

  const parsed = ConfigUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid config update', details: parsed.error.flatten() }, 400);
  }

  const updated = setSandboxConfig(parsed.data.agentId, parsed.data.config);
  return c.json({ agentId: parsed.data.agentId, config: updated });
});

app.get('/config/:agentId', (c) => {
  const agentId = c.req.param('agentId');
  const config = getSandboxConfig(agentId);
  return c.json({ agentId, config });
});

app.post('/reset-quota/:agentId', (c) => {
  const agentId = c.req.param('agentId');
  resetQuota(agentId);
  return c.json({ agentId, status: 'quota_reset' });
});

export default app;
