import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { HubEngine } from '../engine';
import { InboxMessageSchema, WebhookPayloadSchema } from '../types';
import type { InboxMessage, WebhookPayload } from '../types';

function makeTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'hub-test-'));
}

function makePayload(overrides?: Partial<WebhookPayload>): WebhookPayload {
  return WebhookPayloadSchema.parse({
    channel: 'email',
    from: 'test@example.com',
    subject: 'Test Subject',
    content: 'Hello, this is a test message.',
    ...overrides,
  });
}

describe('HubEngine', () => {
  let engine: HubEngine;
  let dataDir: string;

  beforeEach(() => {
    dataDir = makeTempDir();
    engine = new HubEngine(dataDir);
  });

  afterEach(() => {
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  it('ingests a message and returns it', () => {
    const msg = engine.ingest(makePayload());
    expect(msg.id).toBeDefined();
    expect(msg.channel).toBe('email');
    expect(msg.from).toBe('test@example.com');
    expect(msg.subject).toBe('Test Subject');
    expect(msg.content).toBe('Hello, this is a test message.');
    expect(msg.triage).toBeNull();
    expect(msg.readAt).toBeNull();
  });

  it('getInbox returns all messages', () => {
    engine.ingest(makePayload());
    engine.ingest(makePayload({ from: 'other@example.com', subject: 'Other' }));
    const inbox = engine.getInbox();
    expect(inbox.length).toBe(2);
  });

  it('getInbox filters by channel', () => {
    engine.ingest(makePayload({ channel: 'email' }));
    engine.ingest(makePayload({ channel: 'webhook' }));
    const emailInbox = engine.getInbox({ channel: 'email' });
    expect(emailInbox.length).toBe(1);
    expect(emailInbox[0].channel).toBe('email');

    const webhookInbox = engine.getInbox({ channel: 'webhook' });
    expect(webhookInbox.length).toBe(1);
    expect(webhookInbox[0].channel).toBe('webhook');
  });

  it('getInbox filters by triage category', () => {
    const msg1 = engine.ingest(makePayload());
    engine.ingest(makePayload());
    engine.updateTriage(msg1.id, 'critical', 0.95, 'urgent issue');

    const critical = engine.getInbox({ triage: 'critical' });
    expect(critical.length).toBe(1);
    expect(critical[0].triage?.category).toBe('critical');

    const normal = engine.getInbox({ triage: 'normal' });
    expect(normal.length).toBe(0);
  });

  it('getInbox respects limit', () => {
    for (let i = 0; i < 10; i++) {
      engine.ingest(makePayload({ subject: `Message ${i}` }));
    }
    const inbox = engine.getInbox({ limit: 3 });
    expect(inbox.length).toBe(3);
  });

  it('getMessage returns a single message by id', () => {
    const msg = engine.ingest(makePayload());
    const found = engine.getMessage(msg.id);
    expect(found).not.toBeNull();
    expect(found!.id).toBe(msg.id);
  });

  it('getMessage returns null for unknown id', () => {
    const found = engine.getMessage('nonexistent-id');
    expect(found).toBeNull();
  });

  it('updateTriage modifies a message', () => {
    const msg = engine.ingest(makePayload());
    const updated = engine.updateTriage(msg.id, 'important', 0.8, 'needs attention', 'Thanks for your message');
    expect(updated).not.toBeNull();
    expect(updated!.triage?.category).toBe('important');
    expect(updated!.triage?.confidence).toBe(0.8);
    expect(updated!.triage?.reasoning).toBe('needs attention');
    expect(updated!.triage?.draftReply).toBe('Thanks for your message');
    expect(updated!.triage?.triagedAt).not.toBeNull();
  });

  it('updateTriage returns null for unknown message', () => {
    const result = engine.updateTriage('nonexistent', 'normal', 0.5, '');
    expect(result).toBeNull();
  });

  it('markRead sets readAt', () => {
    const msg = engine.ingest(makePayload());
    expect(msg.readAt).toBeNull();
    const read = engine.markRead(msg.id);
    expect(read).not.toBeNull();
    expect(read!.readAt).not.toBeNull();
  });

  it('setDraftReply sets a draft on an untriaged message', () => {
    const msg = engine.ingest(makePayload());
    const updated = engine.setDraftReply(msg.id, 'Here is my reply');
    expect(updated).not.toBeNull();
    expect(updated!.triage).not.toBeNull();
    expect(updated!.triage!.draftReply).toBe('Here is my reply');
    expect(updated!.triage!.category).toBe('normal');
  });

  it('getUnreadCount works', () => {
    expect(engine.getUnreadCount()).toBe(0);
    engine.ingest(makePayload());
    engine.ingest(makePayload());
    expect(engine.getUnreadCount()).toBe(2);
    const msgs = engine.getInbox();
    engine.markRead(msgs[0].id);
    expect(engine.getUnreadCount()).toBe(1);
  });

  it('getStats returns correct counts', () => {
    const stats = engine.getStats();
    expect(stats.total).toBe(0);
    expect(stats.unread).toBe(0);

    engine.ingest(makePayload({ channel: 'email' }));
    engine.ingest(makePayload({ channel: 'webhook' }));

    const stats2 = engine.getStats();
    expect(stats2.total).toBe(2);
    expect(stats2.unread).toBe(2);
    expect(stats2.byChannel.email).toBe(1);
    expect(stats2.byChannel.webhook).toBe(1);
  });

  it('persists messages across engine restarts', () => {
    const msg = engine.ingest(makePayload({ content: 'persistent message' }));

    const engine2 = new HubEngine(dataDir);
    const inbox = engine2.getInbox();
    expect(inbox.length).toBe(1);
    expect(inbox[0].content).toBe('persistent message');
  });

  it('getHistory returns event log', () => {
    engine.ingest(makePayload());
    const history = engine.getHistory();
    expect(history.length).toBe(1);
    expect(history[0]).toHaveProperty('event', 'ingested');
  });
});
