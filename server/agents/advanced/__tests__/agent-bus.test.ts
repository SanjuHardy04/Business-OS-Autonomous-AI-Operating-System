import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AgentBus, DEFAULT_AGENT_BUS_CONFIG, BusPostSchema, BusSubscriptionSchema, BusResponseSchema } from '../agent-bus';

describe('AgentBus', () => {
  let bus: AgentBus;

  beforeEach(() => {
    bus = new AgentBus();
  });

  // ─── subscribe ──────────────────────────────────────────────────

  it('should subscribe an agent to a topic', () => {
    const sub = bus.subscribe({ topic: 'data-request', agentId: 'agent-1' });
    expect(sub.topic).toBe('data-request');
    expect(sub.agentId).toBe('agent-1');
    expect(sub.id).toBeDefined();
    expect(new Date(sub.expiresAt).getTime()).toBeGreaterThan(Date.now());
  });

  it('should reject subscription when topic reaches max subscribers', () => {
    const cfg = { maxSubscribersPerTopic: 2 };
    bus = new AgentBus(cfg);
    bus.subscribe({ topic: 'crowded', agentId: 'a1' });
    bus.subscribe({ topic: 'crowded', agentId: 'a2' });
    expect(() => bus.subscribe({ topic: 'crowded', agentId: 'a3' })).toThrow('max subscribers');
  });

  // ─── unsubscribe ────────────────────────────────────────────────

  it('should remove a subscription', () => {
    const sub = bus.subscribe({ topic: 'data-request', agentId: 'agent-1' });
    expect(bus.unsubscribe(sub.id)).toBe(true);
    expect(bus.getSubscriptions({ topic: 'data-request' })).toHaveLength(0);
  });

  it('should return false when unsubscribing non-existent id', () => {
    expect(bus.unsubscribe('non-existent')).toBe(false);
  });

  // ─── publish ────────────────────────────────────────────────────

  it('should publish a post to a topic', () => {
    const post = bus.publish({ topic: 'data-request', agentId: 'agent-1', payload: { query: 'users' } });
    expect(post.topic).toBe('data-request');
    expect(post.agentId).toBe('agent-1');
    expect(post.status).toBe('open');
    expect(post.responseCount).toBe(0);
  });

  it('should reject publish when topic reaches max posts', () => {
    const cfg = { maxPostsPerTopic: 1 };
    bus = new AgentBus(cfg);
    bus.publish({ topic: 'busy', agentId: 'a1', payload: {} });
    expect(() => bus.publish({ topic: 'busy', agentId: 'a2', payload: {} })).toThrow('max posts');
  });

  // ─── respond ────────────────────────────────────────────────────

  it('should respond to an open post', () => {
    const post = bus.publish({ topic: 'data-request', agentId: 'agent-1', payload: {} });
    const resp = bus.respond({ postId: post.id, agentId: 'agent-2', payload: { result: 'data' } });
    expect(resp.postId).toBe(post.id);
    expect(resp.agentId).toBe('agent-2');
    expect(resp.id).toBeDefined();
  });

  it('should update post status to matched after response', () => {
    const post = bus.publish({ topic: 'data-request', agentId: 'agent-1', payload: {} });
    bus.respond({ postId: post.id, agentId: 'agent-2', payload: {} });
    const updated = bus.getPosts({ topic: 'data-request' })[0];
    expect(updated.status).toBe('matched');
  });

  it('should close post when max responses reached', () => {
    const cfg = { maxResponsesPerPost: 2 };
    bus = new AgentBus(cfg);
    const post = bus.publish({ topic: 'data-request', agentId: 'agent-1', payload: {} });
    bus.respond({ postId: post.id, agentId: 'agent-2', payload: {} });
    bus.respond({ postId: post.id, agentId: 'agent-3', payload: {} });
    const updated = bus.getPosts({ topic: 'data-request' })[0];
    expect(updated.status).toBe('closed');
  });

  it('should reject response to non-existent post', () => {
    expect(() => bus.respond({ postId: 'fake', agentId: 'agent-2', payload: {} })).toThrow('not found');
  });

  it('should reject response when post is closed', () => {
    const cfg = { maxResponsesPerPost: 1 };
    bus = new AgentBus(cfg);
    const post = bus.publish({ topic: 'x', agentId: 'a1', payload: {} });
    bus.respond({ postId: post.id, agentId: 'a2', payload: {} });
    expect(() => bus.respond({ postId: post.id, agentId: 'a3', payload: {} })).toThrow('closed');
  });

  it('should reject response when post has max responses', () => {
    const cfg = { maxResponsesPerPost: 1 };
    bus = new AgentBus(cfg);
    const post = bus.publish({ topic: 'x', agentId: 'a1', payload: {} });
    bus.respond({ postId: post.id, agentId: 'a2', payload: {} });
    expect(() => bus.respond({ postId: post.id, agentId: 'a3', payload: {} })).toThrow('closed');
  });

  // ─── matchPosts ─────────────────────────────────────────────────

  it('should match open posts to subscribed agents on same topic', () => {
    bus.subscribe({ topic: 'data-request', agentId: 'subscriber-1' });
    const post = bus.publish({ topic: 'data-request', agentId: 'poster-1', payload: { q: 'users' } });
    const matches = bus.matchPosts('data-request', 'subscriber-1');
    expect(matches).toHaveLength(1);
    expect(matches[0].id).toBe(post.id);
  });

  it('should not match posts to unsubscribed agents', () => {
    bus.publish({ topic: 'data-request', agentId: 'poster-1', payload: {} });
    const matches = bus.matchPosts('data-request', 'unsubscribed-agent');
    expect(matches).toHaveLength(0);
  });

  it('should exclude own posts from matches', () => {
    bus.subscribe({ topic: 'data-request', agentId: 'agent-1' });
    bus.publish({ topic: 'data-request', agentId: 'agent-1', payload: {} });
    const matches = bus.matchPosts('data-request', 'agent-1');
    expect(matches).toHaveLength(0);
  });

  it('should not match posts on different topics', () => {
    bus.subscribe({ topic: 'topic-a', agentId: 'sub-1' });
    bus.publish({ topic: 'topic-b', agentId: 'pub-1', payload: {} });
    const matches = bus.matchPosts('topic-a', 'sub-1');
    expect(matches).toHaveLength(0);
  });

  // ─── getSubscriptions ───────────────────────────────────────────

  it('should list active subscriptions with filters', () => {
    bus.subscribe({ topic: 'topic-a', agentId: 'agent-1' });
    bus.subscribe({ topic: 'topic-b', agentId: 'agent-1' });
    bus.subscribe({ topic: 'topic-a', agentId: 'agent-2' });

    expect(bus.getSubscriptions({ agentId: 'agent-1' })).toHaveLength(2);
    expect(bus.getSubscriptions({ topic: 'topic-a' })).toHaveLength(2);
    expect(bus.getSubscriptions({ topic: 'topic-a', agentId: 'agent-1' })).toHaveLength(1);
  });

  // ─── getPosts ───────────────────────────────────────────────────

  it('should list active posts with filters', () => {
    bus.publish({ topic: 'topic-a', agentId: 'a1', payload: { x: 1 } });
    bus.publish({ topic: 'topic-b', agentId: 'a1', payload: { x: 2 } });
    bus.publish({ topic: 'topic-a', agentId: 'a2', payload: { x: 3 } });

    expect(bus.getPosts({ topic: 'topic-a' })).toHaveLength(2);
    expect(bus.getPosts({ agentId: 'a1' })).toHaveLength(2);
    expect(bus.getPosts({ topic: 'topic-a', agentId: 'a2' })).toHaveLength(1);
  });

  // ─── getResponses ───────────────────────────────────────────────

  it('should list responses with filters', () => {
    const p1 = bus.publish({ topic: 't', agentId: 'a1', payload: {} });
    const p2 = bus.publish({ topic: 't', agentId: 'a2', payload: {} });
    const r1 = bus.respond({ postId: p1.id, agentId: 'a3', payload: {} });
    bus.respond({ postId: p2.id, agentId: 'a3', payload: {} });

    expect(bus.getResponses({ postId: p1.id })).toHaveLength(1);
    expect(bus.getResponses({ agentId: 'a3' })).toHaveLength(2);
  });

  // ─── hasSubscription / hasPost ──────────────────────────────────

  it('should check existence of subscription', () => {
    const sub = bus.subscribe({ topic: 't', agentId: 'a1' });
    expect(bus.hasSubscription(sub.id)).toBe(true);
    expect(bus.hasSubscription('fake')).toBe(false);
  });

  it('should check existence of post', () => {
    const post = bus.publish({ topic: 't', agentId: 'a1', payload: {} });
    expect(bus.hasPost(post.id)).toBe(true);
    expect(bus.hasPost('fake')).toBe(false);
  });

  // ─── deletePost / deleteResponse ────────────────────────────────

  it('should delete a post', () => {
    const post = bus.publish({ topic: 't', agentId: 'a1', payload: {} });
    expect(bus.deletePost(post.id)).toBe(true);
    expect(bus.hasPost(post.id)).toBe(false);
  });

  it('should delete a response', () => {
    const post = bus.publish({ topic: 't', agentId: 'a1', payload: {} });
    const resp = bus.respond({ postId: post.id, agentId: 'a2', payload: {} });
    expect(bus.deleteResponse(resp.id)).toBe(true);
    expect(bus.getResponses({ postId: post.id })).toHaveLength(0);
  });

  // ─── clear ──────────────────────────────────────────────────────

  it('should clear all data', () => {
    bus.subscribe({ topic: 't', agentId: 'a1' });
    bus.publish({ topic: 't', agentId: 'a2', payload: {} });
    bus.clear();
    const stats = bus.getStats();
    expect(stats.totalPosts).toBe(0);
    expect(stats.totalSubscriptions).toBe(0);
    expect(stats.totalResponses).toBe(0);
  });

  // ─── clearTopic ─────────────────────────────────────────────────

  it('should clear a specific topic', () => {
    bus.subscribe({ topic: 't1', agentId: 'a1' });
    bus.publish({ topic: 't1', agentId: 'a2', payload: {} });
    bus.publish({ topic: 't2', agentId: 'a3', payload: {} });
    bus.clearTopic('t1');
    expect(bus.getPosts({ topic: 't1' })).toHaveLength(0);
    expect(bus.getPosts({ topic: 't2' })).toHaveLength(1);
    expect(bus.getSubscriptions({ topic: 't1' })).toHaveLength(0);
  });

  // ─── clearByAgent ───────────────────────────────────────────────

  it('should clear all data for an agent', () => {
    bus.subscribe({ topic: 't1', agentId: 'agent-to-clear' });
    bus.publish({ topic: 't1', agentId: 'agent-to-clear', payload: {} });
    const post = bus.publish({ topic: 't1', agentId: 'other-agent', payload: {} });
    bus.respond({ postId: post.id, agentId: 'agent-to-clear', payload: {} });

    const result = bus.clearByAgent('agent-to-clear');
    expect(result.posts).toBe(1);
    expect(result.subscriptions).toBe(1);
    expect(result.responses).toBe(1);
    expect(bus.getSubscriptions({ agentId: 'agent-to-clear' })).toHaveLength(0);
  });

  // ─── TTL expiry ─────────────────────────────────────────────────

  it('should evict expired posts and subscriptions', () => {
    vi.useFakeTimers();
    const shortBus = new AgentBus({ postTtlMs: 1000, subscriptionTtlMs: 1000 });
    shortBus.subscribe({ topic: 'expire-topic', agentId: 'a1' });
    const post = shortBus.publish({ topic: 'expire-topic', agentId: 'a2', payload: {} });
    vi.advanceTimersByTime(1001);
    const evicted = shortBus.evictExpired();
    expect(evicted).toBeGreaterThanOrEqual(1);
    expect(shortBus.hasPost(post.id)).toBe(false);
    vi.useRealTimers();
  });

  it('should accumulate expired count', () => {
    vi.useFakeTimers();
    const shortBus = new AgentBus({ postTtlMs: 1000, subscriptionTtlMs: 1000 });
    shortBus.publish({ topic: 't', agentId: 'a1', payload: {} });
    vi.advanceTimersByTime(1001);
    shortBus.evictExpired();
    shortBus.publish({ topic: 't', agentId: 'a2', payload: {} });
    vi.advanceTimersByTime(1001);
    shortBus.evictExpired();
    const stats = shortBus.getStats();
    expect(stats.expiredPosts).toBeGreaterThanOrEqual(2);
    vi.useRealTimers();
  });

  // ─── config ─────────────────────────────────────────────────────

  it('should return and update config', () => {
    const cfg = bus.getConfig();
    expect(cfg.maxSubscribersPerTopic).toBe(DEFAULT_AGENT_BUS_CONFIG.maxSubscribersPerTopic);

    bus.updateConfig({ maxSubscribersPerTopic: 100 });
    expect(bus.getConfig().maxSubscribersPerTopic).toBe(100);
  });

  // ─── stats ──────────────────────────────────────────────────────

  it('should provide accurate stats', () => {
    bus.subscribe({ topic: 'data-request', agentId: 'a1' });
    bus.subscribe({ topic: 'data-request', agentId: 'a2' });
    const post = bus.publish({ topic: 'data-request', agentId: 'a3', payload: {} });
    bus.respond({ postId: post.id, agentId: 'a1', payload: {} });

    const stats = bus.getStats();
    expect(stats.topics).toBeGreaterThanOrEqual(1);
    expect(stats.totalPosts).toBe(1);
    expect(stats.totalSubscriptions).toBe(2);
    expect(stats.totalResponses).toBe(1);
    expect(stats.matchedPosts).toBe(1);
    expect(stats.unmatchedPosts).toBe(0);
    expect(stats.subscribersByTopic['data-request']).toBe(2);
    expect(stats.postsByTopic['data-request']).toBe(1);
  });

  // ─── health ─────────────────────────────────────────────────────

  it('should report healthy when idle', () => {
    const health = bus.getHealth();
    expect(health.status).toBe('healthy');
  });

  it('should report degraded when match rate drops', () => {
    bus.publish({ topic: 't1', agentId: 'a1', payload: {} });
    bus.publish({ topic: 't2', agentId: 'a2', payload: {} });
    bus.publish({ topic: 't3', agentId: 'a3', payload: {} });
    bus.publish({ topic: 't4', agentId: 'a4', payload: {} });
    bus.publish({ topic: 't5', agentId: 'a5', payload: {} });
    const health = bus.getHealth();
    expect(health.matchRate).toBeLessThan(0.3);
  });

  // ─── export / import ────────────────────────────────────────────

  it('should export and re-import data', () => {
    bus.subscribe({ topic: 'data-request', agentId: 'a1' });
    const post = bus.publish({ topic: 'data-request', agentId: 'a2', payload: { q: 'users' } });
    bus.respond({ postId: post.id, agentId: 'a1', payload: { data: ['u1'] } });

    const exported = bus.exportData();

    const bus2 = new AgentBus();
    const imported = bus2.importData(exported);
    expect(imported).toBe(3); // 1 post + 1 sub + 1 response

    expect(bus2.getPosts()).toHaveLength(1);
    expect(bus2.getSubscriptions()).toHaveLength(1);
    expect(bus2.getResponses()).toHaveLength(1);
  });

  it('should skip duplicates on import', () => {
    bus.subscribe({ topic: 'data-request', agentId: 'a1' });
    const exported = bus.exportData();
    bus.importData(exported);
    const count = bus.importData(exported);
    expect(count).toBe(0);
  });

  // ─── cleanup timer ──────────────────────────────────────────────

  it('should start and stop cleanup timer', () => {
    vi.useFakeTimers();
    bus.startCleanup();
    expect(() => bus.startCleanup()).not.toThrow();
    bus.stopCleanup();
    expect(() => bus.stopCleanup()).not.toThrow();
    vi.useRealTimers();
  });

  // ─── id ─────────────────────────────────────────────────────────

  it('should return a unique id', () => {
    const bus1 = new AgentBus();
    const bus2 = new AgentBus();
    expect(bus1.getId()).not.toBe(bus2.getId());
  });

  // ─── publish with custom TTL ────────────────────────────────────

  it('should accept custom TTL on publish', () => {
    const post = bus.publish({ topic: 't', agentId: 'a1', payload: {}, ttlMs: 5000 });
    expect(post.expiresAt).toBeDefined();
  });

  // ─── subscribe with custom TTL ──────────────────────────────────

  it('should accept custom TTL on subscribe', () => {
    const sub = bus.subscribe({ topic: 't', agentId: 'a1', ttlMs: 5000 });
    expect(sub.expiresAt).toBeDefined();
  });

  // ─── Zod schema validation ──────────────────────────────────────

  it('should validate BusPostSchema', () => {
    const result = BusPostSchema.safeParse({
      id: 'p1', topic: 't', agentId: 'a1', payload: {},
      status: 'open', responseCount: 0,
      createdAt: new Date().toISOString(), expiresAt: new Date().toISOString(),
    });
    expect(result.success).toBe(true);
  });

  it('should validate BusSubscriptionSchema', () => {
    const result = BusSubscriptionSchema.safeParse({
      id: 's1', topic: 't', agentId: 'a1',
      createdAt: new Date().toISOString(), expiresAt: new Date().toISOString(),
    });
    expect(result.success).toBe(true);
  });

  it('should validate BusResponseSchema', () => {
    const result = BusResponseSchema.safeParse({
      id: 'r1', postId: 'p1', agentId: 'a1', payload: {},
      createdAt: new Date().toISOString(),
    });
    expect(result.success).toBe(true);
  });

  // ─── edge: respond to expired post ──────────────────────────────

  it('should reject response to expired post', () => {
    vi.useFakeTimers();
    const shortBus = new AgentBus({ postTtlMs: 1000 });
    const post = shortBus.publish({ topic: 't', agentId: 'a1', payload: {} });
    vi.advanceTimersByTime(1001);
    shortBus.evictExpired();
    expect(() => shortBus.respond({ postId: post.id, agentId: 'a2', payload: {} })).toThrow('not found');
    vi.useRealTimers();
  });

  // ─── edge: match on topic with no subscribers ───────────────────

  it('should return empty when matching on topic with no subscribers', () => {
    const matches = bus.matchPosts('empty-topic', 'agent-1');
    expect(matches).toHaveLength(0);
  });

  // ─── edge: clear on empty bus ───────────────────────────────────

  it('should handle clear on empty bus', () => {
    expect(() => bus.clear()).not.toThrow();
    expect(bus.getStats().totalPosts).toBe(0);
  });

  // ─── edge: evict on empty bus ───────────────────────────────────

  it('should handle evictExpired on empty bus', () => {
    expect(bus.evictExpired()).toBe(0);
  });
});
