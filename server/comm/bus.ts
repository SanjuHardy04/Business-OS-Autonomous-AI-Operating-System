import type { Message, DLQEntry, AgentInfo } from './types';
import {
  MessageSchema, SendMessageSchema, generateMessageId, generateEntryId,
  ALERT_LEVELS,
} from './types';
import type { CommStore } from './store';
import { MessageRouter, type RouteResult } from './router';
import { getConfig } from './config';

export interface SendResult {
  success: boolean;
  messageId: string;
  delivered: string[];
  failed: { recipient: string; reason: string }[];
  dlq: string[];
  error?: string;
}

export interface BusStats {
  messagesSent: number;
  messagesDelivered: number;
  messagesFailed: number;
  dlqWrites: number;
  retriesTriggered: number;
  backpressureTriggers: number;
  uptime: number;
  lastActivity: string;
}

export class CommBus {
  private store: CommStore;
  private router: MessageRouter;
  private rateLimits: Map<string, { count: number; windowStart: number }> = new Map();
  private stats: BusStats;
  private startTime: number;
  private healthStatus: 'ok' | 'degraded' | 'congested' | 'critical' = 'ok';

  constructor(store: CommStore) {
    this.store = store;
    this.router = new MessageRouter(store);
    this.startTime = Date.now();
    this.stats = {
      messagesSent: 0, messagesDelivered: 0, messagesFailed: 0,
      dlqWrites: 0, retriesTriggered: 0, backpressureTriggers: 0,
      uptime: 0, lastActivity: new Date().toISOString(),
    };
  }

  send(
    sender: string,
    recipient: string,
    payload: unknown,
    options?: {
      priority?: 'low' | 'normal' | 'high' | 'critical';
      deliveryTier?: 'AT_MOST_ONCE' | 'AT_LEAST_ONCE' | 'EXACTLY_ONCE';
      ttlSeconds?: number;
    }
  ): SendResult {
    const config = getConfig();
    const result: SendResult = {
      success: false, messageId: '',
      delivered: [], failed: [], dlq: [],
    };

    if (!this.checkRateLimit(sender, config.maxMessagesPerMinutePerAgent)) {
      result.error = 'rate_limit_exceeded';
      this.stats.messagesFailed++;
      return result;
    }

    const sendPayload = { recipient, payload };
    const parsedPayload = SendMessageSchema.safeParse(sendPayload);
    if (!parsedPayload.success) {
      result.error = `validation_failure: ${parsedPayload.error.message}`;
      this.stats.messagesFailed++;
      return result;
    }

    const message: Message = {
      messageId: generateMessageId(),
      sender,
      recipient,
      payload: parsedPayload.data.payload,
      priority: options?.priority ?? 'normal',
      deliveryTier: options?.deliveryTier ?? 'AT_LEAST_ONCE',
      status: 'pending',
      sentAt: new Date().toISOString(),
      deliveredAt: null,
      readAt: null,
      ttlSeconds: options?.ttlSeconds ?? config.archiveAfterDays * 86400,
      retryCount: 0,
      error: null,
    };

    const validated = MessageSchema.safeParse(message);
    if (!validated.success) {
      result.error = `schema_validation_failure: ${validated.error.message}`;
      this.stats.messagesFailed++;
      return result;
    }

    const walOk = this.store.writeWAL(validated.data);
    if (!walOk) {
      result.error = 'wal_write_failed';
      this.stats.messagesFailed++;
      return result;
    }

    const route = this.router.resolveRoute(validated.data);
    result.failed = route.failed;

    if (route.recipients.length === 0) {
      if (route.failed.length > 0) {
        this.writeDLQ(validated.data, route.failed[0].reason as DLQEntry['reason'], route.failed[0].reason);
        result.dlq.push(validated.data.messageId);
      }
      result.success = true;
      result.messageId = validated.data.messageId;
      this.stats.messagesSent++;
      this.stats.lastActivity = new Date().toISOString();
      return result;
    }

    for (const recipientId of route.recipients) {
      const inboxOk = this.deliverToInbox(validated.data, recipientId);
      if (inboxOk) {
        result.delivered.push(recipientId);
        this.store.appendToOutbox(sender, {
          ...validated.data,
          status: 'delivered',
          deliveredAt: new Date().toISOString(),
          recipient: recipientId,
        });
      } else {
        const reason = this.getDeliveryFailureReason(recipientId);
        if (message.deliveryTier === 'AT_LEAST_ONCE' || message.deliveryTier === 'EXACTLY_ONCE') {
          const dlqEntry: DLQEntry = {
            entryId: generateEntryId(),
            message: validated.data,
            reason: reason as DLQEntry['reason'],
            detail: `Failed to deliver to ${recipientId}`,
            failedAt: new Date().toISOString(),
            retryCount: 0,
          };
          this.store.writeDLQ(dlqEntry);
          result.dlq.push(validated.data.messageId);
          result.failed.push({ recipient: recipientId, reason });
        }
      }
    }

    validated.data.status = 'delivered';
    validated.data.deliveredAt = new Date().toISOString();
    this.stats.messagesSent += route.recipients.length;
    this.stats.messagesDelivered += result.delivered.length;
    this.stats.lastActivity = new Date().toISOString();
    result.success = true;
    result.messageId = validated.data.messageId;

    this.updateHealthStatus();

    return result;
  }

