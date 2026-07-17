import { randomUUID } from 'crypto';
import { z } from 'zod';

// ─── Types (Zod) ────────────────────────────────────────────────

export const BusPostSchema = z.object({
  id: z.string().min(1),
  topic: z.string().min(1),
  agentId: z.string().min(1),
  payload: z.unknown(),
  status: z.enum(['open', 'matched', 'closed']).default('open'),
  responseCount: z.number().int().nonnegative().default(0),
  createdAt: z.string(),
  expiresAt: z.string(),
});
export type BusPost = z.infer<typeof BusPostSchema>;

export const BusSubscriptionSchema = z.object({
  id: z.string().min(1),
  topic: z.string().min(1),
  agentId: z.string().min(1),
  createdAt: z.string(),
  expiresAt: z.string(),
});
export type BusSubscription = z.infer<typeof BusSubscriptionSchema>;

export const BusResponseSchema = z.object({
  id: z.string().min(1),
  postId: z.string().min(1),
  agentId: z.string().min(1),
  payload: z.unknown(),
  createdAt: z.string(),
});
export type BusResponse = z.infer<typeof BusResponseSchema>;

export const AgentBusConfigSchema = z.object({
  maxSubscribersPerTopic: z.number().int().positive().default(50),
  maxPostsPerTopic: z.number().int().positive().default(500),
  maxResponsesPerPost: z.number().int().positive().default(20),
  postTtlMs: z.number().int().positive().default(3600000),
  subscriptionTtlMs: z.number().int().positive().default(86400000),
  cleanupIntervalMs: z.number().int().positive().default(60000),
});
export type AgentBusConfig = z.infer<typeof AgentBusConfigSchema>;

const _BusPublishInputSchema = z.object({
  topic: z.string().min(1),
  agentId: z.string().min(1),
  payload: z.unknown(),
  ttlMs: z.number().int().positive().optional(),
});
export const BusPublishInputSchema = _BusPublishInputSchema;
export type BusPublishInput = z.input<typeof _BusPublishInputSchema>;

const _BusRespondInputSchema = z.object({
  postId: z.string().min(1),
  agentId: z.string().min(1),
  payload: z.unknown(),
});
export const BusRespondInputSchema = _BusRespondInputSchema;
export type BusRespondInput = z.input<typeof _BusRespondInputSchema>;

const _BusSubscribeInputSchema = z.object({
  topic: z.string().min(1),
  agentId: z.string().min(1),
  ttlMs: z.number().int().positive().optional(),
});
export const BusSubscribeInputSchema = _BusSubscribeInputSchema;
export type BusSubscribeInput = z.input<typeof _BusSubscribeInputSchema>;

export const BusStatsSchema = z.object({
  topics: z.number().int().nonnegative(),
  totalPosts: z.number().int().nonnegative(),
  totalSubscriptions: z.number().int().nonnegative(),
  totalResponses: z.number().int().nonnegative(),
  matchedPosts: z.number().int().nonnegative(),
  unmatchedPosts: z.number().int().nonnegative(),
  expiredPosts: z.number().int().nonnegative(),
  expiredSubscriptions: z.number().int().nonnegative(),
  subscribersByTopic: z.record(z.string(), z.number().int().nonnegative()),
  postsByTopic: z.record(z.string(), z.number().int().nonnegative()),
});
export type BusStats = z.infer<typeof BusStatsSchema>;

export const BusHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'critical']),
  topics: z.number().int().nonnegative(),
  totalPosts: z.number().int().nonnegative(),
  totalSubscriptions: z.number().int().nonnegative(),
  matchRate: z.number().min(0).max(1),
  expiredCount: z.number().int().nonnegative(),
});
export type BusHealth = z.infer<typeof BusHealthSchema>;

// ─── Default config ─────────────────────────────────────────────

export const DEFAULT_AGENT_BUS_CONFIG: AgentBusConfig = {
  maxSubscribersPerTopic: 50,
  maxPostsPerTopic: 500,
  maxResponsesPerPost: 20,
  postTtlMs: 3600000,
  subscriptionTtlMs: 86400000,
  cleanupIntervalMs: 60000,
};

// ─── Engine ─────────────────────────────────────────────────────

export class AgentBus {
  private posts = new Map<string, BusPost>();
  private subscriptions = new Map<string, BusSubscription>();
  private responses = new Map<string, BusResponse>();
  private topicSubscribers = new Map<string, Set<string>>();
  private topicPosts = new Map<string, Set<string>>();
  private postResponses = new Map<string, Set<string>>();
  private config: AgentBusConfig;
  private expiredPosts = 0;
  private expiredSubscriptions = 0;
  private cleanupTimer: ReturnType<typeof setInterval> | null = null;
  private readonly id: string;

