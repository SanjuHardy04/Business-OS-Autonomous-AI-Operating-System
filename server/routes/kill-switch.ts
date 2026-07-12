import { Hono } from 'hono';
import { createHandler, validateBody } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';
import { getConfig, updateConfig, resetConfig } from '../kill-switch/config';
import {
  executeKill,
  executeRevive,
  executeLockdownLift,
  executeGlobalPause,
  executeGlobalKill,
  executeGlobalRevive,
  getHealth,
} from '../kill-switch/engine';
import {
  readState,
  readAuditLog,
  readCascadeRules,
  addCascadeRule,
  removeCascadeRule,
  getAgentState,
} from '../kill-switch/store';
import { getAutoTriggerStatus } from '../kill-switch/triggers';
import { KILL_LEVELS, TRIGGER_SOURCES, KillLevel, TriggerSource } from '../kill-switch/types';
import { z } from 'zod';

const app = new Hono();

const KillActionSchema = z.object({
  agentId: z.string().min(1),
  level: z.enum(KILL_LEVELS),
  triggeredBy: z.enum(TRIGGER_SOURCES).default('manual'),
  reason: z.string().min(1),
});

const ReviveActionSchema = z.object({
  agentId: z.string().min(1),
});

const ConfigUpdateSchema = z.object({
  costAnomalyThreshold: z.number().min(100).max(10000).optional(),
  trustDropThreshold: z.number().min(0).max(10).optional(),
  sustainedDurationMs: z.number().min(60000).max(86400000).optional(),
  behaviorAnomalyThreshold: z.number().min(0).max(100).optional(),
  autoKillSustainedMs: z.number().min(300000).max(86400000).optional(),
  maxKillRate: z.number().min(1).max(100).optional(),
  cascadeMaxHops: z.number().min(1).max(10).optional(),
  auditMaxEntries: z.number().min(1000).max(100000).optional(),
});

const CascadeRuleCreateSchema = z.object({
  triggerAgentId: z.string().min(1),
  targetAgentIds: z.array(z.string().min(1)).min(1),
  level: z.enum(KILL_LEVELS),
  maxHops: z.number().min(1).max(10).default(3),
});

app.get('/health', createHandler(async (c) => {
  return c.json(getHealth());
}));

app.get('/state', createHandler(async (c) => {
  return c.json(readState());
}));

app.get('/agent/:agentId', createHandler(async (c) => {
  const agentId = c.req.param('agentId');
  const state = getAgentState(agentId);
  if (!state) throw ApiError.notFound(`Agent ${agentId} not found`);
  return c.json(state);
}));

app.post('/kill', createHandler(async (c) => {
  const body = await validateBody(c, KillActionSchema);
  const result = await executeKill(
    body.agentId,
    body.level as KillLevel,
    body.triggeredBy as TriggerSource,
    'founder',
    body.reason,
  );
  if (!result.success) throw ApiError.conflict(result.reason || 'Kill failed');
  return c.json(result);
}));

app.post('/pause', createHandler(async (c) => {
  const body = await validateBody(c, KillActionSchema);
  const result = await executeKill(
    body.agentId,
    'pause',
    body.triggeredBy as TriggerSource,
    'founder',
    body.reason,
  );
  if (!result.success) throw ApiError.conflict(result.reason || 'Pause failed');
  return c.json(result);
}));

app.post('/lockdown', createHandler(async (c) => {
  const body = await validateBody(c, KillActionSchema);
  const result = await executeKill(
    body.agentId,
    'lockdown',
    body.triggeredBy as TriggerSource,
    'founder',
    body.reason,
  );
  if (!result.success) throw ApiError.conflict(result.reason || 'Lockdown failed');
  return c.json(result);
}));

app.post('/revive', createHandler(async (c) => {
  const body = await validateBody(c, ReviveActionSchema);
  const result = await executeRevive(body.agentId, 'founder');
  if (!result.success) throw ApiError.conflict(result.reason || 'Revive failed');
  return c.json(result);
}));

app.post('/revive-all', createHandler(async (c) => {
  const count = await executeGlobalRevive('founder');
  return c.json({ success: true, agentsRevived: count });
}));

app.post('/pause-all', createHandler(async (c) => {
  const count = await executeGlobalPause('founder');
  return c.json({ success: true, agentsPaused: count });
}));

app.post('/kill-all', createHandler(async (c) => {
  const count = await executeGlobalKill('founder');
  return c.json({ success: true, agentsKilled: count });
}));

app.post('/lockdown-lift', createHandler(async (c) => {
  const success = await executeLockdownLift('founder');
  if (!success) throw ApiError.internal('Failed to lift lockdown');
  return c.json({ success: true });
}));

app.get('/audit', createHandler(async (c) => {
  const limit = Math.min(parseInt(c.req.query('limit') || '100'), 1000);
  const offset = Math.max(0, parseInt(c.req.query('offset') || '0'));
  return c.json(readAuditLog(limit, offset));
}));

app.get('/config', createHandler(async (c) => {
  return c.json(getConfig());
}));

app.put('/config', createHandler(async (c) => {
  const body = await validateBody(c, ConfigUpdateSchema);
  const updated = updateConfig(body);
  return c.json(updated);
}));

app.post('/config/reset', createHandler(async (c) => {
  return c.json(resetConfig());
}));

app.get('/cascade-rules', createHandler(async (c) => {
  return c.json({ rules: readCascadeRules() });
}));

app.post('/cascade-rules', createHandler(async (c) => {
  const body = await validateBody(c, CascadeRuleCreateSchema);
  const rule = await addCascadeRule(body);
  return c.json(rule);
}));

app.delete('/cascade-rules/:id', createHandler(async (c) => {
  const id = c.req.param('id');
  const deleted = await removeCascadeRule(id);
  if (!deleted) throw ApiError.notFound(`Cascade rule ${id} not found`);
  return c.json({ success: true, ruleId: id });
}));

app.get('/auto-trigger-status', createHandler(async (c) => {
  return c.json(getAutoTriggerStatus());
}));

export default app;
