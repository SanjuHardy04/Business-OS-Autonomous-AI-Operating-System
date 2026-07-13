import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { CommStore } from '../store';
import { CommBus } from '../bus';
import { ContextManager } from '../contexts';
import { MessageRouter } from '../router';
import { getConfig, updateConfig, resetConfig } from '../config';
import {
  AgentInfoSchema, DEFAULT_COMM_CONFIG, generateMessageId, generateContextId,
  COMM_WAL_DIR, COMM_DLQ_DIR, COMM_CONTEXTS_DIR,
} from '../types';
import type { AgentInfo, Context } from '../types';

function makeTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'comm-test-'));
}

function makeAgent(id: string, dept: string, roles: string[] = ['worker']): AgentInfo {
  return AgentInfoSchema.parse({
    agentId: id,
    department: dept,
    displayName: `${id} display`,
    description: `Test agent ${id}`,
    roles,
    maxInboxSize: 10000,
    allowedRecipients: [],
    heartbeatIntervalMs: 60000,
    registeredAt: new Date().toISOString(),
    lastHeartbeat: null,
    status: 'active',
  });
}

function registerDefaultAgents(store: CommStore): string[] {
  const agents: { id: string; dept: string; roles: string[] }[] = [
    { id: 'support-ai', dept: 'support', roles: ['worker'] },
    { id: 'engineering-ai', dept: 'engineering', roles: ['worker'] },
    { id: 'marketing-ai', dept: 'marketing', roles: ['worker'] },
    { id: 'finance-ai', dept: 'finance', roles: ['worker'] },
    { id: 'communications-ai', dept: 'communications', roles: ['worker'] },
    { id: 'orchestrator-ai', dept: 'orchestrator', roles: ['executive', 'coordinator'] },
  ];
  for (const a of agents) {
    store.registerAgent(makeAgent(a.id, a.dept, a.roles));
  }
  return agents.map(a => a.id);
}

