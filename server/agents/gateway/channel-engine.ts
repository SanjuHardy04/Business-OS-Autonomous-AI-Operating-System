import { randomUUID } from 'crypto';
import { z } from 'zod';

// ─── Channel Adapter Interface ──────────────────────────────────

export interface ChannelAdapter {
  readonly platform: string;
  send(channelId: string, message: OutgoingMessage): Promise<SendResult>;
  connect?(config: Record<string, unknown>): Promise<ConnectionStatus>;
  disconnect?(channelId: string): Promise<boolean>;
  isConnected?(channelId: string): boolean;
  getStatus?(channelId: string): ChannelStatusDetail;
}

export interface OutgoingMessage {
  content: string;
  contentType?: 'text' | 'markdown' | 'html';
  attachments?: Array<{ type: string; url: string; name?: string }>;
  metadata?: Record<string, unknown>;
}

export interface SendResult {
  success: boolean;
  platformMessageId?: string;
  error?: string;
}

export interface ConnectionStatus {
  connected: boolean;
  error?: string;
}

export interface ChannelStatusDetail {
  connected: boolean;
  connectedSince?: string;
  messageCount: number;
  lastError?: string;
  lastActivityAt?: string;
}

// ─── Types (Zod) ────────────────────────────────────────────────

export const PlatformSchema = z.enum(['telegram', 'discord', 'slack', 'custom']);
export type Platform = z.infer<typeof PlatformSchema>;

export const ChannelConfigSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  platform: PlatformSchema,
  enabled: z.boolean().default(true),
  config: z.record(z.string(), z.unknown()).default({}),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ChannelConfig = z.infer<typeof ChannelConfigSchema>;

export const ChannelMessageSchema = z.object({
  id: z.string().min(1),
  channelId: z.string().min(1),
  direction: z.enum(['inbound', 'outbound']),
  platform: PlatformSchema,
  content: z.string().min(1),
  contentType: z.enum(['text', 'markdown', 'html']).default('text'),
  platformMessageId: z.string().nullable().default(null),
  status: z.enum(['pending', 'sent', 'delivered', 'failed']).default('pending'),
  createdAt: z.string(),
  sentAt: z.string().nullable().default(null),
  failedReason: z.string().nullable().default(null),
  metadata: z.record(z.string(), z.unknown()).nullable().default(null),
});
export type ChannelMessage = z.infer<typeof ChannelMessageSchema>;

export const MultiChannelGatewayConfigSchema = z.object({
  maxChannels: z.number().int().positive().default(100),
  maxMessagesPerChannel: z.number().int().positive().default(10000),
  messageRetentionMs: z.number().int().nonnegative().default(86400000 * 7),
  reconnectIntervalMs: z.number().int().nonnegative().default(30000),
  cleanupIntervalMs: z.number().int().nonnegative().default(60000),
  maxMessageLength: z.number().int().positive().default(65536),
});
export type MultiChannelGatewayConfig = z.infer<typeof MultiChannelGatewayConfigSchema>;

const _CreateChannelInputSchema = z.object({
  name: z.string().min(1),
  platform: PlatformSchema,
  enabled: z.boolean().optional().default(true),
  config: z.record(z.string(), z.unknown()).optional().default({}),
});
export const CreateChannelInputSchema = _CreateChannelInputSchema;
export type CreateChannelInput = z.input<typeof _CreateChannelInputSchema>;

const _UpdateChannelInputSchema = z.object({
  name: z.string().min(1).optional(),
  enabled: z.boolean().optional(),
  config: z.record(z.string(), z.unknown()).optional(),
});
export const UpdateChannelInputSchema = _UpdateChannelInputSchema;
export type UpdateChannelInput = z.input<typeof _UpdateChannelInputSchema>;

