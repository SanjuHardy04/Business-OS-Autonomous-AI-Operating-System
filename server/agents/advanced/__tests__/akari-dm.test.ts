import { describe, it, expect, beforeEach } from 'bun:test';
import { AkariDm } from '../akari-dm';

function createEngine() {
  return new AkariDm({ cleanupIntervalMs: 1000000, keyRotationIntervalMs: 1000000 });
}

describe('AkariDm', () => {
  let dm: AkariDm;

  beforeEach(() => {
    dm = createEngine();
  });

  // ─── Channel CRUD ────────────────────────────────────────────────

  describe('createChannel', () => {
    it('creates a channel between two agents', () => {
      const { channel, key } = dm.createChannel({ agentA: 'agent-1', agentB: 'agent-2' });
      expect(channel.agentA).toBe('agent-1');
      expect(channel.agentB).toBe('agent-2');
      expect(channel.status).toBe('pending');
      expect(channel.id).toBeTruthy();
      expect(channel.createdAt).toBeTruthy();
      expect(channel.expiresAt).toBeTruthy();
      expect(key.channelId).toBe(channel.id);
    });

    it('rejects duplicate active channel between same agents', () => {
      dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      expect(() => dm.createChannel({ agentA: 'a1', agentB: 'a2' })).toThrow('Channel already exists');
    });

    it('rejects duplicate in reverse order', () => {
      dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      expect(() => dm.createChannel({ agentA: 'a2', agentB: 'a1' })).toThrow('Channel already exists');
    });

    it('allows new channel after previous is closed', () => {
      dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      const channels = dm.listChannels();
      dm.closeChannel(channels[0].id);
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      expect(channel.status).toBe('pending');
    });

    it('rejects empty agent IDs', () => {
      expect(() => dm.createChannel({ agentA: '', agentB: 'a2' })).toThrow();
      expect(() => dm.createChannel({ agentA: 'a1', agentB: '' })).toThrow();
    });

    it('rejects when max channels reached', () => {
      const small = new AkariDm({ maxChannels: 1 });
      small.createChannel({ agentA: 'a1', agentB: 'a2' });
      expect(() => small.createChannel({ agentA: 'a3', agentB: 'a4' })).toThrow('Max channels');
    });
  });

  describe('establishChannel', () => {
    it('transitions channel from pending to active', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      const established = dm.establishChannel(channel.id);
      expect(established.status).toBe('active');
      expect(established.establishedAt).toBeTruthy();
      expect(established.lastActivityAt).toBeTruthy();
    });

    it('rejects establishing non-existent channel', () => {
      expect(() => dm.establishChannel('nonexistent')).toThrow('not found');
    });

    it('rejects establishing already active channel', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      expect(() => dm.establishChannel(channel.id)).toThrow('not in pending');
    });

    it('rejects establishing closed channel', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.closeChannel(channel.id);
      expect(() => dm.establishChannel(channel.id)).toThrow('not in pending');
    });

    it('rejects establishing expired channel', () => {
      const expired = new AkariDm({ channelTtlMs: 0, cleanupIntervalMs: 1000000 });
      const { channel } = expired.createChannel({ agentA: 'a1', agentB: 'a2' });
      expect(() => expired.establishChannel(channel.id)).toThrow('has expired');
    });
  });

  describe('closeChannel', () => {
    it('closes an active channel', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      const ok = dm.closeChannel(channel.id);
      expect(ok).toBe(true);
      const retrieved = dm.getChannel(channel.id);
      expect(retrieved?.status).toBe('closed');
      expect(retrieved?.closedAt).toBeTruthy();
    });

    it('returns false for non-existent channel', () => {
      expect(dm.closeChannel('nonexistent')).toBe(false);
    });

    it('returns false for already-closed channel', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.closeChannel(channel.id);
      expect(dm.closeChannel(channel.id)).toBe(false);
    });

    it('respects agentId authorization', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      expect(dm.closeChannel(channel.id, 'a3')).toBe(false);
      expect(dm.closeChannel(channel.id, 'a1')).toBe(true);
    });

    it('deactivates all keys on close', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      dm.rotateKey(channel.id);
      dm.closeChannel(channel.id);
      expect(dm.getActiveKey(channel.id)).toBeNull();
    });
  });

  describe('getChannel', () => {
    it('returns null for non-existent channel', () => {
      expect(dm.getChannel('nonexistent')).toBeNull();
    });

    it('returns channel copy', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      const retrieved = dm.getChannel(channel.id);
      expect(retrieved).not.toBeNull();
    });

    it('returns null for expired channel and cleans up', () => {
      const expired = new AkariDm({ channelTtlMs: 0, cleanupIntervalMs: 1000000 });
      const { channel } = expired.createChannel({ agentA: 'a1', agentB: 'a2' });
      expect(expired.getChannel(channel.id)).toBeNull();
      const stats = expired.getStats();
      expect(stats.expiredChannels).toBe(1);
    });
  });

  describe('listChannels', () => {
    it('lists all channels', () => {
      dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.createChannel({ agentA: 'a3', agentB: 'a4' });
      expect(dm.listChannels().length).toBe(2);
    });

    it('filters by agentId', () => {
      dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.createChannel({ agentA: 'a3', agentB: 'a4' });
      const filtered = dm.listChannels({ agentId: 'a1' });
      expect(filtered.length).toBe(1);
      expect(filtered[0].agentA).toBe('a1');
    });

    it('filters by status', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      const pending = dm.listChannels({ status: 'pending' });
      const active = dm.listChannels({ status: 'active' });
      expect(pending.length).toBe(0);
      expect(active.length).toBe(1);
    });

    it('excludes expired channels', () => {
      const expired = new AkariDm({ channelTtlMs: 0, cleanupIntervalMs: 1000000 });
      expired.createChannel({ agentA: 'a1', agentB: 'a2' });
      expect(expired.listChannels().length).toBe(0);
    });

    it('filters by both agentId and status', () => {
      dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a3' });
      dm.establishChannel(channel.id);
      const result = dm.listChannels({ agentId: 'a1', status: 'active' });
      expect(result.length).toBe(1);
      expect(result[0].agentB).toBe('a3');
    });
  });

  // ─── Key Management ──────────────────────────────────────────────

  describe('key management', () => {
    it('generates a key on channel creation', () => {
      const { channel, key } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      expect(key.channelId).toBe(channel.id);
      expect(key.active).toBe(true);
      expect(key.createdAt).toBeTruthy();
      expect(key.expiresAt).toBeTruthy();
    });

    it('provides active key after establish', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      const activeKey = dm.getActiveKey(channel.id);
      expect(activeKey).not.toBeNull();
      expect(activeKey!.key).toBe('***ENCRYPTED***');
    });

    it('rotates key on active channel', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      const newKey = dm.rotateKey(channel.id);
      expect(newKey).not.toBeNull();
      expect(newKey!.rotatedFrom).toBeTruthy();
    });

    it('rejects rotate on non-existent channel', () => {
      expect(dm.rotateKey('nonexistent')).toBeNull();
    });

    it('rejects rotate on non-active channel', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      expect(dm.rotateKey(channel.id)).toBeNull();
    });

    it('marks old key inactive after rotation', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      const firstActive = dm.getActiveKey(channel.id);
      dm.rotateKey(channel.id);
      expect(dm.getActiveKey(channel.id)!.id).not.toBe(firstActive!.id);
    });

    it('rotates all keys across channels', () => {
      const c1 = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      const c2 = dm.createChannel({ agentA: 'a3', agentB: 'a4' });
      dm.establishChannel(c1.channel.id);
      dm.establishChannel(c2.channel.id);
      const count = dm.rotateAllKeys();
      expect(count).toBe(2);
    });

    it('getActiveKey returns null for closed channel', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      dm.closeChannel(channel.id);
      expect(dm.getActiveKey(channel.id)).toBeNull();
    });
  });

  // ─── Messaging ──────────────────────────────────────────────────

  describe('sendMessage', () => {
    it('sends an encrypted message on active channel', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      const msg = dm.sendMessage({ channelId: channel.id, senderId: 'a1', content: 'hello' });
      expect(msg.channelId).toBe(channel.id);
      expect(msg.senderId).toBe('a1');
      expect(msg.status).toBe('sent');
      expect(msg.ciphertext).not.toBe('hello');
      expect(msg.iv).toBeTruthy();
    });

    it('can decrypt the message when retrieved', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      dm.sendMessage({ channelId: channel.id, senderId: 'a1', content: 'top secret' });
      const msgs = dm.getMessages(channel.id);
      expect(msgs.length).toBe(1);
      expect(msgs[0].ciphertext).toBe('top secret');
    });

    it('rejects message on non-existent channel', () => {
      expect(() => dm.sendMessage({ channelId: 'nonexistent', senderId: 'a1', content: 'hi' })).toThrow('not found');
    });

    it('rejects message on pending channel', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      expect(() => dm.sendMessage({ channelId: channel.id, senderId: 'a1', content: 'hi' })).toThrow('not active');
    });

    it('rejects message on closed channel', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.closeChannel(channel.id);
      expect(() => dm.sendMessage({ channelId: channel.id, senderId: 'a1', content: 'hi' })).toThrow('not active');
    });

    it('rejects sender not in channel', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      expect(() => dm.sendMessage({ channelId: channel.id, senderId: 'a3', content: 'hi' })).toThrow('not a participant');
    });

    it('allows both participants to send', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      dm.sendMessage({ channelId: channel.id, senderId: 'a1', content: 'from a1' });
      dm.sendMessage({ channelId: channel.id, senderId: 'a2', content: 'from a2' });
      const msgs = dm.getMessages(channel.id);
      expect(msgs.length).toBe(2);
    });

    it('allows system messages on pending channel', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      const msg = dm.sendMessage({ channelId: channel.id, senderId: 'a1', content: 'handshake', messageType: 'system' });
      expect(msg.messageType).toBe('system');
      expect(msg.status).toBe('sent');
    });

    it('increments channel messageCount', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      dm.sendMessage({ channelId: channel.id, senderId: 'a1', content: 'm1' });
      dm.sendMessage({ channelId: channel.id, senderId: 'a2', content: 'm2' });
      const retrieved = dm.getChannel(channel.id);
      expect(retrieved!.messageCount).toBe(2);
    });

    it('rejects message exceeding max length', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      const long = 'x'.repeat(70000);
      expect(() => dm.sendMessage({ channelId: channel.id, senderId: 'a1', content: long })).toThrow('max length');
    });

    it('rejects when channel reaches max messages', () => {
      const small = new AkariDm({ maxMessagesPerChannel: 1 });
      const { channel } = small.createChannel({ agentA: 'a1', agentB: 'a2' });
      small.establishChannel(channel.id);
      small.sendMessage({ channelId: channel.id, senderId: 'a1', content: 'only' });
      expect(() => small.sendMessage({ channelId: channel.id, senderId: 'a1', content: 'too many' })).toThrow('max messages');
    });
  });

  describe('getMessages', () => {
    it('returns messages in chronological order', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      dm.sendMessage({ channelId: channel.id, senderId: 'a1', content: 'first' });
      dm.sendMessage({ channelId: channel.id, senderId: 'a2', content: 'second' });
      const msgs = dm.getMessages(channel.id);
      expect(msgs.length).toBe(2);
      expect(msgs[0].ciphertext).toBe('first');
      expect(msgs[1].ciphertext).toBe('second');
    });

    it('filters by since', async () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      dm.sendMessage({ channelId: channel.id, senderId: 'a1', content: 'old' });
      await new Promise(r => setTimeout(r, 50));
      const after = new Date().toISOString();
      await new Promise(r => setTimeout(r, 5));
      dm.sendMessage({ channelId: channel.id, senderId: 'a1', content: 'new' });
      const msgs = dm.getMessages(channel.id, { since: after });
      expect(msgs.length).toBe(1);
      expect(msgs[0].ciphertext).toBe('new');
    });

    it('limits results from the end', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      dm.sendMessage({ channelId: channel.id, senderId: 'a1', content: 'm1' });
      dm.sendMessage({ channelId: channel.id, senderId: 'a2', content: 'm2' });
      dm.sendMessage({ channelId: channel.id, senderId: 'a1', content: 'm3' });
      const msgs = dm.getMessages(channel.id, { limit: 2 });
      expect(msgs.length).toBe(2);
      expect(msgs[0].ciphertext).toBe('m2');
      expect(msgs[1].ciphertext).toBe('m3');
    });

    it('throws for non-existent channel', () => {
      expect(() => dm.getMessages('nonexistent')).toThrow('not found');
    });

    it('returns decrypted content', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      dm.sendMessage({ channelId: channel.id, senderId: 'a1', content: 'secret msg' });
      const msgs = dm.getMessages(channel.id);
      expect(msgs[0].ciphertext).toBe('secret msg');
      expect(msgs[0].iv).toBe('***');
    });
  });

  describe('getMessage', () => {
    it('returns a single message with decrypted content', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      const sent = dm.sendMessage({ channelId: channel.id, senderId: 'a1', content: 'single' });
      const retrieved = dm.getMessage(sent.id);
      expect(retrieved).not.toBeNull();
      expect(retrieved!.ciphertext).toBe('single');
    });

    it('returns null for non-existent message', () => {
      expect(dm.getMessage('nonexistent')).toBeNull();
    });
  });

  describe('delivery status', () => {
    it('marks message as delivered', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      const msg = dm.sendMessage({ channelId: channel.id, senderId: 'a1', content: 'hi' });
      const ok = dm.markDelivered(msg.id);
      expect(ok).toBe(true);
      const retrieved = dm.getMessage(msg.id);
      expect(retrieved!.status).toBe('delivered');
      expect(retrieved!.deliveredAt).toBeTruthy();
    });

    it('fails to deliver already-delivered message', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      const msg = dm.sendMessage({ channelId: channel.id, senderId: 'a1', content: 'hi' });
      dm.markDelivered(msg.id);
      expect(dm.markDelivered(msg.id)).toBe(false);
    });

    it('marks message as read', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      const msg = dm.sendMessage({ channelId: channel.id, senderId: 'a1', content: 'hi' });
      const ok = dm.markRead(msg.id);
      expect(ok).toBe(true);
      const retrieved = dm.getMessage(msg.id);
      expect(retrieved!.status).toBe('read');
      expect(retrieved!.readAt).toBeTruthy();
      expect(retrieved!.deliveredAt).toBeTruthy();
    });

    it('fails to mark failed message as read', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      const msg = dm.sendMessage({ channelId: channel.id, senderId: 'a1', content: 'hi' });
      dm.markFailed(msg.id, 'timeout');
      expect(dm.markRead(msg.id)).toBe(false);
    });

    it('marks message as failed with reason', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      const msg = dm.sendMessage({ channelId: channel.id, senderId: 'a1', content: 'hi' });
      const ok = dm.markFailed(msg.id, 'delivery_timeout');
      expect(ok).toBe(true);
      const retrieved = dm.getMessage(msg.id);
      expect(retrieved!.status).toBe('failed');
      expect(retrieved!.failedReason).toBe('delivery_timeout');
    });

    it('returns false for non-existent message status updates', () => {
      expect(dm.markDelivered('nonexistent')).toBe(false);
      expect(dm.markRead('nonexistent')).toBe(false);
      expect(dm.markFailed('nonexistent', 'err')).toBe(false);
    });
  });

  // ─── Agent Channels ──────────────────────────────────────────────

  describe('getAgentChannels', () => {
    it('returns all channels for an agent', () => {
      dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.createChannel({ agentA: 'a1', agentB: 'a3' });
      const channels = dm.getAgentChannels('a1');
      expect(channels.length).toBe(2);
    });

    it('returns empty for agent with no channels', () => {
      expect(dm.getAgentChannels('lonely')).toEqual([]);
    });

    it('excludes expired channels', () => {
      const expired = new AkariDm({ channelTtlMs: 0, cleanupIntervalMs: 1000000 });
      expired.createChannel({ agentA: 'a1', agentB: 'a2' });
      expect(expired.getAgentChannels('a1').length).toBe(0);
    });
  });

  // ─── Management ──────────────────────────────────────────────────

  describe('deleteChannel', () => {
    it('deletes a channel and all its data', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      dm.sendMessage({ channelId: channel.id, senderId: 'a1', content: 'bye' });
      const ok = dm.deleteChannel(channel.id);
      expect(ok).toBe(true);
      expect(dm.getChannel(channel.id)).toBeNull();
      expect(dm.getAgentChannels('a1')).toHaveLength(0);
      expect(dm.listChannels()).toHaveLength(0);
    });

    it('returns false for non-existent channel', () => {
      expect(dm.deleteChannel('nonexistent')).toBe(false);
    });
  });

  describe('clear', () => {
    it('clears all channels and messages', () => {
      dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.createChannel({ agentA: 'a3', agentB: 'a4' });
      dm.clear();
      expect(dm.listChannels().length).toBe(0);
      const stats = dm.getStats();
      expect(stats.channels).toBe(0);
      expect(stats.totalMessages).toBe(0);
    });
  });

  describe('clearAgent', () => {
    it('clears all channels for an agent', () => {
      dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.createChannel({ agentA: 'a1', agentB: 'a3' });
      dm.createChannel({ agentA: 'a4', agentB: 'a5' });
      const result = dm.clearAgent('a1');
      expect(result.channels).toBe(2);
      expect(dm.getAgentChannels('a1')).toHaveLength(0);
      expect(dm.listChannels().length).toBe(1);
    });
  });

  describe('evictExpired', () => {
    it('removes expired channels', () => {
      const expired = new AkariDm({ channelTtlMs: 0, cleanupIntervalMs: 1000000 });
      expired.createChannel({ agentA: 'a1', agentB: 'a2' });
      const count = expired.evictExpired();
      expect(count).toBeGreaterThanOrEqual(1);
    });
  });

  // ─── Config ──────────────────────────────────────────────────────

  describe('config', () => {
    it('returns default config', () => {
      const config = dm.getConfig();
      expect(config.maxChannels).toBe(1000);
      expect(config.maxMessagesPerChannel).toBe(10000);
    });

    it('updates config', () => {
      dm.updateConfig({ maxChannels: 500 });
      expect(dm.getConfig().maxChannels).toBe(500);
    });
  });

  // ─── Stats & Health ──────────────────────────────────────────────

  describe('getStats', () => {
    it('returns zero stats for empty engine', () => {
      const stats = dm.getStats();
      expect(stats.channels).toBe(0);
      expect(stats.activeChannels).toBe(0);
      expect(stats.totalMessages).toBe(0);
      expect(stats.totalKeys).toBe(0);
    });

    it('reflects active data', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      dm.sendMessage({ channelId: channel.id, senderId: 'a1', content: 't' });
      const stats = dm.getStats();
      expect(stats.channels).toBe(1);
      expect(stats.activeChannels).toBe(1);
      expect(stats.totalMessages).toBe(1);
      expect(stats.totalKeys).toBe(1);
      expect(stats.activeKeys).toBe(1);
    });

    it('shows channels by agent', () => {
      dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.createChannel({ agentA: 'a1', agentB: 'a3' });
      const stats = dm.getStats();
      expect(stats.channelsByAgent['a1']).toBe(2);
      expect(stats.channelsByAgent['a2']).toBe(1);
    });
  });

  describe('getHealth', () => {
    it('returns healthy for empty engine', () => {
      const health = dm.getHealth();
      expect(health.status).toBe('healthy');
    });

    it('returns status based on delivery rate', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      const msg = dm.sendMessage({ channelId: channel.id, senderId: 'a1', content: 't' });
      dm.markDelivered(msg.id);
      const health = dm.getHealth();
      expect(health.status).toBe('healthy');
      expect(health.deliveryRate).toBeGreaterThan(0);
    });
  });

  // ─── Lifecycle ───────────────────────────────────────────────────

  describe('lifecycle', () => {
    it('start and stop timers', () => {
      dm.start();
      dm.stop();
      expect(dm.getHealth()).toBeTruthy();
    });

    it('getId returns a unique ID', () => {
      expect(dm.getId()).toBeTruthy();
      const dm2 = createEngine();
      expect(dm.getId()).not.toBe(dm2.getId());
    });
  });

  // ─── Export / Import ─────────────────────────────────────────────

  describe('export/import', () => {
    it('exports and imports data', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      dm.sendMessage({ channelId: channel.id, senderId: 'a1', content: 'persist' });
      dm.rotateKey(channel.id);

      const exported = dm.exportData();
      const fresh = createEngine();
      const count = fresh.importData(exported);

      expect(count).toBeGreaterThan(0);
      expect(fresh.listChannels().length).toBe(1);
    });

    it('skips duplicate imports', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      const exported = dm.exportData();
      dm.importData(exported);
      const count = dm.importData(exported);
      expect(count).toBe(0);
    });
  });

  // ─── Edge Cases ──────────────────────────────────────────────────

  describe('edge cases', () => {
    it('allows same agent in different channels with different partners', () => {
      dm.createChannel({ agentA: 'hub', agentB: 'spoke1' });
      dm.createChannel({ agentA: 'hub', agentB: 'spoke2' });
      dm.createChannel({ agentA: 'hub', agentB: 'spoke3' });
      expect(dm.listChannels().length).toBe(3);
      expect(dm.getAgentChannels('hub').length).toBe(3);
    });

    it('handles messages with special characters', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      const special = 'hello 你好 👋 {"json": true} <script>alert(1)</script>';
      dm.sendMessage({ channelId: channel.id, senderId: 'a1', content: special });
      const msgs = dm.getMessages(channel.id);
      expect(msgs[0].ciphertext).toBe(special);
    });

    it('tracks messageCount correctly across send and close', () => {
      const { channel } = dm.createChannel({ agentA: 'a1', agentB: 'a2' });
      dm.establishChannel(channel.id);
      dm.sendMessage({ channelId: channel.id, senderId: 'a1', content: 'm1' });
      dm.sendMessage({ channelId: channel.id, senderId: 'a2', content: 'm2' });
      const c = dm.getChannel(channel.id);
      expect(c!.messageCount).toBe(2);
      dm.closeChannel(channel.id);
      dm.sendMessage({ channelId: channel.id, senderId: 'a1', content: 'm3', messageType: 'system' });
      const c2 = dm.getChannel(channel.id);
      expect(c2!.messageCount).toBe(3);
    });

    it('updateConfig merges partially', () => {
      const config = dm.updateConfig({ maxChannels: 200 });
      expect(config.maxChannels).toBe(200);
      expect(config.maxMessagesPerChannel).toBe(10000);
    });
  });
});