  retryMessage(message: Message): SendResult {
    if (message.retryCount >= getConfig().maxRetries) {
      const existing: SendResult = {
        success: false, messageId: message.messageId,
        delivered: [], failed: [{ recipient: message.recipient, reason: 'max_retries_exceeded' }],
        dlq: [message.messageId],
        error: 'max_retries_exceeded',
      };
      const dlqEntry: DLQEntry = {
        entryId: generateEntryId(),
        message,
        reason: 'max_retries_exceeded',
        detail: `Exceeded max ${getConfig().maxRetries} retries`,
        failedAt: new Date().toISOString(),
        retryCount: message.retryCount,
      };
      this.store.writeDLQ(dlqEntry);
      this.stats.dlqWrites++;
      this.stats.retriesTriggered++;
      return existing;
    }

    this.stats.retriesTriggered++;
    const retried: Message = {
      ...message,
      retryCount: message.retryCount + 1,
      sentAt: new Date().toISOString(),
      status: 'pending',
    };

    return this.send(
      retried.sender,
      retried.recipient,
      retried.payload,
      {
        priority: retried.priority,
        deliveryTier: retried.deliveryTier,
        ttlSeconds: retried.ttlSeconds,
      }
    );
  }

  retryDLQ(entryId: string): SendResult | null {
    const entries = this.store.readDLQ();
    const entry = entries.find(e => e.entryId === entryId);
    if (!entry) return null;
    this.store.drainDLQ([entryId]);
    this.stats.dlqWrites = Math.max(0, this.stats.dlqWrites - 1);
    return this.retryMessage(entry.message);
  }

  private deliverToInbox(message: Message, recipientId: string): boolean {
    const config = getConfig();
    const recipient = this.store.getAgent(recipientId);

    if (!recipient) return false;
    if (recipient.status !== 'active') return false;

    const inboxSize = this.store.getInboxSize(recipientId);
    if (inboxSize >= recipient.maxInboxSize) {
      this.stats.backpressureTriggers++;
      return false;
    }

    if (inboxSize >= config.backpressureThreshold) {
      this.stats.backpressureTriggers++;
    }

    const deliveredMsg: Message = {
      ...message,
      recipient: recipientId,
      status: 'delivered',
      deliveredAt: new Date().toISOString(),
    };

    return this.store.sendToInbox(recipientId, deliveredMsg);
  }

  private getDeliveryFailureReason(agentId: string): string {
    const agent = this.store.getAgent(agentId);
    if (!agent) return 'unknown_recipient';
    if (agent.status === 'paused') return 'recipient_paused';
    if (agent.status === 'zombie') return 'recipient_zombie';
    return 'inbox_full';
  }

  private writeDLQ(message: Message, reason: DLQEntry['reason'], detail: string): void {
    const entry: DLQEntry = {
      entryId: generateEntryId(),
      message,
      reason,
      detail,
      failedAt: new Date().toISOString(),
      retryCount: 0,
    };
    this.store.writeDLQ(entry);
    this.stats.dlqWrites++;
  }

  private checkRateLimit(agentId: string, maxPerMinute: number): boolean {
    const now = Date.now();
    const windowMs = 60000;
    const existing = this.rateLimits.get(agentId);

    if (!existing || (now - existing.windowStart) > windowMs) {
      this.rateLimits.set(agentId, { count: 1, windowStart: now });
      return true;
    }

    if (existing.count >= maxPerMinute) {
      return false;
    }

    existing.count++;
    return true;
  }

  resetRateLimit(agentId: string): void {
    this.rateLimits.delete(agentId);
  }

  checkForZombies(): AgentInfo[] {
    const config = getConfig();
    return this.store.checkZombies(config);
  }

  private updateHealthStatus(): void {
    const config = getConfig();
    const dlqCount = this.store.getDLQCount();
    const totalUnread = this.store.getTotalUnread();

    if (dlqCount >= config.dlqCriticalThreshold) {
      this.healthStatus = 'critical';
    } else if (dlqCount >= config.dlqWarningThreshold) {
      this.healthStatus = 'congested';
    } else if (totalUnread > config.backpressureThreshold * 3) {
      this.healthStatus = 'degraded';
    } else {
      this.healthStatus = 'ok';
    }
  }

  getStats(): BusStats {
    return {
      ...this.stats,
      uptime: Date.now() - this.startTime,
    };
  }

  getHealth(): {
    status: string;
    uptime: number;
    agentsRegistered: number;
    inboxDepth: { total: number; max: number; perAgent: Record<string, number> };
    dlqCount: number;
    avgLatencyMs: number;
    busStatus: string;
  } {
    const stats = this.getStats();
    const perAgent = this.store.getUnreadCounts();
    const total = Object.values(perAgent).reduce((a, b) => a + b, 0);
    const max = Object.values(perAgent).reduce((a, b) => Math.max(a, b), 0);

    return {
      status: this.healthStatus,
      uptime: stats.uptime,
      agentsRegistered: this.store.getActiveAgents().length,
      inboxDepth: { total, max, perAgent },
      dlqCount: this.store.getDLQCount(),
      avgLatencyMs: stats.messagesDelivered > 0
        ? Math.round(stats.uptime / stats.messagesDelivered)
        : 0,
      busStatus: this.healthStatus,
    };
  }

  cleanup(): void {
    this.rateLimits.clear();
    this.store.cleanup();
  }
}
