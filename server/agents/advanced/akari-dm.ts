import { randomUUID, randomBytes } from 'crypto';
import { z } from 'zod';

// ─── Encryption ───────────────────────────────────────────────────

function generateKey(): string {
  return randomBytes(32).toString('hex');
}

function encrypt(text: string, key: string): string {
  let result = '';
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i) ^ key.charCodeAt(i % key.length);
    result += String.fromCharCode(code);
  }
  return Buffer.from(result, 'utf-8').toString('base64');
}

function decrypt(encoded: string, key: string): string {
  const text = Buffer.from(encoded, 'base64').toString('utf-8');
  let result = '';
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i) ^ key.charCodeAt(i % key.length);
    result += String.fromCharCode(code);
  }
  return result;
}

// ─── Types (Zod) ──────────────────────────────────────────────────

export const ChannelMessageSchema = z.object({
  id: z.string().min(1),
  channelId: z.string().min(1),
  senderId: z.string().min(1),
  ciphertext: z.string().min(1),
  iv: z.string().min(1),
  status: z.enum(['sent', 'delivered', 'read', 'failed']).default('sent'),
  createdAt: z.string(),
  deliveredAt: z.string().nullable().default(null),
  readAt: z.string().nullable().default(null),
  failedReason: z.string().nullable().default(null),
  messageType: z.enum(['text', 'tool_call', 'tool_result', 'system', 'key_rotation']).default('text'),
});
export type ChannelMessage = z.infer<typeof ChannelMessageSchema>;

export const ChannelKeySchema = z.object({
  id: z.string().min(1),
  channelId: z.string().min(1),
  key: z.string().min(1),
  createdAt: z.string(),
  expiresAt: z.string(),
  active: z.boolean().default(true),
  rotatedFrom: z.string().nullable().default(null),
});
export type ChannelKey = z.infer<typeof ChannelKeySchema>;

export const DirectChannelSchema = z.object({
  id: z.string().min(1),
  agentA: z.string().min(1),
  agentB: z.string().min(1),
  status: z.enum(['pending', 'active', 'closed', 'expired']).default('pending'),
  createdAt: z.string(),
  establishedAt: z.string().nullable().default(null),
  closedAt: z.string().nullable().default(null),
  expiresAt: z.string().nullable().default(null),
  messageCount: z.number().int().nonnegative().default(0),
  lastActivityAt: z.string().nullable().default(null),
});
export type DirectChannel = z.infer<typeof DirectChannelSchema>;

export const AkariDmConfigSchema = z.object({
  maxChannels: z.number().int().positive().default(1000),
  maxMessagesPerChannel: z.number().int().positive().default(10000),
  keyRotationIntervalMs: z.number().int().nonnegative().default(3600000),
  channelTtlMs: z.number().int().nonnegative().default(86400000 * 7),
  messageRetentionMs: z.number().int().nonnegative().default(86400000 * 30),
  maxMessageLength: z.number().int().positive().default(65536),
  cleanupIntervalMs: z.number().int().nonnegative().default(60000),
});
export type AkariDmConfig = z.infer<typeof AkariDmConfigSchema>;

const _CreateChannelInputSchema = z.object({
  agentA: z.string().min(1),
  agentB: z.string().min(1),
  ttlMs: z.number().int().positive().optional(),
});
export const CreateChannelInputSchema = _CreateChannelInputSchema;
export type CreateChannelInput = z.input<typeof _CreateChannelInputSchema>;

const _SendMessageInputSchema = z.object({
  channelId: z.string().min(1),
  senderId: z.string().min(1),
  content: z.string().min(1),
  messageType: z.enum(['text', 'tool_call', 'tool_result', 'system', 'key_rotation']).optional().default('text'),
});
export const SendMessageInputSchema = _SendMessageInputSchema;
export type SendMessageInput = z.input<typeof _SendMessageInputSchema>;

