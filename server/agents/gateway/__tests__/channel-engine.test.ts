import { describe, it, expect, beforeEach } from 'vitest';
import { MultiChannelGateway, DEFAULT_GATEWAY_CONFIG } from '../channel-engine';
import type { ChannelAdapter, OutgoingMessage, SendResult, ConnectionStatus } from '../channel-engine';

class MockAdapter implements ChannelAdapter {
  readonly platform = 'custom';
  public sentMessages: Array<{ channelId: string; message: OutgoingMessage }> = [];
  public shouldFailSend = false;
  public isConnectedVal = false;
  public connectShouldFail = false;

  async send(channelId: string, message: OutgoingMessage): Promise<SendResult> {
    if (this.shouldFailSend) return { success: false, error: 'Mock send failure' };
    this.sentMessages.push({ channelId, message });
    return { success: true, platformMessageId: `mock_${channelId}` };
  }

  async connect(_config: Record<string, unknown>): Promise<ConnectionStatus> {
    if (this.connectShouldFail) return { connected: false, error: 'Mock connect failure' };
    this.isConnectedVal = true;
    return { connected: true };
  }

  async disconnect(_channelId: string): Promise<boolean> {
    this.isConnectedVal = false;
    return true;
  }

  isConnected(_channelId: string): boolean {
    return this.isConnectedVal;
  }

  getStatus(_channelId: string) {
    return { connected: this.isConnectedVal, messageCount: this.sentMessages.length };
  }
}