const _SendChannelMessageSchema = z.object({
  channelId: z.string().min(1),
  content: z.string().min(1),
  contentType: z.enum(['text', 'markdown', 'html']).optional().default('text'),
  metadata: z.record(z.string(), z.unknown()).nullable().optional().default(null),
});
export const SendChannelMessageSchema = _SendChannelMessageSchema;
export type SendChannelMessageInput = z.input<typeof _SendChannelMessageSchema>;

// ─── Stats & Health ─────────────────────────────────────────────

export const GatewayStatsSchema = z.object({
  channels: z.number().int().nonnegative(),
  enabledChannels: z.number().int().nonnegative(),
  connectedChannels: z.number().int().nonnegative(),
  totalMessages: z.number().int().nonnegative(),
  sentMessages: z.number().int().nonnegative(),
  failedMessages: z.number().int().nonnegative(),
  messagesByChannel: z.record(z.string(), z.number().int().nonnegative()),
  channelsByPlatform: z.record(z.string(), z.number().int().nonnegative()),
  connectedAdapters: z.number().int().nonnegative(),
  adapterCount: z.number().int().nonnegative(),
});
export type GatewayStats = z.infer<typeof GatewayStatsSchema>;

export const GatewayHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'critical']),
  channels: z.number().int().nonnegative(),
  enabledChannels: z.number().int().nonnegative(),
  connectedChannels: z.number().int().nonnegative(),
  totalMessages: z.number().int().nonnegative(),
  deliveryRate: z.number().min(0).max(1),
  adaptersReady: z.number().int().nonnegative(),
  adaptersTotal: z.number().int().nonnegative(),
});
export type GatewayHealth = z.infer<typeof GatewayHealthSchema>;

// ─── Default Config ─────────────────────────────────────────────

export const DEFAULT_GATEWAY_CONFIG: MultiChannelGatewayConfig = {
  maxChannels: 100,
  maxMessagesPerChannel: 10000,
  messageRetentionMs: 86400000 * 7,
  reconnectIntervalMs: 30000,
  cleanupIntervalMs: 60000,
  maxMessageLength: 65536,
};

// ─── Platform Adapters ──────────────────────────────────────────

class TelegramAdapter implements ChannelAdapter {
  readonly platform = 'telegram';
  private connections = new Map<string, { connected: boolean; connectedSince?: string; messageCount: number; lastError?: string; lastActivityAt?: string }>();

  async send(channelId: string, message: OutgoingMessage): Promise<SendResult> {
    const conn = this.connections.get(channelId);
    if (!conn?.connected) return { success: false, error: `Telegram channel "${channelId}" not connected` };
    conn.messageCount++;
    conn.lastActivityAt = new Date().toISOString();
    return { success: true, platformMessageId: `tg_${Date.now().toString(36)}` };
  }

  async connect(config: Record<string, unknown>): Promise<ConnectionStatus> {
    const botToken = config.botToken as string;
    if (!botToken) return { connected: false, error: 'Missing botToken' };
    const channelId = (config.channelId as string) || 'default';
    this.connections.set(channelId, { connected: true, connectedSince: new Date().toISOString(), messageCount: 0 });
    return { connected: true };
  }

  async disconnect(channelId: string): Promise<boolean> {
    return this.connections.delete(channelId);
  }

  isConnected(channelId: string): boolean {
    return this.connections.get(channelId)?.connected ?? false;
  }

  getStatus(channelId: string): ChannelStatusDetail {
    const c = this.connections.get(channelId);
    return c
      ? { connected: c.connected, connectedSince: c.connectedSince, messageCount: c.messageCount, lastError: c.lastError, lastActivityAt: c.lastActivityAt }
      : { connected: false, messageCount: 0 };
  }
}

class DiscordAdapter implements ChannelAdapter {
  readonly platform = 'discord';
  private connections = new Map<string, { connected: boolean; connectedSince?: string; messageCount: number; lastError?: string; lastActivityAt?: string }>();