export const AkariDmStatsSchema = z.object({
  channels: z.number().int().nonnegative(),
  activeChannels: z.number().int().nonnegative(),
  totalMessages: z.number().int().nonnegative(),
  totalKeys: z.number().int().nonnegative(),
  activeKeys: z.number().int().nonnegative(),
  messagesByChannel: z.record(z.string(), z.number().int().nonnegative()),
  channelsByAgent: z.record(z.string(), z.number().int().nonnegative()),
  expiredChannels: z.number().int().nonnegative(),
  rotatedKeys: z.number().int().nonnegative(),
});
export type AkariDmStats = z.infer<typeof AkariDmStatsSchema>;

export const AkariDmHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'critical']),
  channels: z.number().int().nonnegative(),
  activeChannels: z.number().int().nonnegative(),
  totalMessages: z.number().int().nonnegative(),
  deliveryRate: z.number().min(0).max(1),
  expiredCount: z.number().int().nonnegative(),
});
export type AkariDmHealth = z.infer<typeof AkariDmHealthSchema>;

// ─── Default config ───────────────────────────────────────────────

export const DEFAULT_AKARI_DM_CONFIG: AkariDmConfig = {
  maxChannels: 1000,
  maxMessagesPerChannel: 10000,
  keyRotationIntervalMs: 3600000,
  channelTtlMs: 86400000 * 7,
  messageRetentionMs: 86400000 * 30,
  maxMessageLength: 65536,
  cleanupIntervalMs: 60000,
};

// ─── Engine ───────────────────────────────────────────────────────

export class AkariDm {
  private channels = new Map<string, DirectChannel>();
  private messages = new Map<string, ChannelMessage>();
  private channelMessages = new Map<string, Set<string>>();
  private channelKeys = new Map<string, ChannelKey[]>();
  private agentChannels = new Map<string, Set<string>>();
  private config: AkariDmConfig;
  private expiredChannels = 0;
  private rotatedKeys = 0;
  private cleanupTimer: ReturnType<typeof setInterval> | null = null;
  private keyRotationTimer: ReturnType<typeof setInterval> | null = null;
  private readonly id: string;

  constructor(config?: Partial<AkariDmConfig>) {
    this.id = randomUUID();
    this.config = AkariDmConfigSchema.parse(config ?? {});
  }

  // ─── Config ───────────────────────────────────────────────────────

  getConfig(): AkariDmConfig {
    return { ...this.config };
  }

  updateConfig(partial: Partial<AkariDmConfig>): AkariDmConfig {
    this.config = AkariDmConfigSchema.parse({ ...this.config, ...partial });
    return this.getConfig();
  }

  // ─── Lifecycle ────────────────────────────────────────────────────

  start(): void {
    this.startCleanup();
    this.startKeyRotation();
  }