  constructor(config?: Partial<AgentBusConfig>) {
    this.id = randomUUID();
    this.config = AgentBusConfigSchema.parse(config ?? {});
  }

  getConfig(): AgentBusConfig {
    return { ...this.config };
  }

  updateConfig(partial: Partial<AgentBusConfig>): AgentBusConfig {
    this.config = AgentBusConfigSchema.parse({ ...this.config, ...partial });
    return this.getConfig();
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

  private now(): string {
    return new Date().toISOString();
  }

  private nowMs(): number {
    return Date.now();
  }

  subscribe(input: BusSubscribeInput): BusSubscription {
    const parsed = _BusSubscribeInputSchema.parse(input);
    const ttlMs = parsed.ttlMs ?? this.config.subscriptionTtlMs;
    const id = randomUUID();
    const createdAt = this.now();
    const expiresAt = new Date(this.nowMs() + ttlMs).toISOString();

    const subscribers = this.topicSubscribers.get(parsed.topic);
    if (subscribers && subscribers.size >= this.config.maxSubscribersPerTopic) {
      throw new Error(`Topic "${parsed.topic}" has reached max subscribers (${this.config.maxSubscribersPerTopic})`);
    }

    const subscription: BusSubscription = { id, topic: parsed.topic, agentId: parsed.agentId, createdAt, expiresAt };
    this.subscriptions.set(id, subscription);
    if (!this.topicSubscribers.has(parsed.topic)) {
      this.topicSubscribers.set(parsed.topic, new Set());
    }
    this.topicSubscribers.get(parsed.topic)!.add(id);
    return subscription;
  }

  unsubscribe(subscriptionId: string): boolean {
    const sub = this.subscriptions.get(subscriptionId);
    if (!sub) return false;

    const subscribers = this.topicSubscribers.get(sub.topic);
    if (subscribers) {
      subscribers.delete(subscriptionId);
      if (subscribers.size === 0) this.topicSubscribers.delete(sub.topic);
    }

    this.subscriptions.delete(subscriptionId);
    return true;
  }

  publish(input: BusPublishInput): BusPost {
    const parsed = _BusPublishInputSchema.parse(input);
    const ttlMs = parsed.ttlMs ?? this.config.postTtlMs;
    const id = randomUUID();
    const createdAt = this.now();
    const expiresAt = new Date(this.nowMs() + ttlMs).toISOString();

    const existing = this.topicPosts.get(parsed.topic);
    if (existing && existing.size >= this.config.maxPostsPerTopic) {
      throw new Error(`Topic "${parsed.topic}" has reached max posts (${this.config.maxPostsPerTopic})`);
    }

    const post: BusPost = {
      id, topic: parsed.topic, agentId: parsed.agentId,
      payload: parsed.payload, status: 'open',
      responseCount: 0, createdAt, expiresAt,
    };

    this.posts.set(id, post);
    if (!this.topicPosts.has(parsed.topic)) {
      this.topicPosts.set(parsed.topic, new Set());
    }
    this.topicPosts.get(parsed.topic)!.add(id);
    return post;
  }

  respond(input: BusRespondInput): BusResponse {
    const parsed = _BusRespondInputSchema.parse(input);
    const post = this.posts.get(parsed.postId);
    if (!post) throw new Error(`Post "${parsed.postId}" not found`);

    if (this.nowMs() > new Date(post.expiresAt).getTime()) {
      throw new Error(`Post "${parsed.postId}" has expired`);
    }

    if (post.status === 'closed') {
      throw new Error(`Post "${parsed.postId}" is closed`);
    }

    const responses = this.postResponses.get(parsed.postId);
    if (responses && responses.size >= this.config.maxResponsesPerPost) {
      throw new Error(`Post "${parsed.postId}" has reached max responses (${this.config.maxResponsesPerPost})`);
    }

    const id = randomUUID();
    const createdAt = this.now();
    const response: BusResponse = { id, postId: parsed.postId, agentId: parsed.agentId, payload: parsed.payload, createdAt };

    this.responses.set(id, response);
    if (!this.postResponses.has(parsed.postId)) {
      this.postResponses.set(parsed.postId, new Set());
    }
    this.postResponses.get(parsed.postId)!.add(id);

    post.responseCount++;
    if (post.responseCount >= this.config.maxResponsesPerPost) {
      post.status = 'closed';
    } else {
      post.status = 'matched';
    }

    return response;
  }

  matchPosts(topic: string, agentId: string): BusPost[] {
    const subscriberIds = this.topicSubscribers.get(topic);
    if (!subscriberIds || subscriberIds.size === 0) return [];

    const isSubscribed = Array.from(subscriberIds)
      .some(sid => this.subscriptions.get(sid)?.agentId === agentId);
    if (!isSubscribed) return [];

    const postIds = this.topicPosts.get(topic);
    if (!postIds) return [];

    const matched: BusPost[] = [];
    const now = this.nowMs();
    for (const pid of postIds) {
      const post = this.posts.get(pid);
      if (!post) continue;
      if (now > new Date(post.expiresAt).getTime()) continue;
      if (post.agentId === agentId) continue;
      matched.push({ ...post });
    }
    return matched;
  }

  getSubscriptions(filter?: { topic?: string; agentId?: string }): BusSubscription[] {
    const result: BusSubscription[] = [];
    const now = this.nowMs();
    for (const sub of this.subscriptions.values()) {
      if (now > new Date(sub.expiresAt).getTime()) continue;
      if (filter?.topic && sub.topic !== filter.topic) continue;
      if (filter?.agentId && sub.agentId !== filter.agentId) continue;
      result.push({ ...sub });
    }
    return result;
  }

  getPosts(filter?: { topic?: string; agentId?: string; status?: BusPost['status'] }): BusPost[] {
    const result: BusPost[] = [];
    const now = this.nowMs();
    for (const post of this.posts.values()) {
      if (now > new Date(post.expiresAt).getTime()) continue;
      if (filter?.topic && post.topic !== filter.topic) continue;
      if (filter?.agentId && post.agentId !== filter.agentId) continue;
      if (filter?.status && post.status !== filter.status) continue;
      result.push({ ...post });
    }
    return result;
  }

  getResponses(filter?: { postId?: string; agentId?: string }): BusResponse[] {
    const result: BusResponse[] = [];
    for (const response of this.responses.values()) {
      if (filter?.postId && response.postId !== filter.postId) continue;
      if (filter?.agentId && response.agentId !== filter.agentId) continue;
      result.push({ ...response });
    }
    return result;
  }

  hasSubscription(subscriptionId: string): boolean {
    const sub = this.subscriptions.get(subscriptionId);
    if (!sub) return false;
    if (this.nowMs() > new Date(sub.expiresAt).getTime()) {
      this.unsubscribe(subscriptionId);
      this.expiredSubscriptions++;
      return false;
    }
    return true;
  }

  hasPost(postId: string): boolean {
    const post = this.posts.get(postId);
    if (!post) return false;
    if (this.nowMs() > new Date(post.expiresAt).getTime()) {
      this.posts.delete(postId);
      this.topicPosts.get(post.topic)?.delete(postId);
      this.expiredPosts++;
      return false;
    }
    return true;
  }

  deletePost(postId: string): boolean {
    const post = this.posts.get(postId);
    if (!post) return false;
    this.posts.delete(postId);
    this.topicPosts.get(post.topic)?.delete(postId);
    return true;
  }

  deleteResponse(responseId: string): boolean {
    return this.responses.delete(responseId);
  }

  clear(): void {
    this.posts.clear();
    this.subscriptions.clear();
    this.responses.clear();
    this.topicSubscribers.clear();
    this.topicPosts.clear();
    this.postResponses.clear();
    this.expiredPosts = 0;
    this.expiredSubscriptions = 0;
  }

  clearTopic(topic: string): number {
    let count = 0;
    const postIds = this.topicPosts.get(topic);
    if (postIds) {
      for (const pid of postIds) {
        this.posts.delete(pid);
        count++;
      }
      this.topicPosts.delete(topic);
    }

    const subIds = this.topicSubscribers.get(topic);
    if (subIds) {
      for (const sid of subIds) {
        this.subscriptions.delete(sid);
      }
      this.topicSubscribers.delete(topic);
    }

    return count;
  }

  clearByAgent(agentId: string): { posts: number; subscriptions: number; responses: number } {
    let posts = 0;
    let subscriptions = 0;
    let responses = 0;

    for (const [id, post] of this.posts) {
      if (post.agentId === agentId) {
        this.posts.delete(id);
        this.topicPosts.get(post.topic)?.delete(id);
        posts++;
      }
    }

    for (const [id, sub] of this.subscriptions) {
      if (sub.agentId === agentId) {
        this.subscriptions.delete(id);
        this.topicSubscribers.get(sub.topic)?.delete(id);
        subscriptions++;
      }
    }

    for (const [id, resp] of this.responses) {
      if (resp.agentId === agentId) {
        this.responses.delete(id);
        this.postResponses.get(resp.postId)?.delete(id);
        responses++;
      }
    }

    return { posts, subscriptions, responses };
  }

  evictExpired(): number {
    const now = this.nowMs();
    let count = 0;

    for (const [id, post] of this.posts) {
      if (now > new Date(post.expiresAt).getTime()) {
        this.posts.delete(id);
        this.topicPosts.get(post.topic)?.delete(id);
        count++;
      }
    }
    this.expiredPosts += count;

    let subCount = 0;
    for (const [id, sub] of this.subscriptions) {
      if (now > new Date(sub.expiresAt).getTime()) {
        this.subscriptions.delete(id);
        this.topicSubscribers.get(sub.topic)?.delete(id);
        subCount++;
      }
    }
    this.expiredSubscriptions += subCount;

    return count + subCount;
  }

  getStats(): BusStats {
    const subscribersByTopic: Record<string, number> = {};
    const postsByTopic: Record<string, number> = {};
    const now = this.nowMs();

    let matchedPosts = 0;
    let unmatchedPosts = 0;

    for (const [topic, postIds] of this.topicPosts) {
      let active = 0;
      for (const pid of postIds) {
        const post = this.posts.get(pid);
        if (post && now <= new Date(post.expiresAt).getTime()) {
          active++;
          if (post.status === 'matched' || post.status === 'closed') matchedPosts++;
          else unmatchedPosts++;
        }
      }
      if (active > 0) postsByTopic[topic] = active;
    }

    for (const [topic, subIds] of this.topicSubscribers) {
      let active = 0;
      for (const sid of subIds) {
        if (this.subscriptions.has(sid)) active++;
      }
      if (active > 0) subscribersByTopic[topic] = active;
    }

    return {
      topics: Object.keys(postsByTopic).length,
      totalPosts: this.posts.size,
      totalSubscriptions: this.subscriptions.size,
      totalResponses: this.responses.size,
      matchedPosts,
      unmatchedPosts,
      expiredPosts: this.expiredPosts,
      expiredSubscriptions: this.expiredSubscriptions,
      subscribersByTopic,
      postsByTopic,
    };
  }

  getHealth(): BusHealth {
    const stats = this.getStats();
    const totalPosts = stats.matchedPosts + stats.unmatchedPosts;
    const matchRate = totalPosts > 0 ? stats.matchedPosts / totalPosts : 1;
    const status: BusHealth['status'] =
      stats.topics === 0 ? 'healthy' :
      matchRate < 0.1 ? 'critical' :
      matchRate < 0.3 ? 'degraded' : 'healthy';
    return { status, topics: stats.topics, totalPosts: stats.totalPosts, totalSubscriptions: stats.totalSubscriptions, matchRate, expiredCount: this.expiredPosts + this.expiredSubscriptions };
  }

  exportData(): {
    posts: BusPost[];
    subscriptions: BusSubscription[];
    responses: BusResponse[];
    config: AgentBusConfig;
    expiredPosts: number;
    expiredSubscriptions: number;
  } {
    return {
      posts: Array.from(this.posts.values()).map(p => ({ ...p, payload: typeof p.payload === 'object' ? JSON.parse(JSON.stringify(p.payload)) : p.payload })),
      subscriptions: Array.from(this.subscriptions.values()).map(s => ({ ...s })),
      responses: Array.from(this.responses.values()).map(r => ({ ...r, payload: typeof r.payload === 'object' ? JSON.parse(JSON.stringify(r.payload)) : r.payload })),
      config: { ...this.config },
      expiredPosts: this.expiredPosts,
      expiredSubscriptions: this.expiredSubscriptions,
    };
  }

  importData(data: ReturnType<typeof this.exportData>): number {
    let count = 0;
    for (const post of data.posts) {
      if (this.posts.has(post.id)) continue;
      const parsed = BusPostSchema.parse(post);
      this.posts.set(post.id, parsed);
      if (!this.topicPosts.has(post.topic)) this.topicPosts.set(post.topic, new Set());
      this.topicPosts.get(post.topic)!.add(post.id);
      count++;
    }
    for (const sub of data.subscriptions) {
      if (this.subscriptions.has(sub.id)) continue;
      const parsed = BusSubscriptionSchema.parse(sub);
      this.subscriptions.set(sub.id, parsed);
      if (!this.topicSubscribers.has(sub.topic)) this.topicSubscribers.set(sub.topic, new Set());
      this.topicSubscribers.get(sub.topic)!.add(sub.id);
      count++;
    }
    for (const resp of data.responses) {
      if (this.responses.has(resp.id)) continue;
      const parsed = BusResponseSchema.parse(resp);
      this.responses.set(resp.id, parsed);
      if (!this.postResponses.has(resp.postId)) this.postResponses.set(resp.postId, new Set());
      this.postResponses.get(resp.postId)!.add(resp.id);
      count++;
    }
    this.expiredPosts = data.expiredPosts;
    this.expiredSubscriptions = data.expiredSubscriptions;
    return count;
  }

  getId(): string {
    return this.id;
  }
}

export const agentBus = new AgentBus();