  async send(channelId: string, message: OutgoingMessage): Promise<SendResult> {
    const conn = this.connections.get(channelId);
    if (!conn?.connected) return { success: false, error: `Discord channel "${channelId}" not connected` };
    conn.messageCount++;
    conn.lastActivityAt = new Date().toISOString();
    return { success: true, platformMessageId: `dc_${randomUUID().slice(0, 8)}` };
  }

  async connect(config: Record<string, unknown>): Promise<ConnectionStatus> {
    const webhookUrl = config.webhookUrl as string;
    if (!webhookUrl) return { connected: false, error: 'Missing webhookUrl' };
    const channelId = (config.channelId as string) || 'default';
    this.connections.set(channelId, { connected: true, connectedSince: new Date().toISOString(), messageCount: 0 });
    return { connected: true };
  }

  async disconnect(channelId: string): Promise<boolean> {
    return this.connections.delete(channelId);
  }

  isConnected(channelId: string): boolean {
    return this.connections.get(channelId)?.connected ?? false;
  }

  getStatus(channelId: string): ChannelStatusDetail {
    const c = this.connections.get(channelId);
    return c
      ? { connected: c.connected, connectedSince: c.connectedSince, messageCount: c.messageCount, lastError: c.lastError, lastActivityAt: c.lastActivityAt }
      : { connected: false, messageCount: 0 };
  }
}

class SlackAdapter implements ChannelAdapter {
  readonly platform = 'slack';
  private connections = new Map<string, { connected: boolean; connectedSince?: string; messageCount: number; lastError?: string; lastActivityAt?: string }>();

  async send(channelId: string, message: OutgoingMessage): Promise<SendResult> {
    const conn = this.connections.get(channelId);
    if (!conn?.connected) return { success: false, error: `Slack channel "${channelId}" not connected` };
    conn.messageCount++;
    conn.lastActivityAt = new Date().toISOString();
    return { success: true, platformMessageId: `sl_${randomUUID().slice(0, 8)}` };
  }

  async connect(config: Record<string, unknown>): Promise<ConnectionStatus> {
    const token = config.token as string;
    if (!token) return { connected: false, error: 'Missing token' };
    const channelId = (config.channelId as string) || 'default';
    this.connections.set(channelId, { connected: true, connectedSince: new Date().toISOString(), messageCount: 0 });
    return { connected: true };
  }

  async disconnect(channelId: string): Promise<boolean> {
    return this.connections.delete(channelId);
  }

  isConnected(channelId: string): boolean {
    return this.connections.get(channelId)?.connected ?? false;
  }

  getStatus(channelId: string): ChannelStatusDetail {
    const c = this.connections.get(channelId);
    return c
      ? { connected: c.connected, connectedSince: c.connectedSince, messageCount: c.messageCount, lastError: c.lastError, lastActivityAt: c.lastActivityAt }
      : { connected: false, messageCount: 0 };
  }
}

// ─── Engine ─────────────────────────────────────────────────────

export class MultiChannelGateway {
  private channels = new Map<string, ChannelConfig>();
  private messages = new Map<string, ChannelMessage>();
  private channelMessages = new Map<string, Set<string>>();
  private adapters = new Map<string, ChannelAdapter>();
  private adapterConnections = new Map<string, Set<string>>();
  private channelAdapters = new Map<string, string>();
  private config: MultiChannelGatewayConfig;
  private cleanupTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setInterval> | null = null;
  private readonly id: string;

  constructor(config?: Partial<MultiChannelGatewayConfig>) {
    this.id = randomUUID();
    this.config = MultiChannelGatewayConfigSchema.parse(config ?? {});
  }

  getConfig(): MultiChannelGatewayConfig {
    return { ...this.config };
  }

  updateConfig(partial: Partial<MultiChannelGatewayConfig>): MultiChannelGatewayConfig {
    this.config = MultiChannelGatewayConfigSchema.parse({ ...this.config, ...partial });
    return this.getConfig();
  }

  getId(): string {
    return this.id;
  }

  private now(): string {
    return new Date().toISOString();
  }