describe('CommStore', () => {
  let tempDir: string;
  let store: CommStore;

  beforeEach(() => {
    tempDir = makeTempDir();
    store = new CommStore(tempDir);
  });

  afterEach(() => {
    store.cleanup();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe('Agent Registration', () => {
    it('registers a new agent', () => {
      const agent = makeAgent('test-ai', 'engineering');
      expect(store.registerAgent(agent)).toBe(true);
      expect(store.getAgent('test-ai')).toBeTruthy();
      expect(store.getAgent('test-ai')!.status).toBe('active');
    });

    it('rejects duplicate registration', () => {
      const agent = makeAgent('dup-ai', 'marketing');
      expect(store.registerAgent(agent)).toBe(true);
      expect(store.registerAgent(agent)).toBe(false);
    });

    it('lists all agents', () => {
      registerDefaultAgents(store);
      const agents = store.getAllAgents();
      expect(agents.length).toBe(6);
    });

    it('lists only active agents', () => {
      registerDefaultAgents(store);
      store.updateAgent('support-ai', { status: 'zombie' });
      const active = store.getActiveAgents();
      expect(active.length).toBe(5);
    });

    it('updates agent status', () => {
      registerDefaultAgents(store);
      const updated = store.updateAgent('support-ai', { status: 'paused' });
      expect(updated).toBeTruthy();
      expect(updated!.status).toBe('paused');
    });

    it('removes an agent', () => {
      registerDefaultAgents(store);
      expect(store.removeAgent('support-ai')).toBe(true);
      expect(store.getAgent('support-ai')).toBeNull();
    });

    it('returns null for unknown agent', () => {
      expect(store.getAgent('nonexistent')).toBeNull();
    });
  });

  describe('Heartbeat & Zombie Detection', () => {
    it('updates heartbeat and status', () => {
      registerDefaultAgents(store);
      expect(store.setHeartbeat('support-ai')).toBe(true);
      const agent = store.getAgent('support-ai')!;
      expect(agent.lastHeartbeat).toBeTruthy();
      expect(agent.status).toBe('active');
    });

    it('rejects heartbeat on unknown agent', () => {
      expect(store.setHeartbeat('ghost')).toBe(false);
    });

    it('detects zombies by missing heartbeat', () => {
      registerDefaultAgents(store);
      const config = getConfig();
      const zombies = store.checkZombies(config);
      expect(zombies.length).toBe(6);
    });

    it('does not flag agents with recent heartbeat', () => {
      registerDefaultAgents(store);
      for (const id of ['support-ai', 'engineering-ai']) {
        store.setHeartbeat(id);
      }
      const config = getConfig();
      const zombies = store.checkZombies(config);
      // 4 agents without heartbeats get flagged; 2 with recent heartbeats are fine
      expect(zombies.length).toBe(4);
    });
  });

  describe('Inbox Operations', () => {
    it('sends message to inbox', () => {
      registerDefaultAgents(store);
      const msg = createTestMessage('sender', 'support-ai', { type: 'alert', alertLevel: 'info', message: 'test', source: 'test' });
      expect(store.sendToInbox('support-ai', msg)).toBe(true);
      expect(store.getInboxSize('support-ai')).toBe(1);
    });

    it('rejects message for paused agent', () => {
      registerDefaultAgents(store);
      store.updateAgent('support-ai', { status: 'paused' });
      const msg = createTestMessage('sender', 'support-ai', { type: 'alert', alertLevel: 'info', message: 'test', source: 'test' });
      expect(store.sendToInbox('support-ai', msg)).toBe(false);
    });

    it('reads inbox messages', () => {
      registerDefaultAgents(store);
      const msg = createTestMessage('sender', 'support-ai', { type: 'alert', alertLevel: 'info', message: 'hello', source: 'test' });
      store.sendToInbox('support-ai', msg);
      const inbox = store.readInbox('support-ai');
      expect(inbox.length).toBe(1);
    });

    it('marks messages as read', () => {
      registerDefaultAgents(store);
      const msg = createTestMessage('sender', 'support-ai', { type: 'alert', alertLevel: 'info', message: 'readme', source: 'test' });
      store.sendToInbox('support-ai', msg);
      const count = store.markInboxRead('support-ai', [msg.messageId]);
      expect(count).toBe(1);
      const inbox = store.readInbox('support-ai');
      expect(inbox[0].status).toBe('read');
      expect(inbox[0].readAt).toBeTruthy();
    });

    it('returns 0 unread for empty inbox', () => {
      registerDefaultAgents(store);
      expect(store.getInboxSize('support-ai')).toBe(0);
    });

    it('archives old messages', () => {
      registerDefaultAgents(store);
      const oldMsg = createTestMessage('sender', 'support-ai', { type: 'event', event: 'old', payload: {}, timestamp: new Date(Date.now() - 200 * 86400000).toISOString() });
      oldMsg.sentAt = new Date(Date.now() - 200 * 86400000).toISOString();
      store.sendToInbox('support-ai', oldMsg);
      const newMsg = createTestMessage('sender', 'support-ai', { type: 'event', event: 'new', payload: {}, timestamp: new Date().toISOString() });
      store.sendToInbox('support-ai', newMsg);
      const archived = store.archiveInboxMessages('support-ai', 30);
      expect(archived).toBe(1);
      expect(store.getInboxSize('support-ai')).toBe(1);
    });

    it('rate limit: inbox full rejects', () => {
      const tiny = makeAgent('tiny-ai', 'support', ['worker']);
      tiny.maxInboxSize = 2;
      store.registerAgent(tiny);
      const msg1 = createTestMessage('sender', 'tiny-ai', { type: 'alert', alertLevel: 'info', message: 'm1', source: 'test' });
      const msg2 = createTestMessage('sender', 'tiny-ai', { type: 'alert', alertLevel: 'info', message: 'm2', source: 'test' });
      const msg3 = createTestMessage('sender', 'tiny-ai', { type: 'alert', alertLevel: 'info', message: 'm3', source: 'test' });
      expect(store.sendToInbox('tiny-ai', msg1)).toBe(true);
      expect(store.sendToInbox('tiny-ai', msg2)).toBe(true);
      expect(store.sendToInbox('tiny-ai', msg3)).toBe(false);
    });
  });

  describe('Outbox Operations', () => {
    it('appends and reads outbox', () => {
      registerDefaultAgents(store);
      const msg = createTestMessage('support-ai', 'engineering-ai', { type: 'bug', device: 'test', error: 'err', severity: 'high' });
      expect(store.appendToOutbox('support-ai', msg)).toBe(true);
      const outbox = store.readOutbox('support-ai');
      expect(outbox.length).toBe(1);
    });
  });

  describe('DLQ Operations', () => {
    it('writes and reads DLQ entries', () => {
      const msg = createTestMessage('sender', 'unknown', { type: 'alert', alertLevel: 'critical', message: 'dlq test', source: 'test' });
      const entry = {
        entryId: generateMessageId(),
        message: msg,
        reason: 'unknown_recipient' as const,
        detail: 'Test DLQ write',
        failedAt: new Date().toISOString(),
        retryCount: 0,
      };
      store.writeDLQ(entry);
      expect(store.getDLQCount()).toBe(1);
      const entries = store.readDLQ();
      expect(entries.length).toBe(1);
      expect(entries[0].reason).toBe('unknown_recipient');
    });

    it('drains all DLQ entries', () => {
      for (let i = 0; i < 5; i++) {
        const msg = createTestMessage('sender', `unknown-${i}`, { type: 'alert', alertLevel: 'info', message: 'drain', source: 'test' });
        store.writeDLQ({ entryId: generateMessageId(), message: msg, reason: 'unknown_recipient', detail: '', failedAt: new Date().toISOString(), retryCount: 0 });
      }
      expect(store.getDLQCount()).toBe(5);
      expect(store.drainDLQ()).toBe(5);
      expect(store.getDLQCount()).toBe(0);
    });

    it('drains specific DLQ entries', () => {
      const ids: string[] = [];
      for (let i = 0; i < 3; i++) {
        const id = generateMessageId();
        ids.push(id);
        const msg = createTestMessage('sender', `x-${i}`, { type: 'alert', alertLevel: 'info', message: 'sel', source: 'test' });
        store.writeDLQ({ entryId: id, message: msg, reason: 'unknown_recipient', detail: '', failedAt: new Date().toISOString(), retryCount: 0 });
      }
      expect(store.drainDLQ([ids[0], ids[2]])).toBe(2);
      expect(store.getDLQCount()).toBe(1);
    });
  });

  describe('WAL Operations', () => {
    it('writes and replays WAL', () => {
      const msg = createTestMessage('sender', 'recipient', { type: 'alert', alertLevel: 'info', message: 'wal', source: 'test' });
      expect(store.writeWAL(msg)).toBe(true);
      const replayed = store.replayWAL();
      expect(replayed.length).toBe(1);
      expect(replayed[0].messageId).toBe(msg.messageId);
    });

    it('clears WAL after replay', () => {
      const msg = createTestMessage('sender', 'recipient', { type: 'alert', alertLevel: 'info', message: 'clear', source: 'test' });
      store.writeWAL(msg);
      expect(store.clearWAL()).toBe(true);
      expect(store.replayWAL().length).toBe(0);
    });
  });

  describe('Context Operations', () => {
    it('creates a context', () => {
      const ctx: Context = {
        contextId: generateContextId(),
        type: 'incident',
        title: 'Test Incident',
        createdBy: 'test-agent',
        participantIds: ['test-agent', 'other-agent'],
        thread: [],
        created: new Date().toISOString(),
        resolvedAt: null,
        status: 'active',
        metadata: {},
      };
      expect(store.createContext(ctx)).toBe(true);
      const loaded = store.getContext(ctx.contextId);
      expect(loaded).toBeTruthy();
      expect(loaded!.title).toBe('Test Incident');
    });

    it('updates a context', () => {
      const ctx: Context = {
        contextId: generateContextId(), type: 'task', title: 'Update Test',
        createdBy: 'agent', participantIds: [], thread: [],
        created: new Date().toISOString(), resolvedAt: null, status: 'active', metadata: {},
      };
      store.createContext(ctx);
      const updated = store.updateContext(ctx.contextId, { status: 'resolved', resolvedAt: new Date().toISOString() });
      expect(updated).toBeTruthy();
      expect(updated!.status).toBe('resolved');
    });

    it('returns null for missing context', () => {
      expect(store.getContext('nonexistent')).toBeNull();
    });

    it('appends message to context thread', () => {
      const ctx: Context = {
        contextId: generateContextId(), type: 'discussion', title: 'Thread Test',
        createdBy: 'agent', participantIds: ['agent'], thread: [],
        created: new Date().toISOString(), resolvedAt: null, status: 'active', metadata: {},
      };
      store.createContext(ctx);
      expect(store.appendToContextThread(ctx.contextId, generateMessageId())).toBe(true);
      expect(store.appendToContextThread(ctx.contextId, generateMessageId())).toBe(true);
      const loaded = store.getContext(ctx.contextId);
      expect(loaded!.thread.length).toBe(2);
    });

    it('lists contexts filtered by participant', () => {
      const ctx1: Context = { contextId: generateContextId(), type: 'incident', title: 'C1', createdBy: 'a', participantIds: ['a', 'b'], thread: [], created: new Date().toISOString(), resolvedAt: null, status: 'active', metadata: {} };
      const ctx2: Context = { contextId: generateContextId(), type: 'task', title: 'C2', createdBy: 'c', participantIds: ['c'], thread: [], created: new Date().toISOString(), resolvedAt: null, status: 'active', metadata: {} };
      store.createContext(ctx1);
      store.createContext(ctx2);
      expect(store.listContexts('b').length).toBe(1);
      expect(store.listContexts('c').length).toBe(1);
      expect(store.listContexts().length).toBe(2);
    });
  });

  describe('Store Stats', () => {
    it('returns store stats', () => {
      registerDefaultAgents(store);
      const stats = store.getStoreStats();
      expect(stats.agents).toBe(6);
      expect(stats.activeAgents).toBe(6);
      expect(stats.dlqCount).toBe(0);
    });
  });
});

describe('MessageRouter', () => {
  let tempDir: string;
  let store: CommStore;
  let router: MessageRouter;

  beforeEach(() => {
    tempDir = makeTempDir();
    store = new CommStore(tempDir);
    router = new MessageRouter(store);
    registerDefaultAgents(store);
  });

  afterEach(() => {
    store.cleanup();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('routes to direct recipient', () => {
    const msg = createTestMessage('sender', 'support-ai', { type: 'alert', alertLevel: 'info', message: 'test', source: 't' });
    const result = router.resolveRoute(msg);
    expect(result.recipients).toEqual(['support-ai']);
    expect(result.failed.length).toBe(0);
  });

  it('broadcasts to all agents (*)', () => {
    const msg = createTestMessage('sender', '*', { type: 'alert', alertLevel: 'info', message: 'broadcast', source: 't' });
    const result = router.resolveRoute(msg);
    expect(result.recipients.length).toBe(6);
    expect(result.recipients).not.toContain('sender');
  });

  it('routes to department (dept:engineering)', () => {
    const msg = createTestMessage('sender', 'dept:engineering', { type: 'task_request', taskName: 'fix', assignTo: 'eng', payload: {} });
    const result = router.resolveRoute(msg);
    expect(result.recipients).toEqual(['engineering-ai']);
  });

  it('routes to role (role:worker)', () => {
    // orchestrator-ai has role 'executive','coordinator', others have 'worker'
    const msg = createTestMessage('orchestrator-ai', 'role:worker', { type: 'task_request', taskName: 'work', assignTo: 'all', payload: {} });
    const result = router.resolveRoute(msg);
    expect(result.recipients.length).toBe(5);
    expect(result.recipients).not.toContain('orchestrator-ai');
  });

  it('fails on unknown recipient', () => {
    const msg = createTestMessage('sender', 'ghost', { type: 'alert', alertLevel: 'info', message: 'test', source: 't' });
    const result = router.resolveRoute(msg);
    expect(result.recipients.length).toBe(0);
    expect(result.failed.length).toBe(1);
    expect(result.failed[0].reason).toBe('unknown_recipient');
  });

  it('fails on paused recipient', () => {
    store.updateAgent('support-ai', { status: 'paused' });
    const msg = createTestMessage('sender', 'support-ai', { type: 'alert', alertLevel: 'info', message: 'test', source: 't' });
    const result = router.resolveRoute(msg);
    expect(result.recipients.length).toBe(0);
    expect(result.failed[0].reason).toBe('recipient_paused');
  });
});

describe('CommBus', () => {
  let tempDir: string;
  let store: CommStore;
  let bus: CommBus;

  beforeEach(() => {
    tempDir = makeTempDir();
    store = new CommStore(tempDir);
    bus = new CommBus(store);
    registerDefaultAgents(store);
  });

  afterEach(() => {
    bus.cleanup();
    store.cleanup();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('sends message and delivers to inbox', () => {
    const result = bus.send('sender', 'support-ai', { type: 'alert', alertLevel: 'info', message: 'hello bus', source: 'test' });
    expect(result.success).toBe(true);
    expect(result.delivered).toContain('support-ai');
    expect(store.getInboxSize('support-ai')).toBe(1);
  });

  it('sends AT_MOST_ONCE without retry', () => {
    const result = bus.send('sender', 'ghost', { type: 'alert', alertLevel: 'info', message: 'no-retry', source: 't' }, { deliveryTier: 'AT_MOST_ONCE' });
    expect(result.success).toBe(true);
    expect(result.delivered.length).toBe(0);
  });

  it('sends to DLQ when AT_LEAST_ONCE fails', () => {
    const result = bus.send('sender', 'ghost', { type: 'alert', alertLevel: 'critical', message: 'to-dlq', source: 't' }, { deliveryTier: 'AT_LEAST_ONCE' });
    expect(result.success).toBe(true);
    expect(result.dlq.length).toBeGreaterThan(0);
    expect(store.getDLQCount()).toBeGreaterThan(0);
  });

  it('broadcasts to all agents', () => {
    const result = bus.send('sender', '*', { type: 'alert', alertLevel: 'warning', message: 'mass broadcast', source: 't' });
    expect(result.success).toBe(true);
    expect(result.delivered.length).toBe(6);
  });

  it('enforces rate limiting', () => {
    const config = getConfig();
    // Send at rate limit + 1
    for (let i = 0; i < config.maxMessagesPerMinutePerAgent + 1; i++) {
      bus.send('spammer', 'support-ai', { type: 'alert', alertLevel: 'info', message: `msg-${i}`, source: 't' });
    }
    // The +1th should fail
    const lastResult = bus.send('spammer', 'support-ai', { type: 'alert', alertLevel: 'info', message: 'too-many', source: 't' });
    expect(lastResult.error).toBe('rate_limit_exceeded');
  });

  it('tracks bus stats', () => {
    bus.send('sender', 'support-ai', { type: 'alert', alertLevel: 'info', message: 'stats test', source: 't' });
    const stats = bus.getStats();
    expect(stats.messagesSent).toBeGreaterThan(0);
    expect(stats.messagesDelivered).toBeGreaterThan(0);
    expect(stats.uptime).toBeGreaterThan(0);
  });

  it('returns health data', () => {
    const health = bus.getHealth();
    expect(health.status).toBe('ok');
    expect(health.agentsRegistered).toBe(6);
  });

  it('retries a failed message', () => {
    const result = bus.send('sender', 'ghost', { type: 'alert', alertLevel: 'info', message: 'retry-me', source: 't' }, { deliveryTier: 'AT_LEAST_ONCE' });
    expect(result.dlq.length).toBeGreaterThan(0);
    const entries = store.readDLQ();
    expect(entries.length).toBeGreaterThan(0);
    const retryResult = bus.retryDLQ(entries[0].entryId);
    expect(retryResult).not.toBeNull();
    expect(retryResult!.success).toBe(true);
    expect(retryResult!.delivered.length).toBe(0);
    expect(retryResult!.failed.length).toBeGreaterThan(0);
  });

  it('retries DLQ entry', () => {
    const result = bus.send('sender', 'ghost', { type: 'alert', alertLevel: 'info', message: 'retry-dlq', source: 't' }, { deliveryTier: 'AT_LEAST_ONCE' });
    expect(result.dlq.length).toBeGreaterThan(0);
    const entries = store.readDLQ();
    expect(entries.length).toBeGreaterThan(0);
    const retryResult = bus.retryDLQ(entries[0].entryId);
    expect(retryResult).not.toBeNull();
  });

  it('resets rate limit for an agent', () => {
    const msg = { type: 'alert' as const, alertLevel: 'info' as const, message: 'reset', source: 't' };
    // Exhaust limit
    for (let i = 0; i < getConfig().maxMessagesPerMinutePerAgent; i++) {
      bus.send('resetter', 'support-ai', msg);
    }
    bus.resetRateLimit('resetter');
    const after = bus.send('resetter', 'support-ai', msg);
    expect(after.success).toBe(true);
  });

  it('handles backpressure on full inbox', () => {
    const tinyAgent = makeAgent('tiny-ai', 'support', ['worker']);
    tinyAgent.maxInboxSize = 1;
    store.registerAgent(tinyAgent);
    // Fill inbox
    const msg1 = { type: 'alert' as const, alertLevel: 'info' as const, message: 'fill', source: 't' };
    bus.send('sender', 'tiny-ai', msg1);
    // Second send should fail delivery
    const result = bus.send('sender', 'tiny-ai', msg1);
    expect(result.delivered.length).toBe(0);
  });

  it('routes to department prefix', () => {
    store.registerAgent(makeAgent('eng2-ai', 'engineering'));
    const result = bus.send('sender', 'dept:engineering', { type: 'task_request', taskName: 'work', assignTo: 'eng', payload: {} });
    expect(result.delivered.length).toBe(2);
  });
});

describe('ContextManager', () => {
  let tempDir: string;
  let store: CommStore;
  let cm: ContextManager;

  beforeEach(() => {
    tempDir = makeTempDir();
    store = new CommStore(tempDir);
    cm = new ContextManager(store);
    registerDefaultAgents(store);
  });

  afterEach(() => {
    store.cleanup();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('creates a context', () => {
    const ctx = cm.createContext('support-ai', { type: 'incident', title: 'Test Incident', participantIds: ['engineering-ai'], metadata: {} });
    expect(ctx).not.toBeNull();
    expect(ctx!.type).toBe('incident');
    expect(ctx!.participantIds).toContain('support-ai');
    expect(ctx!.participantIds).toContain('engineering-ai');
  });

  it('adds participants', () => {
    const ctx = cm.createContext('agent', { type: 'task', title: 'Test', participantIds: [], metadata: {} })!;
    cm.addParticipant(ctx.contextId, 'new-agent');
    const loaded = cm.getContext(ctx.contextId);
    expect(loaded!.participantIds).toContain('new-agent');
  });

    it('removes participants', () => {
      const ctx = cm.createContext('a', { type: 'discussion', title: 'Removal', participantIds: ['b', 'c'], metadata: {} })!;
      cm.removeParticipant(ctx.contextId, 'b');
      const loaded = cm.getContext(ctx.contextId);
      expect(loaded!.participantIds).toEqual(['a', 'c']);
    });

  it('adds messages to context', () => {
    const ctx = cm.createContext('agent', { type: 'incident', title: 'Msgs', participantIds: [], metadata: {} })!;
    expect(cm.addMessageToContext(ctx.contextId, generateMessageId())).toBe(true);
    expect(cm.addMessageToContext(ctx.contextId, generateMessageId())).toBe(true);
    expect(cm.getContext(ctx.contextId)!.thread.length).toBe(2);
  });

  it('resolves a context', () => {
    const ctx = cm.createContext('agent', { type: 'incident', title: 'Resolve', participantIds: [], metadata: {} })!;
    const resolved = cm.resolveContext(ctx.contextId);
    expect(resolved).not.toBeNull();
    expect(resolved!.status).toBe('resolved');
    expect(resolved!.resolvedAt).toBeTruthy();
  });

  it('lists active contexts', () => {
    cm.createContext('a', { type: 'incident', title: 'Active1', participantIds: ['b'], metadata: {} });
    const ctx = cm.createContext('b', { type: 'task', title: 'ToResolve', participantIds: ['a'], metadata: {} })!;
    cm.resolveContext(ctx.contextId);
    const active = cm.listActiveContexts();
    expect(active.length).toBe(1);
  });

  it('detects no conflict in single-message context', () => {
    const ctx = cm.createContext('agent', { type: 'project', title: 'No Conflict', participantIds: [], metadata: {} })!;
    const result = cm.detectConflict(ctx.contextId);
    expect(result.hasConflict).toBe(false);
  });

  it('returns empty for nonexistent context', () => {
    const result = cm.detectConflict('nonexistent');
    expect(result.recommendation).toBe('Context not found');
  });
});

describe('Config', () => {
  it('returns default config', () => {
    const config = getConfig();
    expect(config.maxMessagesPerMinutePerAgent).toBe(DEFAULT_COMM_CONFIG.maxMessagesPerMinutePerAgent);
  });

  it('updates config values', () => {
    updateConfig({ maxMessagesPerMinutePerAgent: 500 });
    expect(getConfig().maxMessagesPerMinutePerAgent).toBe(500);
  });

  it('resets config to defaults', () => {
    updateConfig({ maxMessagesPerMinutePerAgent: 999 });
    resetConfig();
    expect(getConfig().maxMessagesPerMinutePerAgent).toBe(DEFAULT_COMM_CONFIG.maxMessagesPerMinutePerAgent);
  });

  it('rejects invalid config', () => {
    expect(() => updateConfig({ maxMessagesPerMinutePerAgent: -5 })).toThrow();
  });

  it('persists after multiple updates', () => {
    updateConfig({ maxRetries: 5, retryBaseDelayMs: 2000 });
    const config = getConfig();
    expect(config.maxRetries).toBe(5);
    expect(config.retryBaseDelayMs).toBe(2000);
  });
});

function createTestMessage(sender: string, recipient: string, payload: any) {
  return {
    messageId: generateMessageId(),
    sender,
    recipient,
    payload,
    priority: 'normal' as const,
    deliveryTier: 'AT_LEAST_ONCE' as const,
    status: 'pending' as const,
    sentAt: new Date().toISOString(),
    deliveredAt: null,
    readAt: null,
    ttlSeconds: 259200,
    retryCount: 0,
    error: null,
  };
}
