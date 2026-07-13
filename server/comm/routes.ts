import { Hono } from 'hono';
import { z } from 'zod';
import type { CommStore } from './store';
import type { CommBus } from './bus';
import type { ContextManager } from './contexts';
import { MessageSchema, SendMessageSchema, AgentInfoSchema, ContextSchema, CreateContextSchema } from './types';

export function createCommRoutes(store: CommStore, bus: CommBus, contextManager: ContextManager): Hono {
  const app = new Hono();

  app.get('/health', (c) => {
    const health = bus.getHealth();
    return c.json(health);
  });

  app.get('/stats', (c) => {
    const stats = bus.getStats();
    const storeStats = store.getStoreStats();
    return c.json({ ...stats, ...storeStats });
  });

  app.post('/send', async (c) => {
    try {
      const body = await c.req.json();
      const sender = c.req.header('x-agent-id') || 'unknown';
      const parsed = SendMessageSchema.safeParse(body);
      if (!parsed.success) {
        return c.json({ error: parsed.error.message }, 400);
      }
      const result = bus.send(sender, parsed.data.recipient, parsed.data.payload, {
        priority: parsed.data.priority,
        deliveryTier: parsed.data.deliveryTier,
        ttlSeconds: parsed.data.ttlSeconds,
      });
      if (result.error) {
        return c.json(result, 202);
      }
      return c.json(result, 201);
    } catch (err) {
      return c.json({ error: 'invalid_request_body' }, 400);
    }
  });

  app.post('/send/:recipient', async (c) => {
    try {
      const body = await c.req.json();
      const sender = c.req.header('x-agent-id') || 'unknown';
      const recipient = c.req.param('recipient');
      const result = bus.send(sender, recipient, body, {
        priority: body.priority,
        deliveryTier: body.deliveryTier,
      });
      return c.json(result, result.error ? 202 : 201);
    } catch (err) {
      return c.json({ error: 'invalid_request_body' }, 400);
    }
  });

  app.post('/register', async (c) => {
    try {
      const body = await c.req.json();
      const parsed = AgentInfoSchema.safeParse({
        ...body,
        registeredAt: new Date().toISOString(),
        lastHeartbeat: null,
        status: 'active',
      });
      if (!parsed.success) {
        return c.json({ error: parsed.error.message }, 400);
      }
      const ok = store.registerAgent(parsed.data);
      if (!ok) {
        return c.json({ error: 'agent_already_registered' }, 409);
      }
      return c.json(parsed.data, 201);
    } catch (err) {
      return c.json({ error: 'invalid_request_body' }, 400);
    }
  });

  app.get('/agents', (c) => {
    const agents = store.getAllAgents();
    return c.json({ agents, count: agents.length });
  });

  app.get('/agents/active', (c) => {
    const agents = store.getActiveAgents();
    return c.json({ agents, count: agents.length });
  });

  app.get('/agents/:agentId', (c) => {
    const agent = store.getAgent(c.req.param('agentId'));
    if (!agent) return c.json({ error: 'agent_not_found' }, 404);
    return c.json(agent);
  });

  app.get('/agents/:agentId/inbox', (c) => {
    const agentId = c.req.param('agentId');
    const limit = parseInt(c.req.query('limit') || '50', 10);
    if (!store.getAgent(agentId)) return c.json({ error: 'agent_not_found' }, 404);
    const messages = store.readInbox(agentId, Math.min(limit, 200));
    const size = store.getInboxSize(agentId);
    return c.json({ agentId, inboxSize: size, messages, count: messages.length });
  });

  app.post('/agents/:agentId/inbox/read', async (c) => {
    try {
      const agentId = c.req.param('agentId');
      const body = await c.req.json() as { messageIds: string[] };
      if (!Array.isArray(body.messageIds)) {
        return c.json({ error: 'messageIds must be an array' }, 400);
      }
      const count = store.markInboxRead(agentId, body.messageIds);
      return c.json({ markedRead: count });
    } catch (err) {
      return c.json({ error: 'invalid_request_body' }, 400);
    }
  });

  app.post('/agents/:agentId/heartbeat', (c) => {
    const agentId = c.req.param('agentId');
    const ok = store.setHeartbeat(agentId);
    if (!ok) return c.json({ error: 'agent_not_found' }, 404);
    return c.json({ status: 'ok', agentId, timestamp: new Date().toISOString() });
  });

  app.post('/agents/:agentId/pause', (c) => {
    const agent = store.updateAgent(c.req.param('agentId'), { status: 'paused' });
    if (!agent) return c.json({ error: 'agent_not_found' }, 404);
    return c.json(agent);
  });

  app.post('/agents/:agentId/resume', (c) => {
    const agent = store.updateAgent(c.req.param('agentId'), { status: 'active' });
    if (!agent) return c.json({ error: 'agent_not_found' }, 404);
    return c.json(agent);
  });

  app.get('/dlq', (c) => {
    const entries = store.readDLQ();
    return c.json({ entries, count: entries.length });
  });

  app.post('/dlq/drain', async (c) => {
    try {
      const body = await c.req.json().catch(() => ({}));
      const entryIds = body.entryIds as string[] | undefined;
      const count = store.drainDLQ(entryIds);
      return c.json({ drained: count });
    } catch {
      return c.json({ error: 'invalid_request_body' }, 400);
    }
  });

  app.post('/dlq/:entryId/retry', (c) => {
    const entryId = c.req.param('entryId');
    const result = bus.retryDLQ(entryId);
    if (!result) return c.json({ error: 'dlq_entry_not_found' }, 404);
    return c.json(result);
  });

  const contextRoutes = new Hono();

  contextRoutes.post('/', async (c) => {
    try {
      const body = await c.req.json();
      const creatorId = c.req.header('x-agent-id') || 'unknown';
      const parsed = CreateContextSchema.safeParse(body);
      if (!parsed.success) {
        return c.json({ error: parsed.error.message }, 400);
      }
      const context = contextManager.createContext(creatorId, parsed.data);
      if (!context) return c.json({ error: 'failed_to_create_context' }, 500);
      return c.json(context, 201);
    } catch {
      return c.json({ error: 'invalid_request_body' }, 400);
    }
  });

  contextRoutes.get('/', (c) => {
    const participantId = c.req.query('participant');
    const status = c.req.query('status');
    let contexts = store.listContexts(participantId);
    if (status) {
      contexts = contexts.filter(ctx => ctx.status === status);
    }
    return c.json({ contexts, count: contexts.length });
  });

  contextRoutes.get('/:contextId', (c) => {
    const context = contextManager.getContext(c.req.param('contextId'));
    if (!context) return c.json({ error: 'context_not_found' }, 404);
    return c.json(context);
  });

  contextRoutes.post('/:contextId/resolve', (c) => {
    const context = contextManager.resolveContext(c.req.param('contextId'));
    if (!context) return c.json({ error: 'context_not_found' }, 404);
    return c.json(context);
  });

  contextRoutes.post('/:contextId/message', async (c) => {
    try {
      const contextId = c.req.param('contextId');
      const body = await c.req.json() as { messageId: string };
      if (!body.messageId) return c.json({ error: 'messageId required' }, 400);
      const ok = contextManager.addMessageToContext(contextId, body.messageId);
      if (!ok) return c.json({ error: 'context_not_found' }, 404);
      return c.json({ status: 'ok', contextId, messageId: body.messageId });
    } catch {
      return c.json({ error: 'invalid_request_body' }, 400);
    }
  });

  contextRoutes.get('/:contextId/conflicts', (c) => {
    const conflict = contextManager.detectConflict(c.req.param('contextId'));
    return c.json(conflict);
  });

  app.route('/contexts', contextRoutes);

  app.post('/seed', (c) => {
    const { seedDefaultAgents, seedDefaultContexts } = require('./index');
    const agentCount = seedDefaultAgents();
    const contextCount = seedDefaultContexts();
    return c.json({ seeded: true, agents: agentCount, contexts: contextCount });
  });

  app.post('/zombie-check', (c) => {
    const zombies = bus.checkForZombies();
    return c.json({ zombies, count: zombies.length });
  });

  return app;
}