  private nowMs(): number {
    return Date.now();
  }

  // ─── Lifecycle ─────────────────────────────────────────────────

  start(): void {
    this.startCleanup();
    this.startReconnect();
  }

  stop(): void {
    this.stopCleanup();
    this.stopReconnect();
  }

  startCleanup(): void {
    if (this.cleanupTimer) return;
    this.cleanupTimer = setInterval(() => this.evictExpired(), this.config.cleanupIntervalMs);
  }

  stopCleanup(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
  }

  startReconnect(): void {
    if (this.reconnectTimer) return;
    this.reconnectTimer = setInterval(() => this.reconnectAll(), this.config.reconnectIntervalMs);
  }

  stopReconnect(): void {
    if (this.reconnectTimer) {
      clearInterval(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  // ─── Adapter Registration ──────────────────────────────────────

  registerAdapter(id: string, adapter: ChannelAdapter): void {
    if (this.adapters.has(id)) {
      throw new Error(`Adapter "${id}" is already registered`);
    }
    this.adapters.set(id, adapter);
    if (!this.adapterConnections.has(id)) {
      this.adapterConnections.set(id, new Set());
    }
  }

  getAdapter(id: string): ChannelAdapter | null {
    return this.adapters.get(id) ?? null;
  }

  unregisterAdapter(id: string): boolean {
    const adapter = this.adapters.get(id);
    if (!adapter) return false;

    for (const channelId of this.adapterConnections.get(id) || []) {
      this.channelAdapters.delete(channelId);
    }
    this.adapterConnections.delete(id);
    this.adapters.delete(id);
    return true;
  }

  listAdapters(): Array<{ id: string; platform: string }> {
    const result: Array<{ id: string; platform: string }> = [];
    for (const [id, adapter] of this.adapters) {
      result.push({ id, platform: adapter.platform });
    }
    return result;
  }

  // ─── Channel CRUD ──────────────────────────────────────────────

  createChannel(input: CreateChannelInput): ChannelConfig {
    const parsed = _CreateChannelInputSchema.parse(input);

    if (this.channels.size >= this.config.maxChannels) {
      throw new Error(`Max channels reached (${this.config.maxChannels})`);
    }

    const id = randomUUID();
    const now = this.now();
    const channel: ChannelConfig = {
      id, name: parsed.name, platform: parsed.platform,
      enabled: parsed.enabled, config: parsed.config,
      createdAt: now, updatedAt: now,
    };

    this.channels.set(id, channel);
    return channel;
  }

  getChannel(channelId: string): ChannelConfig | null {
    const channel = this.channels.get(channelId);
    if (!channel) return null;
    return { ...channel };
  }

  updateChannel(channelId: string, input: UpdateChannelInput): ChannelConfig {
    const parsed = _UpdateChannelInputSchema.parse(input);
    const channel = this.channels.get(channelId);
    if (!channel) throw new Error(`Channel "${channelId}" not found`);

    if (parsed.name !== undefined) channel.name = parsed.name;
    if (parsed.enabled !== undefined) channel.enabled = parsed.enabled;
    if (parsed.config !== undefined) channel.config = parsed.config;
    channel.updatedAt = this.now();

    return { ...channel };
  }

  deleteChannel(channelId: string): boolean {
    const channel = this.channels.get(channelId);
    if (!channel) return false;

    this.channels.delete(channelId);
    this.channelAdapters.delete(channelId);

    const msgIds = this.channelMessages.get(channelId);
    if (msgIds) {
      for (const mid of msgIds) this.messages.delete(mid);
      this.channelMessages.delete(channelId);
    }

    for (const [, channelIds] of this.adapterConnections) {
      channelIds.delete(channelId);
    }

    return true;
  }

  listChannels(filter?: { platform?: Platform; enabled?: boolean }): ChannelConfig[] {
    const result: ChannelConfig[] = [];
    for (const channel of this.channels.values()) {
      if (filter?.platform && channel.platform !== filter.platform) continue;
      if (filter?.enabled !== undefined && channel.enabled !== filter.enabled) continue;
      result.push({ ...channel });
    }
    return result;
  }

  clear(): void {
    this.channels.clear();
    this.messages.clear();
    this.channelMessages.clear();
    this.channelAdapters.clear();
    for (const [, channelIds] of this.adapterConnections) {
      channelIds.clear();
    }
  }

  // ─── Connection Management ─────────────────────────────────────

  private resolveAdapterKey(adapter: ChannelAdapter): string | undefined {
    for (const [key, a] of this.adapters) {
      if (a === adapter) return key;
    }
    return undefined;
  }

  async connectChannel(channelId: string, adapterId?: string): Promise<ConnectionStatus> {
    const channel = this.channels.get(channelId);
    if (!channel) return { connected: false, error: `Channel "${channelId}" not found` };

    const adapter = adapterId
      ? this.adapters.get(adapterId)
      : this.findAdapterForPlatform(channel.platform);

    if (!adapter) return { connected: false, error: `No adapter available for platform "${channel.platform}"` };
    if (!adapter.connect) return { connected: false, error: `Adapter "${adapter.platform}" does not support connect` };

    const result = await adapter.connect({ ...channel.config, channelId });
    if (result.connected) {
      const resolvedKey = adapterId || this.resolveAdapterKey(adapter);
      if (!resolvedKey) return { connected: false, error: 'Could not resolve adapter key' };
      if (!this.adapterConnections.has(resolvedKey)) {
        this.adapterConnections.set(resolvedKey, new Set());
      }
      this.adapterConnections.get(resolvedKey)!.add(channelId);
      this.channelAdapters.set(channelId, resolvedKey);
    }
    return result;
  }

  async disconnectChannel(channelId: string): Promise<boolean> {
    const adapterKey = this.channelAdapters.get(channelId);
    if (!adapterKey) return false;

    const adapter = this.adapters.get(adapterKey);
    if (!adapter || !adapter.disconnect) return false;

    const result = await adapter.disconnect(channelId);
    if (result) {
      this.adapterConnections.get(adapterKey)?.delete(channelId);
      this.channelAdapters.delete(channelId);
    }
    return result;
  }

  isChannelConnected(channelId: string): boolean {
    const adapterKey = this.channelAdapters.get(channelId);
    if (!adapterKey) return false;
    const adapter = this.adapters.get(adapterKey);
    return adapter?.isConnected?.(channelId) ?? false;
  }

  getChannelStatus(channelId: string): ChannelStatusDetail | null {
    const adapterKey = this.channelAdapters.get(channelId);
    if (!adapterKey) return null;
    const adapter = this.adapters.get(adapterKey);
    if (!adapter?.getStatus) return null;
    return adapter.getStatus(channelId);
  }

  // ─── Messaging ─────────────────────────────────────────────────

  async sendMessage(input: SendChannelMessageInput): Promise<ChannelMessage> {
    const parsed = _SendChannelMessageSchema.parse(input);

    if (parsed.content.length > this.config.maxMessageLength) {
      throw new Error(`Message exceeds max length (${this.config.maxMessageLength})`);
    }

    const channel = this.channels.get(parsed.channelId);
    if (!channel) throw new Error(`Channel "${parsed.channelId}" not found`);
    if (!channel.enabled) throw new Error(`Channel "${parsed.channelId}" is disabled`);

    const adapterId = this.channelAdapters.get(parsed.channelId);
    const adapter = adapterId ? this.adapters.get(adapterId) : null;

    const id = randomUUID();
    const createdAt = this.now();

    let status: ChannelMessage['status'] = 'pending';
    let platformMessageId: string | null = null;
    let failedReason: string | null = null;

    if (adapter) {
      const result = await adapter.send(parsed.channelId, {
        content: parsed.content,
        contentType: parsed.contentType,
        metadata: parsed.metadata ?? undefined,
      });
      if (result.success) {
        status = 'sent';
        platformMessageId = result.platformMessageId ?? null;
      } else {
        status = 'failed';
        failedReason = result.error ?? 'Unknown error';
      }
    }

    const message: ChannelMessage = {
      id, channelId: parsed.channelId,
      direction: 'outbound', platform: channel.platform,
      content: parsed.content, contentType: parsed.contentType,
      platformMessageId, status,
      createdAt, sentAt: status === 'sent' ? createdAt : null,
      failedReason, metadata: parsed.metadata ?? null,
    };

    this.messages.set(id, message);
    if (!this.channelMessages.has(parsed.channelId)) {
      this.channelMessages.set(parsed.channelId, new Set());
    }
    this.channelMessages.get(parsed.channelId)!.add(id);

    const channelMsgs = this.channelMessages.get(parsed.channelId);
    if (channelMsgs && channelMsgs.size > this.config.maxMessagesPerChannel) {
      const sorted = Array.from(channelMsgs)
        .map(mid => ({ id: mid, msg: this.messages.get(mid) }))
        .filter(x => x.msg)
        .sort((a, b) => new Date(a.msg!.createdAt).getTime() - new Date(b.msg!.createdAt).getTime());
      const oldest = sorted[0];
      if (oldest) {
        this.messages.delete(oldest.id);
        channelMsgs.delete(oldest.id);
      }
    }

    return message;
  }

  ingestMessage(channelId: string, content: string, metadata?: Record<string, unknown>): ChannelMessage {
    const channel = this.channels.get(channelId);
    if (!channel) throw new Error(`Channel "${channelId}" not found`);

    const id = randomUUID();
    const createdAt = this.now();
    const message: ChannelMessage = {
      id, channelId,
      direction: 'inbound', platform: channel.platform,
      content, contentType: 'text',
      platformMessageId: null,
      status: 'delivered',
      createdAt, sentAt: createdAt,
      failedReason: null, metadata: metadata ?? null,
    };

    this.messages.set(id, message);
    if (!this.channelMessages.has(channelId)) {
      this.channelMessages.set(channelId, new Set());
    }
    this.channelMessages.get(channelId)!.add(id);

    return message;
  }

  getMessages(channelId: string, filter?: { since?: string; limit?: number; direction?: 'inbound' | 'outbound' }): ChannelMessage[] {
    const channel = this.channels.get(channelId);
    if (!channel) throw new Error(`Channel "${channelId}" not found`);

    const msgIds = this.channelMessages.get(channelId);
    if (!msgIds) return [];

    let msgs: ChannelMessage[] = [];
    for (const mid of msgIds) {
      const msg = this.messages.get(mid);
      if (msg) msgs.push(msg);
    }

    msgs.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    if (filter?.since) msgs = msgs.filter(m => m.createdAt > filter.since!);
    if (filter?.direction) msgs = msgs.filter(m => m.direction === filter.direction);
    if (filter?.limit && filter.limit > 0) msgs = msgs.slice(-filter.limit);

    return msgs.map(m => ({ ...m }));
  }

  getMessage(messageId: string): ChannelMessage | null {
    const msg = this.messages.get(messageId);
    if (!msg) return null;
    return { ...msg };
  }

  private findAdapterForPlatform(platform: Platform): ChannelAdapter | null {
    for (const adapter of this.adapters.values()) {
      if (adapter.platform === platform) return adapter;
    }
    return null;
  }

  private async reconnectAll(): Promise<void> {
    for (const [channelId, adapterId] of this.channelAdapters) {
      const adapter = this.adapters.get(adapterId);
      if (adapter && adapter.isConnected && !adapter.isConnected(channelId)) {
        const channel = this.channels.get(channelId);
        if (channel && adapter.connect) {
          await adapter.connect({ ...channel.config, channelId });
        }
      }
    }
  }

  evictExpired(): number {
    const retentionThreshold = this.nowMs() - this.config.messageRetentionMs;
    let count = 0;

    for (const [mid, msg] of this.messages) {
      if (new Date(msg.createdAt).getTime() <= retentionThreshold) {
        this.messages.delete(mid);
        this.channelMessages.get(msg.channelId)?.delete(mid);
        count++;
      }
    }

    return count;
  }

  // ─── Stats & Health ────────────────────────────────────────────

  getStats(): GatewayStats {
    let enabledChannels = 0;
    let connectedChannels = 0;
    let totalMessages = 0;
    let sentMessages = 0;
    let failedMessages = 0;
    const messagesByChannel: Record<string, number> = {};
    const channelsByPlatform: Record<string, number> = {};

    for (const channel of this.channels.values()) {
      if (channel.enabled) enabledChannels++;
      channelsByPlatform[channel.platform] = (channelsByPlatform[channel.platform] ?? 0) + 1;

      if (this.isChannelConnected(channel.id)) connectedChannels++;

      const msgCount = this.channelMessages.get(channel.id)?.size ?? 0;
      totalMessages += msgCount;
      messagesByChannel[channel.id] = msgCount;
    }

    for (const msg of this.messages.values()) {
      if (msg.status === 'sent') sentMessages++;
      if (msg.status === 'failed') failedMessages++;
    }

    return {
      channels: this.channels.size,
      enabledChannels,
      connectedChannels,
      totalMessages,
      sentMessages,
      failedMessages,
      messagesByChannel,
      channelsByPlatform,
      connectedAdapters: this.adapters.size,
      adapterCount: this.adapters.size,
    };
  }

  getHealth(): GatewayHealth {
    const stats = this.getStats();
    const totalDeliverable = stats.sentMessages + stats.failedMessages;
    const deliveryRate = totalDeliverable > 0 ? stats.sentMessages / totalDeliverable : 1;
    const status: GatewayHealth['status'] =
      stats.channels === 0 ? 'healthy' :
      deliveryRate < 0.5 ? 'critical' :
      deliveryRate < 0.8 ? 'degraded' : 'healthy';

    return {
      status, channels: stats.channels,
      enabledChannels: stats.enabledChannels,
      connectedChannels: stats.connectedChannels,
      totalMessages: stats.totalMessages,
      deliveryRate,
      adaptersReady: this.adapters.size,
      adaptersTotal: this.adapters.size,
    };
  }

  // ─── Export / Import ───────────────────────────────────────────

  exportData(): {
    channels: ChannelConfig[];
    messages: ChannelMessage[];
    config: MultiChannelGatewayConfig;
  } {
    return {
      channels: Array.from(this.channels.values()).map(c => ({ ...c })),
      messages: Array.from(this.messages.values()).map(m => ({ ...m })),
      config: { ...this.config },
    };
  }

  importData(data: ReturnType<typeof this.exportData>): number {
    let count = 0;
    for (const channel of data.channels) {
      if (this.channels.has(channel.id)) continue;
      const parsed = ChannelConfigSchema.parse(channel);
      this.channels.set(channel.id, parsed);
      count++;
    }
    for (const msg of data.messages) {
      if (this.messages.has(msg.id)) continue;
      const parsed = ChannelMessageSchema.parse(msg);
      this.messages.set(msg.id, parsed);
      if (!this.channelMessages.has(msg.channelId)) {
        this.channelMessages.set(msg.channelId, new Set());
      }
      this.channelMessages.get(msg.channelId)!.add(msg.id);
      count++;
    }
    return count;
  }
}

// ─── Singleton ─────────────────────────────────────────────────

export const multiChannelGateway = new MultiChannelGateway();

multiChannelGateway.registerAdapter('telegram', new TelegramAdapter());
multiChannelGateway.registerAdapter('discord', new DiscordAdapter());
multiChannelGateway.registerAdapter('slack', new SlackAdapter());
