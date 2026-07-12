import { Hono } from 'hono';
import {
  getAllApps, getApp, registerApp, updateApp, deleteApp,
  getEvents, getEventsByApp, getCommands, getDlqEntries,
  resolveDlqEntry, retryDlqEntry, getConfig, updateConfig, getHealth,
} from '../contract/store';
import { dispatchCommand } from '../contract/dispatcher';
import { z } from 'zod';
import {
  AppContractConfigSchema, AppRegistrationSchema, RegisterAppRequestSchema,
  AppCommandType, APP_COMMAND_TYPES,
  generateAppId, generateApiKey,
} from '../contract/types';

const CommandDispatchSchema = z.object({
  command: z.enum(APP_COMMAND_TYPES),
  params: z.record(z.string(), z.unknown()).optional().default({}),
});
import { createHandler, validateBody, safeInt } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';

const app = new Hono();

app.get('/health', createHandler((c) => {
  const h = getHealth();
  return c.json({ ...h, status: 'healthy' });
}));

app.get('/', createHandler((c) => {
  const apps = getAllApps();
  return c.json({ apps, total: apps.length });
}));

app.get('/config', createHandler((c) => {
  return c.json(getConfig());
}));

app.put('/config', createHandler(async (c) => {
  const data = await validateBody(c, AppContractConfigSchema.partial());
  const updated = updateConfig(data);
  return c.json(updated);
}));

app.get('/events', createHandler((c) => {
  const limit = safeInt(c.req.query('limit'), 100, 1, 10000);
  const events = getEvents(limit);
  return c.json({ events, total: events.length });
}));

app.get('/commands', createHandler((c) => {
  const appId = c.req.query('appId');
  const limit = safeInt(c.req.query('limit'), 50, 1, 1000);
  return c.json({ commands: getCommands(appId, limit) });
}));

app.get('/dlq', createHandler((c) => {
  const resolved = c.req.query('resolved') === 'true';
  return c.json({ entries: getDlqEntries(resolved) });
}));

app.post('/dlq/:id/resolve', createHandler(async (c) => {
  const ok = await resolveDlqEntry(c.req.param('id')!);
  if (!ok) throw ApiError.notFound('DLQ entry', c.req.param('id')!);
  return c.json({ success: true });
}));

app.post('/dlq/:id/retry', createHandler(async (c) => {
  const entry = await retryDlqEntry(c.req.param('id')!);
  if (!entry) throw ApiError.notFound('DLQ entry', c.req.param('id')!);
  return c.json({ success: true, entry });
}));

app.post('/register', createHandler(async (c) => {
  const data = await validateBody(c, RegisterAppRequestSchema);
  const now = new Date().toISOString();
  const registration = AppRegistrationSchema.parse({
    id: generateAppId(),
    name: data.name,
    appUrl: data.appUrl,
    apiKey: generateApiKey(),
    manifest: data.manifest,
    status: 'active',
    createdAt: now,
    updatedAt: now,
    lastEventAt: null,
    eventCount: 0,
  });
  registerApp(registration);
  return c.json(registration, 201);
}));

app.get('/:id', createHandler((c) => {
  const app = getApp(c.req.param('id')!);
  if (!app) throw ApiError.notFound('App', c.req.param('id')!);
  return c.json(app);
}));

app.put('/:id', createHandler(async (c) => {
  const data = await validateBody(c, AppRegistrationSchema.partial());
  const updated = await updateApp(c.req.param('id')!, data as any);
  if (!updated) throw ApiError.notFound('App', c.req.param('id')!);
  return c.json(updated);
}));

app.delete('/:id', createHandler(async (c) => {
  const ok = await deleteApp(c.req.param('id')!);
  if (!ok) throw ApiError.notFound('App', c.req.param('id')!);
  return c.json({ success: true });
}));

app.put('/:id/status', createHandler(async (c) => {
  const { status } = await validateBody(c, AppRegistrationSchema.pick({ status: true }));
  const updated = await updateApp(c.req.param('id')!, { status } as any);
  if (!updated) throw ApiError.notFound('App', c.req.param('id')!);
  return c.json(updated);
}));

app.get('/:id/events', createHandler((c) => {
  const limit = safeInt(c.req.query('limit'), 100, 1, 10000);
  const events = getEventsByApp(c.req.param('id')!, limit);
  return c.json({ events, total: events.length });
}));

app.get('/:id/commands', createHandler((c) => {
  const limit = safeInt(c.req.query('limit'), 50, 1, 1000);
  return c.json({ commands: getCommands(c.req.param('id')!, limit) });
}));

app.post('/:id/command', createHandler(async (c) => {
  const data = await validateBody(c, CommandDispatchSchema);
  const result = await dispatchCommand({
    appId: c.req.param('id')!,
    command: data.command,
    params: data.params,
    issuedBy: 'founder',
    governancePassed: true,
    policyPassed: true,
  });
  if (!result.ok && !result.dlqed) {
    return c.json(result, 400);
  }
  if (result.dlqed) {
    return c.json(result, 202);
  }
  return c.json(result, 201);
}));

export default app;