  stop(): void {
    this.stopCleanup();
    this.stopKeyRotation();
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

  startKeyRotation(): void {
    if (this.keyRotationTimer) return;
    this.keyRotationTimer = setInterval(() => this.rotateAllKeys(), this.config.keyRotationIntervalMs);
  }

  stopKeyRotation(): void {
    if (this.keyRotationTimer) {
      clearInterval(this.keyRotationTimer);
      this.keyRotationTimer = null;
    }
  }

  // ─── Helpers ──────────────────────────────────────────────────────

  private now(): string {
    return new Date().toISOString();
  }

  private nowMs(): number {
    return Date.now();
  }

  getId(): string {
    return this.id;
  }

  // ─── Channel CRUD ────────────────────────────────────────────────

  createChannel(input: CreateChannelInput): { channel: DirectChannel; key: ChannelKey } {
    const parsed = _CreateChannelInputSchema.parse(input);

    if (this.channels.size >= this.config.maxChannels) {
      throw new Error(`Max channels reached (${this.config.maxChannels})`);
    }

    const existing = this.findExistingChannel(parsed.agentA, parsed.agentB);
    if (existing) {
      throw new Error(`Channel already exists between ${parsed.agentA} and ${parsed.agentB}`);
    }

    const id = randomUUID();
    const createdAt = this.now();
    const ttlMs = parsed.ttlMs ?? this.config.channelTtlMs;
    const expiresAt = new Date(this.nowMs() + ttlMs).toISOString();

    const channel: DirectChannel = {
      id, agentA: parsed.agentA, agentB: parsed.agentB,
      status: 'pending', createdAt, establishedAt: null,
      closedAt: null, expiresAt, messageCount: 0, lastActivityAt: null,
    };

    const keyValue = generateKey();
    const keyExpiresAt = new Date(this.nowMs() + this.config.keyRotationIntervalMs * 2).toISOString();
    const key: ChannelKey = {
      id: randomUUID(), channelId: id, key: keyValue,
      createdAt, expiresAt: keyExpiresAt, active: true, rotatedFrom: null,
    };

    this.channels.set(id, channel);
    this.channelKeys.set(id, [key]);

    if (!this.agentChannels.has(parsed.agentA)) this.agentChannels.set(parsed.agentA, new Set());
    if (!this.agentChannels.has(parsed.agentB)) this.agentChannels.set(parsed.agentB, new Set());
    this.agentChannels.get(parsed.agentA)!.add(id);
    this.agentChannels.get(parsed.agentB)!.add(id);

    return { channel, key: { ...key, key: '***ENCRYPTED***' } as ChannelKey };
  }

  establishChannel(channelId: string): DirectChannel {
    const channel = this.channels.get(channelId);
    if (!channel) throw new Error(`Channel "${channelId}" not found`);
    if (channel.status !== 'pending') throw new Error(`Channel "${channelId}" is not in pending state`);
    if (this.nowMs() >= new Date(channel.expiresAt!).getTime()) throw new Error(`Channel "${channelId}" has expired`);

    channel.status = 'active';
    channel.establishedAt = this.now();
    channel.lastActivityAt = this.now();
    return { ...channel };
  }

  closeChannel(channelId: string, agentId?: string): boolean {
    const channel = this.channels.get(channelId);
    if (!channel) return false;
    if (channel.status === 'closed') return false;
    if (agentId && channel.agentA !== agentId && channel.agentB !== agentId) return false;

    channel.status = 'closed';
    channel.closedAt = this.now();

    const keys = this.channelKeys.get(channelId);
    if (keys) for (const k of keys) k.active = false;

    return true;
  }

  getChannel(channelId: string): DirectChannel | null {
    const channel = this.channels.get(channelId);
    if (!channel) return null;
    if (this.isExpired(channel)) {
      this.channels.delete(channelId);
      this.expiredChannels++;
      return null;
    }
    return { ...channel };
  }

  listChannels(filter?: { agentId?: string; status?: DirectChannel['status'] }): DirectChannel[] {
    const result: DirectChannel[] = [];
    for (const channel of this.channels.values()) {
      if (this.isExpired(channel)) {
        this.channels.delete(channel.id);
        this.expiredChannels++;
        continue;
      }
      if (filter?.agentId && channel.agentA !== filter.agentId && channel.agentB !== filter.agentId) continue;
      if (filter?.status && channel.status !== filter.status) continue;
      result.push({ ...channel });
    }
    return result;
  }

  private findExistingChannel(agentA: string, agentB: string): DirectChannel | null {
    for (const channel of this.channels.values()) {
      const match =
        (channel.agentA === agentA && channel.agentB === agentB) ||
        (channel.agentA === agentB && channel.agentB === agentA);
      if (match && channel.status !== 'closed') return channel;
    }
    return null;
  }

  private isExpired(channel: DirectChannel): boolean {
    if (!channel.expiresAt) return false;
    return this.nowMs() >= new Date(channel.expiresAt).getTime();
  }

  // ─── Key Management ──────────────────────────────────────────────

  getActiveKey(channelId: string): ChannelKey | null {
    const keys = this.channelKeys.get(channelId);
    if (!keys) return null;
    const active = keys.find(k => k.active && this.nowMs() < new Date(k.expiresAt).getTime());
    if (!active) return null;
    return { ...active, key: '***ENCRYPTED***' };
  }

  getDecryptedKey(channelId: string): string | null {
    const keys = this.channelKeys.get(channelId);
    if (!keys) return null;
    const active = keys.find(k => k.active && this.nowMs() < new Date(k.expiresAt).getTime());
    if (!active) return null;
    return active.key;
  }

  rotateKey(channelId: string): ChannelKey | null {
    const channel = this.channels.get(channelId);
    if (!channel) return null;
    if (channel.status !== 'active') return null;

    const oldKeys = this.channelKeys.get(channelId);
    if (oldKeys) for (const k of oldKeys) k.active = false;

    const newKeyValue = generateKey();
    const expiresAt = new Date(this.nowMs() + this.config.keyRotationIntervalMs * 2).toISOString();
    const newKey: ChannelKey = {
      id: randomUUID(), channelId, key: newKeyValue,
      createdAt: this.now(), expiresAt, active: true,
      rotatedFrom: oldKeys && oldKeys.length > 0 ? oldKeys[oldKeys.length - 1].id : null,
    };

    if (!this.channelKeys.has(channelId)) this.channelKeys.set(channelId, []);
    this.channelKeys.get(channelId)!.push(newKey);
    this.rotatedKeys++;

    return { ...newKey, key: '***ENCRYPTED***' };
  }

  rotateAllKeys(): number {
    let count = 0;
    for (const channel of this.channels.values()) {
      if (channel.status !== 'active') continue;
      if (this.nowMs() > new Date(channel.expiresAt!).getTime()) continue;
      const result = this.rotateKey(channel.id);
      if (result) count++;
    }
    return count;
  }

  private getKeyHistory(channelId: string): ChannelKey[] {
    const keys = this.channelKeys.get(channelId);
    return keys ? keys.map(k => ({ ...k, key: '***ENCRYPTED***' })) : [];
  }

  // ─── Messaging ───────────────────────────────────────────────────

  sendMessage(input: SendMessageInput): ChannelMessage {
    const parsed = _SendMessageInputSchema.parse(input);

    if (parsed.content.length > this.config.maxMessageLength) {
      throw new Error(`Message exceeds max length (${this.config.maxMessageLength})`);
    }

    const channel = this.channels.get(parsed.channelId);
    if (!channel) throw new Error(`Channel "${parsed.channelId}" not found`);
    if (channel.status !== 'active' && parsed.messageType !== 'system') {
      throw new Error(`Channel "${parsed.channelId}" is not active`);
    }
    if (channel.agentA !== parsed.senderId && channel.agentB !== parsed.senderId) {
      throw new Error(`Sender "${parsed.senderId}" is not a participant of channel "${parsed.channelId}"`);
    }

    const channelMsgs = this.channelMessages.get(parsed.channelId);
    if (channelMsgs && channelMsgs.size >= this.config.maxMessagesPerChannel) {
      throw new Error(`Channel "${parsed.channelId}" has reached max messages (${this.config.maxMessagesPerChannel})`);
    }

    const key = this.getDecryptedKey(parsed.channelId);
    if (!key && parsed.messageType !== 'system') {
      throw new Error(`No active encryption key for channel "${parsed.channelId}"`);
    }

    const iv = randomBytes(8).toString('hex');
    const ciphertext = key ? encrypt(parsed.content, key + iv) : parsed.content;

    const id = randomUUID();
    const createdAt = this.now();
    const message: ChannelMessage = {
      id, channelId: parsed.channelId, senderId: parsed.senderId,
      ciphertext, iv, status: 'sent', createdAt,
      deliveredAt: null, readAt: null, failedReason: null,
      messageType: parsed.messageType,
    };

    this.messages.set(id, message);
    if (!this.channelMessages.has(parsed.channelId)) {
      this.channelMessages.set(parsed.channelId, new Set());
    }
    this.channelMessages.get(parsed.channelId)!.add(id);

    channel.messageCount++;
    channel.lastActivityAt = createdAt;
    return message;
  }

  getMessages(channelId: string, filter?: { since?: string; limit?: number }): ChannelMessage[] {
    const channel = this.channels.get(channelId);
    if (!channel) throw new Error(`Channel "${channelId}" not found`);

    const msgIds = this.channelMessages.get(channelId);
    if (!msgIds) return [];

    const key = this.getDecryptedKey(channelId);
    let msgs: ChannelMessage[] = [];
    for (const mid of msgIds) {
      const msg = this.messages.get(mid);
      if (!msg) continue;
      msgs.push(msg);
    }

    msgs.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    if (filter?.since) {
      msgs = msgs.filter(m => m.createdAt > filter.since!);
    }

    if (filter?.limit && filter.limit > 0) {
      msgs = msgs.slice(-filter.limit);
    }

    return msgs.map(m => ({
      ...m,
      ciphertext: key ? decrypt(m.ciphertext, key + m.iv) : m.ciphertext,
      iv: '***',
    }));
  }

  getMessage(messageId: string): ChannelMessage | null {
    const msg = this.messages.get(messageId);
    if (!msg) return null;
    const key = this.getDecryptedKey(msg.channelId);
    return {
      ...msg,
      ciphertext: key ? decrypt(msg.ciphertext, key + msg.iv) : msg.ciphertext,
      iv: '***',
    };
  }

  markDelivered(messageId: string): boolean {
    const msg = this.messages.get(messageId);
    if (!msg) return false;
    if (msg.status !== 'sent') return false;
    msg.status = 'delivered';
    msg.deliveredAt = this.now();
    return true;
  }

  markRead(messageId: string): boolean {
    const msg = this.messages.get(messageId);
    if (!msg) return false;
    if (msg.status === 'failed') return false;
    msg.status = 'read';
    msg.readAt = this.now();
    if (!msg.deliveredAt) msg.deliveredAt = this.now();
    return true;
  }

  markFailed(messageId: string, reason: string): boolean {
    const msg = this.messages.get(messageId);
    if (!msg) return false;
    msg.status = 'failed';
    msg.failedReason = reason;
    return true;
  }

  // ─── Agent query ─────────────────────────────────────────────────

  getAgentChannels(agentId: string): DirectChannel[] {
    const channelIds = this.agentChannels.get(agentId);
    if (!channelIds) return [];
    const result: DirectChannel[] = [];
    for (const cid of channelIds) {
      const channel = this.channels.get(cid);
      if (!channel) continue;
      if (this.isExpired(channel)) {
        this.channels.delete(cid);
        this.expiredChannels++;
        continue;
      }
      result.push({ ...channel });
    }
    return result;
  }

  // ─── Management ───────────────────────────────────────────────────

  deleteChannel(channelId: string): boolean {
    const channel = this.channels.get(channelId);
    if (!channel) return false;

    this.channels.delete(channelId);
    this.channelKeys.delete(channelId);

    const msgIds = this.channelMessages.get(channelId);
    if (msgIds) {
      for (const mid of msgIds) this.messages.delete(mid);
      this.channelMessages.delete(channelId);
    }

    this.agentChannels.get(channel.agentA)?.delete(channelId);
    this.agentChannels.get(channel.agentB)?.delete(channelId);

    return true;
  }

  clear(): void {
    this.channels.clear();
    this.messages.clear();
    this.channelMessages.clear();
    this.channelKeys.clear();
    this.agentChannels.clear();
    this.expiredChannels = 0;
    this.rotatedKeys = 0;
  }

  clearAgent(agentId: string): { channels: number; messages: number } {
    let channels = 0;
    let messages = 0;

    const channelIds = this.agentChannels.get(agentId);
    if (channelIds) {
      for (const cid of [...channelIds]) {
        this.deleteChannel(cid);
        channels++;
      }
    }

    return { channels, messages };
  }

  evictExpired(): number {
    const now = this.nowMs();
    let count = 0;

    for (const [id, channel] of this.channels) {
      if (this.isExpired(channel)) {
        this.deleteChannel(id);
        count++;
      }
    }

    const retentionThreshold = now - this.config.messageRetentionMs;
    for (const [mid, msg] of this.messages) {
      if (new Date(msg.createdAt).getTime() < retentionThreshold) {
        this.messages.delete(mid);
        const cid = msg.channelId;
        this.channelMessages.get(cid)?.delete(mid);
      }
    }

    return count;
  }

  // ─── Stats & Health ──────────────────────────────────────────────

  getStats(): AkariDmStats {
    let activeChannels = 0;
    let totalMessages = 0;
    let totalKeys = 0;
    let activeKeys = 0;
    const messagesByChannel: Record<string, number> = {};
    const channelsByAgent: Record<string, number> = {};

    for (const channel of this.channels.values()) {
      if (this.isExpired(channel)) continue;
      if (channel.status === 'active') activeChannels++;

      const msgCount = this.channelMessages.get(channel.id)?.size ?? 0;
      totalMessages += msgCount;
      messagesByChannel[channel.id] = msgCount;
    }

    for (const [, keys] of this.channelKeys) {
      totalKeys += keys.length;
      activeKeys += keys.filter(k => k.active).length;
    }

    for (const [agentId, cids] of this.agentChannels) {
      const active = Array.from(cids).filter(cid => {
        const ch = this.channels.get(cid);
        return ch && !this.isExpired(ch);
      }).length;
      if (active > 0) channelsByAgent[agentId] = active;
    }

    return {
      channels: this.channels.size,
      activeChannels,
      totalMessages,
      totalKeys,
      activeKeys,
      messagesByChannel,
      channelsByAgent,
      expiredChannels: this.expiredChannels,
      rotatedKeys: this.rotatedKeys,
    };
  }

  getHealth(): AkariDmHealth {
    const stats = this.getStats();
    let totalDelivered = 0;
    let totalSent = 0;
    for (const msg of this.messages.values()) {
      if (msg.status === 'delivered' || msg.status === 'read') totalDelivered++;
      if (msg.status !== 'failed') totalSent++;
    }
    const deliveryRate = totalSent > 0 ? totalDelivered / totalSent : 1;
    const status: AkariDmHealth['status'] =
      stats.channels === 0 ? 'healthy' :
      deliveryRate < 0.5 ? 'critical' :
      deliveryRate < 0.8 ? 'degraded' : 'healthy';

    return {
      status, channels: stats.channels,
      activeChannels: stats.activeChannels,
      totalMessages: stats.totalMessages,
      deliveryRate, expiredCount: this.expiredChannels,
    };
  }

  // ─── Export / Import ──────────────────────────────────────────────

  exportData(): {
    channels: DirectChannel[];
    messages: ChannelMessage[];
    channelKeys: Record<string, ChannelKey[]>;
    channelMessages: Record<string, string[]>;
    agentChannels: Record<string, string[]>;
    config: AkariDmConfig;
    expiredChannels: number;
    rotatedKeys: number;
  } {
    const channelKeys: Record<string, ChannelKey[]> = {};
    for (const [cid, keys] of this.channelKeys) {
      channelKeys[cid] = keys.map(k => ({ ...k, key: '***ENCRYPTED***' }));
    }
    const channelMessages: Record<string, string[]> = {};
    for (const [cid, mids] of this.channelMessages) {
      channelMessages[cid] = Array.from(mids);
    }
    const agentChannels: Record<string, string[]> = {};
    for (const [aid, cids] of this.agentChannels) {
      agentChannels[aid] = Array.from(cids);
    }

    return {
      channels: Array.from(this.channels.values()).map(c => ({ ...c })),
      messages: Array.from(this.messages.values()).map(m => ({ ...m })),
      channelKeys,
      channelMessages,
      agentChannels,
      config: { ...this.config },
      expiredChannels: this.expiredChannels,
      rotatedKeys: this.rotatedKeys,
    };
  }

  importData(data: ReturnType<typeof this.exportData>): number {
    let count = 0;
    for (const channel of data.channels) {
      if (this.channels.has(channel.id)) continue;
      const parsed = DirectChannelSchema.parse(channel);
      this.channels.set(channel.id, parsed);
      count++;
    }
    for (const msg of data.messages) {
      if (this.messages.has(msg.id)) continue;
      const parsed = ChannelMessageSchema.parse(msg);
      this.messages.set(msg.id, parsed);
      count++;
    }
    for (const [cid, keys] of Object.entries(data.channelKeys)) {
      if (this.channelKeys.has(cid)) continue;
      this.channelKeys.set(cid, keys.map(k => ({ ...k })));
    }
    for (const [cid, mids] of Object.entries(data.channelMessages)) {
      if (this.channelMessages.has(cid)) continue;
      this.channelMessages.set(cid, new Set(mids));
    }
    for (const [aid, cids] of Object.entries(data.agentChannels)) {
      if (this.agentChannels.has(aid)) continue;
      this.agentChannels.set(aid, new Set(cids));
    }
    this.expiredChannels = data.expiredChannels;
    this.rotatedKeys = data.rotatedKeys;
    return count;
  }
}

// ─── Singleton ────────────────────────────────────────────────────

export const akariDm = new AkariDm();