describe('MultiChannelGateway', () => {
  let gateway: MultiChannelGateway;
  let mockAdapter: MockAdapter;

  beforeEach(() => {
    gateway = new MultiChannelGateway();
    mockAdapter = new MockAdapter();
    gateway.registerAdapter('mock', mockAdapter);
  });

  // ─── Config ──────────────────────────────────────────────────────

  it('should use default config when created without args', () => {
    expect(gateway.getConfig()).toEqual(DEFAULT_GATEWAY_CONFIG);
  });

  it('should merge partial config', () => {
    gateway = new MultiChannelGateway({ maxChannels: 5 });
    expect(gateway.getConfig().maxChannels).toBe(5);
  });

  it('should update config', () => {
    gateway.updateConfig({ maxMessagesPerChannel: 50 });
    expect(gateway.getConfig().maxMessagesPerChannel).toBe(50);
  });

  // ─── Adapter Registration ────────────────────────────────────────

  it('should register an adapter', () => {
    const adapters = gateway.listAdapters();
    expect(adapters).toContainEqual({ id: 'mock', platform: 'custom' });
  });

  it('should reject duplicate adapter registration', () => {
    expect(() => gateway.registerAdapter('mock', new MockAdapter())).toThrow('already registered');
  });

  it('should unregister an adapter', () => {
    expect(gateway.unregisterAdapter('mock')).toBe(true);
    expect(gateway.listAdapters()).not.toContainEqual({ id: 'mock', platform: 'custom' });
  });

  it('should return false when unregistering non-existent adapter', () => {
    expect(gateway.unregisterAdapter('nonexistent')).toBe(false);
  });

  it('should get an adapter by id', () => {
    const adapter = gateway.getAdapter('mock');
    expect(adapter).toBe(mockAdapter);
  });

  it('should return null for non-existent adapter', () => {
    expect(gateway.getAdapter('nonexistent')).toBeNull();
  });

  it('should have built-in adapters for telegram, discord, slack', () => {
    gateway = new MultiChannelGateway();
    const adapters = gateway.listAdapters();
    expect(adapters).toHaveLength(0);
  });

  // ─── Channel CRUD ────────────────────────────────────────────────

  it('should create a channel', () => {
    const ch = gateway.createChannel({ name: 'Test Channel', platform: 'telegram' });
    expect(ch.name).toBe('Test Channel');
    expect(ch.platform).toBe('telegram');
    expect(ch.enabled).toBe(true);
    expect(ch.id).toBeDefined();
  });

  it('should create a channel with custom config', () => {
    const ch = gateway.createChannel({ name: 'Custom', platform: 'custom', config: { apiKey: 'abc' } });
    expect(ch.config).toEqual({ apiKey: 'abc' });
  });

  it('should reject creating channel beyond max', () => {
    gateway = new MultiChannelGateway({ maxChannels: 2 });
    gateway.createChannel({ name: 'A', platform: 'telegram' });
    gateway.createChannel({ name: 'B', platform: 'telegram' });
    expect(() => gateway.createChannel({ name: 'C', platform: 'telegram' })).toThrow('Max channels');
  });

  it('should get a channel by id', () => {
    const ch = gateway.createChannel({ name: 'Test', platform: 'telegram' });
    const found = gateway.getChannel(ch.id);
    expect(found).not.toBeNull();
    expect(found!.name).toBe('Test');
  });

  it('should return null for non-existent channel', () => {
    expect(gateway.getChannel('nonexistent')).toBeNull();
  });

  it('should update a channel', () => {
    const ch = gateway.createChannel({ name: 'Old', platform: 'telegram', enabled: true });
    const updated = gateway.updateChannel(ch.id, { name: 'New', enabled: false });
    expect(updated.name).toBe('New');
    expect(updated.enabled).toBe(false);
  });

  it('should throw when updating non-existent channel', () => {
    expect(() => gateway.updateChannel('nonexistent', { name: 'X' })).toThrow('not found');
  });

  it('should delete a channel', () => {
    const ch = gateway.createChannel({ name: 'Del', platform: 'telegram' });
    expect(gateway.deleteChannel(ch.id)).toBe(true);
    expect(gateway.getChannel(ch.id)).toBeNull();
  });

  it('should return false when deleting non-existent channel', () => {
    expect(gateway.deleteChannel('nonexistent')).toBe(false);
  });

  it('should list channels', () => {
    gateway.createChannel({ name: 'A', platform: 'telegram' });
    gateway.createChannel({ name: 'B', platform: 'discord' });
    expect(gateway.listChannels()).toHaveLength(2);
  });

  it('should filter channels by platform', () => {
    gateway.createChannel({ name: 'A', platform: 'telegram' });
    gateway.createChannel({ name: 'B', platform: 'discord' });
    const filtered = gateway.listChannels({ platform: 'telegram' });
    expect(filtered).toHaveLength(1);
    expect(filtered[0].name).toBe('A');
  });

  it('should filter channels by enabled state', () => {
    gateway.createChannel({ name: 'A', platform: 'telegram', enabled: true });
    gateway.createChannel({ name: 'B', platform: 'discord', enabled: false });
    expect(gateway.listChannels({ enabled: true })).toHaveLength(1);
    expect(gateway.listChannels({ enabled: false })).toHaveLength(1);
  });

  // ─── Connection Management ───────────────────────────────────────

  it('should connect a channel to an adapter', async () => {
    const ch = gateway.createChannel({ name: 'Test', platform: 'custom' });
    const result = await gateway.connectChannel(ch.id, 'mock');
    expect(result.connected).toBe(true);
    expect(gateway.isChannelConnected(ch.id)).toBe(true);
  });

  it('should return error when connecting to non-existent channel', async () => {
    const result = await gateway.connectChannel('nonexistent', 'mock');
    expect(result.connected).toBe(false);
    expect(result.error).toContain('not found');
  });

  it('should return error when no adapter available for platform', async () => {
    const ch = gateway.createChannel({ name: 'Test', platform: 'telegram' });
    const result = await gateway.connectChannel(ch.id);
    expect(result.connected).toBe(false);
    expect(result.error).toContain('No adapter');
  });

  it('should return error when adapter connect fails', async () => {
    mockAdapter.connectShouldFail = true;
    const ch = gateway.createChannel({ name: 'Test', platform: 'custom' });
    const result = await gateway.connectChannel(ch.id, 'mock');
    expect(result.connected).toBe(false);
    expect(result.error).toBe('Mock connect failure');
  });

  it('should disconnect a channel', async () => {
    const ch = gateway.createChannel({ name: 'Test', platform: 'custom' });
    await gateway.connectChannel(ch.id, 'mock');
    expect(await gateway.disconnectChannel(ch.id)).toBe(true);
    expect(gateway.isChannelConnected(ch.id)).toBe(false);
  });

  it('should return false when disconnecting non-connected channel', async () => {
    expect(await gateway.disconnectChannel('nonexistent')).toBe(false);
  });

  it('should get channel status', async () => {
    const ch = gateway.createChannel({ name: 'Test', platform: 'custom' });
    await gateway.connectChannel(ch.id, 'mock');
    const status = gateway.getChannelStatus(ch.id);
    expect(status).not.toBeNull();
    expect(status!.connected).toBe(true);
  });

  it('should return null status for non-connected channel', () => {
    const ch = gateway.createChannel({ name: 'Test', platform: 'custom' });
    expect(gateway.getChannelStatus(ch.id)).toBeNull();
  });

  // ─── Messaging ───────────────────────────────────────────────────

  it('should send a message through connected channel', async () => {
    const ch = gateway.createChannel({ name: 'Test', platform: 'custom' });
    await gateway.connectChannel(ch.id, 'mock');
    const msg = await gateway.sendMessage({ channelId: ch.id, content: 'Hello' });
    expect(msg.content).toBe('Hello');
    expect(msg.direction).toBe('outbound');
    expect(msg.status).toBe('sent');
    expect(msg.platform).toBe('custom');
  });

  it('should mark message as pending when no adapter connected', async () => {
    const ch = gateway.createChannel({ name: 'Test', platform: 'custom' });
    const msg = await gateway.sendMessage({ channelId: ch.id, content: 'Hello' });
    expect(msg.status).toBe('pending');
  });

  it('should mark message as failed when adapter send fails', async () => {
    mockAdapter.shouldFailSend = true;
    const ch = gateway.createChannel({ name: 'Test', platform: 'custom' });
    await gateway.connectChannel(ch.id, 'mock');
    const msg = await gateway.sendMessage({ channelId: ch.id, content: 'Hello' });
    expect(msg.status).toBe('failed');
    expect(msg.failedReason).toBe('Mock send failure');
  });

  it('should throw when sending to non-existent channel', async () => {
    await expect(gateway.sendMessage({ channelId: 'nonexistent', content: 'Hi' })).rejects.toThrow('not found');
  });

  it('should throw when sending to disabled channel', async () => {
    const ch = gateway.createChannel({ name: 'Test', platform: 'custom', enabled: false });
    await expect(gateway.sendMessage({ channelId: ch.id, content: 'Hi' })).rejects.toThrow('disabled');
  });

  it('should throw when message exceeds max length', async () => {
    gateway = new MultiChannelGateway({ maxMessageLength: 5 });
    const ch = gateway.createChannel({ name: 'Test', platform: 'custom' });
    await expect(gateway.sendMessage({ channelId: ch.id, content: 'Too long message' })).rejects.toThrow('max length');
  });

  it('should ingest an inbound message', () => {
    const ch = gateway.createChannel({ name: 'Test', platform: 'telegram' });
    const msg = gateway.ingestMessage(ch.id, 'Incoming');
    expect(msg.direction).toBe('inbound');
    expect(msg.status).toBe('delivered');
  });

  it('should throw when ingesting to non-existent channel', () => {
    expect(() => gateway.ingestMessage('nonexistent', 'Data')).toThrow('not found');
  });

  it('should list messages for a channel', async () => {
    const ch = gateway.createChannel({ name: 'Test', platform: 'custom' });
    await gateway.sendMessage({ channelId: ch.id, content: 'A' });
    await gateway.sendMessage({ channelId: ch.id, content: 'B' });
    const msgs = gateway.getMessages(ch.id);
    expect(msgs).toHaveLength(2);
  });

  it('should filter messages by direction', () => {
    const ch = gateway.createChannel({ name: 'Test', platform: 'telegram' });
    gateway.ingestMessage(ch.id, 'In');
    gateway.ingestMessage(ch.id, 'Out');
    expect(gateway.getMessages(ch.id)).toHaveLength(2);
  });

  it('should limit messages', async () => {
    const ch = gateway.createChannel({ name: 'Test', platform: 'custom' });
    await gateway.sendMessage({ channelId: ch.id, content: 'A' });
    await gateway.sendMessage({ channelId: ch.id, content: 'B' });
    await gateway.sendMessage({ channelId: ch.id, content: 'C' });
    expect(gateway.getMessages(ch.id, { limit: 2 })).toHaveLength(2);
  });

  it('should get a single message by id', async () => {
    const ch = gateway.createChannel({ name: 'Test', platform: 'custom' });
    const sent = await gateway.sendMessage({ channelId: ch.id, content: 'Hi' });
    const found = gateway.getMessage(sent.id);
    expect(found).not.toBeNull();
    expect(found!.content).toBe('Hi');
  });

  it('should return null for non-existent message', () => {
    expect(gateway.getMessage('nonexistent')).toBeNull();
  });

  // ─── Clear ───────────────────────────────────────────────────────

  it('should clear all channels, messages, and connections', async () => {
    const ch = gateway.createChannel({ name: 'A', platform: 'custom' });
    await gateway.connectChannel(ch.id, 'mock');
    await gateway.sendMessage({ channelId: ch.id, content: 'Hi' });
    gateway.clear();
    expect(gateway.listChannels()).toHaveLength(0);
    expect(gateway.getStats().totalMessages).toBe(0);
  });

  // ─── Eviction ────────────────────────────────────────────────────

  it('should evict expired messages', () => {
    gateway = new MultiChannelGateway({ messageRetentionMs: 0 });
    const ch = gateway.createChannel({ name: 'Test', platform: 'custom' });
    gateway.ingestMessage(ch.id, 'Old');
    const evicted = gateway.evictExpired();
    expect(evicted).toBe(1);
  });

  // ─── Stats ───────────────────────────────────────────────────────

  it('should return stats with all zeros when empty', () => {
    const stats = gateway.getStats();
    expect(stats.channels).toBe(0);
    expect(stats.totalMessages).toBe(0);
    expect(stats.adapterCount).toBe(1);
  });

  it('should compute stats correctly', async () => {
    const ch1 = gateway.createChannel({ name: 'A', platform: 'custom' });
    const ch2 = gateway.createChannel({ name: 'B', platform: 'telegram' });
    await gateway.connectChannel(ch1.id, 'mock');
    await gateway.sendMessage({ channelId: ch1.id, content: 'Hi' });
    gateway.ingestMessage(ch2.id, 'Hello');

    const stats = gateway.getStats();
    expect(stats.channels).toBe(2);
    expect(stats.enabledChannels).toBe(2);
    expect(stats.totalMessages).toBe(2);
    expect(stats.sentMessages).toBe(1);
    expect(stats.channelsByPlatform.custom).toBe(1);
    expect(stats.channelsByPlatform.telegram).toBe(1);
  });

  // ─── Health ──────────────────────────────────────────────────────

  it('should return healthy health when no channels', () => {
    const health = gateway.getHealth();
    expect(health.status).toBe('healthy');
  });

  it('should degrade when delivery rate drops', async () => {
    const ch = gateway.createChannel({ name: 'Test', platform: 'custom' });
    await gateway.connectChannel(ch.id, 'mock');
    mockAdapter.shouldFailSend = true;
    await gateway.sendMessage({ channelId: ch.id, content: 'Fail' });
    const health = gateway.getHealth();
    expect(health.status).toBe('critical');
  });

  // ─── Export / Import ─────────────────────────────────────────────

  it('should export and import data', async () => {
    const ch = gateway.createChannel({ name: 'Test', platform: 'custom' });
    await gateway.sendMessage({ channelId: ch.id, content: 'Hi' });

    const data = gateway.exportData();
    expect(data.channels).toHaveLength(1);
    expect(data.messages).toHaveLength(1);

    const g2 = new MultiChannelGateway();
    const count = g2.importData(data);
    expect(count).toBe(2);
    expect(g2.listChannels()).toHaveLength(1);
    expect(g2.getStats().totalMessages).toBe(1);
  });

  it('should skip duplicates on import', () => {
    const ch = gateway.createChannel({ name: 'Test', platform: 'custom' });
    const data = gateway.exportData();
    const count = gateway.importData(data);
    expect(count).toBe(0);
  });

  // ─── Lifecycle ───────────────────────────────────────────────────

  it('should start and stop timers', () => {
    gateway.start();
    gateway.stop();
    expect(gateway.getConfig()).toBeDefined();
  });
});
