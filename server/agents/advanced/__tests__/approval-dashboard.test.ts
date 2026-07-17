import { describe, it, expect, beforeEach } from 'bun:test';
import {
  ApprovalDashboardService, approvalDashboardService,
  DashboardConfigSchema, UnifiedApprovalItemSchema,
  LlmResponseReviewSchema, DashboardStatsSchema, DashboardHealthSchema,
} from '../approval-dashboard';
import { DangerousToolGuard } from '../../security/dangerous-tools';

function createService(config?: any) {
  return new ApprovalDashboardService(config);
}

describe('ApprovalDashboardService — Zod Schemas', () => {
  it('validates DashboardConfig with defaults', () => {
    const result = DashboardConfigSchema.parse({});
    expect(result.maxFeedItems).toBe(500);
    expect(result.autoRefreshMs).toBe(30000);
    expect(result.enabled).toBe(true);
    expect(result.logRetention).toBe(1000);
  });

  it('validates DashboardConfig with custom values', () => {
    const result = DashboardConfigSchema.parse({ maxFeedItems: 100, autoRefreshMs: 10000, enabled: false });
    expect(result.maxFeedItems).toBe(100);
    expect(result.autoRefreshMs).toBe(10000);
    expect(result.enabled).toBe(false);
  });

  it('validates UnifiedApprovalItem', () => {
    const result = UnifiedApprovalItemSchema.parse({
      id: 'a1', source: 'tool-guard', agentId: 'agent-1', action: 'delete_file',
      riskLevel: 'high', riskScore: 70, status: 'pending',
      createdAt: new Date().toISOString(),
    });
    expect(result.id).toBe('a1');
    expect(result.source).toBe('tool-guard');
    expect(result.agentName).toBe('');
  });

  it('validates LlmResponseReview', () => {
    const result = LlmResponseReviewSchema.parse({
      id: 'r1', agentId: 'agent-1', prompt: 'What is 2+2?', response: '4',
      toolCalls: [], createdAt: new Date().toISOString(),
    });
    expect(result.id).toBe('r1');
    expect(result.reviewed).toBe(false);
    expect(result.toolCalls).toEqual([]);
  });

  it('validates DashboardStats', () => {
    const result = DashboardStatsSchema.parse({
      totalPending: 5, totalDecided: 20, toolGuardPending: 2, businessPending: 3,
      approvedToday: 8, rejectedToday: 2, pendingReviews: 1, approvalRate: 80,
    });
    expect(result.totalPending).toBe(5);
    expect(result.approvalRate).toBe(80);
  });

  it('validates DashboardHealth', () => {
    const result = DashboardHealthSchema.parse({
      status: 'healthy', toolGuardInstances: 2, businessSystemAvailable: true,
      pendingItems: 5, lastSyncAt: null,
    });
    expect(result.status).toBe('healthy');
  });
});

describe('ApprovalDashboardService — Config', () => {
  it('creates with default config', () => {
    const s = createService();
    expect(s.getConfig().maxFeedItems).toBe(500);
  });

  it('creates with custom config', () => {
    const s = createService({ maxFeedItems: 100 });
    expect(s.getConfig().maxFeedItems).toBe(100);
  });

  it('updates config', () => {
    const s = createService();
    s.updateConfig({ maxFeedItems: 200 });
    expect(s.getConfig().maxFeedItems).toBe(200);
  });
});

describe('ApprovalDashboardService — Tool Guard Management', () => {
  it('registers a tool guard', () => {
    const s = createService();
    const guard = new DangerousToolGuard();
    s.registerToolGuard('guard-1', guard);
    const all = s.getAllToolGuards();
    expect(all.length).toBe(1);
    expect(all[0].id).toBe('guard-1');
  });

  it('removes a tool guard', () => {
    const s = createService();
    s.registerToolGuard('guard-1', new DangerousToolGuard());
    expect(s.removeToolGuard('guard-1')).toBe(true);
    expect(s.getAllToolGuards().length).toBe(0);
  });

  it('returns false when removing nonexistent guard', () => {
    const s = createService();
    expect(s.removeToolGuard('nonexistent')).toBe(false);
  });

  it('gets a tool guard by id', () => {
    const s = createService();
    const guard = new DangerousToolGuard();
    s.registerToolGuard('guard-1', guard);
    expect(s.getToolGuard('guard-1')).toBe(guard);
  });

  it('returns undefined for unknown guard', () => {
    const s = createService();
    expect(s.getToolGuard('nonexistent')).toBeUndefined();
  });
});

describe('ApprovalDashboardService — Unified Feed', () => {
  it('returns empty tool-guard feed when no guards registered', () => {
    const s = createService();
    const feed = s.getUnifiedFeed({ source: 'tool-guard' });
    expect(feed).toEqual([]);
  });

  it('includes tool guard approval requests in feed', () => {
    const s = createService();
    const guard = new DangerousToolGuard();
    s.registerToolGuard('guard-1', guard);
    guard.requestApproval('agent-1', 'delete_file', { path: '/tmp/test' });
    const feed = s.getUnifiedFeed({ source: 'tool-guard' });
    expect(feed.length).toBe(1);
    expect(feed[0].source).toBe('tool-guard');
    expect(feed[0].toolName).toBe('delete_file');
  });

  it('includes multiple tool guards in feed', () => {
    const s = createService();
    const g1 = new DangerousToolGuard();
    const g2 = new DangerousToolGuard();
    s.registerToolGuard('g1', g1);
    s.registerToolGuard('g2', g2);
    g1.requestApproval('agent-1', 'delete_file', {});
    g2.requestApproval('agent-2', 'drop_table', {});
    const feed = s.getUnifiedFeed({ source: 'tool-guard' });
    expect(feed.length).toBe(2);
  });

  it('filters feed by source', () => {
    const s = createService();
    const guard = new DangerousToolGuard();
    s.registerToolGuard('guard-1', guard);
    guard.requestApproval('agent-1', 'delete_file', {});
    const feed = s.getUnifiedFeed({ source: 'business' });
    expect(feed.length).toBeGreaterThan(0);
    expect(feed.every(i => i.source === 'business')).toBe(true);
  });

  it('filters tool-guard feed by status', () => {
    const s = createService();
    const guard = new DangerousToolGuard();
    s.registerToolGuard('guard-1', guard);
    guard.requestApproval('agent-1', 'delete_file', {});
    guard.requestApproval('agent-2', 'shutdown_server', {});
    guard.approve(guard.listApprovalHistory()[1].id);
    const feed = s.getUnifiedFeed({ source: 'tool-guard', status: 'pending' });
    expect(feed.length).toBe(1);
    expect(feed[0].status).toBe('pending');
  });

  it('filters tool-guard feed by risk level', () => {
    const s = createService();
    const guard = new DangerousToolGuard();
    s.registerToolGuard('guard-1', guard);
    guard.requestApproval('agent-1', 'delete_file', {});
    guard.requestApproval('agent-2', 'send_email', {});
    const feed = s.getUnifiedFeed({ source: 'tool-guard', riskLevel: 'high' });
    expect(feed.length).toBe(1);
  });

  it('limits feed items', () => {
    const s = createService();
    const guard = new DangerousToolGuard();
    s.registerToolGuard('guard-1', guard);
    for (let i = 0; i < 5; i++) {
      guard.requestApproval(`agent-${i}`, `tool_${i}`, {});
    }
    const feed = s.getUnifiedFeed({ source: 'tool-guard', limit: 2 });
    expect(feed.length).toBe(2);
  });

  it('sorts feed by createdAt descending', () => {
    const s = createService();
    const guard = new DangerousToolGuard();
    s.registerToolGuard('guard-1', guard);
    guard.requestApproval('agent-1', 'tool_1', {});
    guard.requestApproval('agent-2', 'tool_2', {});
    const feed = s.getUnifiedFeed({ source: 'tool-guard' });
    expect(feed.length).toBe(2);
    expect(new Date(feed[0].createdAt).getTime()).not.toBeLessThan(new Date(feed[1].createdAt).getTime());
  });
});

describe('ApprovalDashboardService — Approve / Reject', () => {
  it('approves a tool guard request', () => {
    const s = createService();
    const guard = new DangerousToolGuard();
    s.registerToolGuard('guard-1', guard);
    const req = guard.requestApproval('agent-1', 'delete_file', {});
    expect(s.approve(req.id, 'tool-guard', 'founder')).toBe(true);
    expect(guard.getApprovalStatus(req.id)?.status).toBe('approved');
  });

  it('rejects a tool guard request', () => {
    const s = createService();
    const guard = new DangerousToolGuard();
    s.registerToolGuard('guard-1', guard);
    const req = guard.requestApproval('agent-1', 'delete_file', {});
    expect(s.reject(req.id, 'tool-guard', 'founder')).toBe(true);
    expect(guard.getApprovalStatus(req.id)?.status).toBe('rejected');
  });

  it('returns false approving unknown tool guard request', () => {
    const s = createService();
    expect(s.approve('nonexistent', 'tool-guard')).toBe(false);
  });

  it('returns false rejecting unknown tool guard request', () => {
    const s = createService();
    expect(s.reject('nonexistent', 'tool-guard')).toBe(false);
  });

  it('approves across multiple guards', () => {
    const s = createService();
    const g1 = new DangerousToolGuard();
    const g2 = new DangerousToolGuard();
    s.registerToolGuard('g1', g1);
    s.registerToolGuard('g2', g2);
    const r1 = g1.requestApproval('agent-1', 'delete_file', {});
    const r2 = g2.requestApproval('agent-2', 'drop_table', {});
    expect(s.approve(r1.id, 'tool-guard')).toBe(true);
    expect(s.approve(r2.id, 'tool-guard')).toBe(true);
    expect(g1.getApprovalStatus(r1.id)?.status).toBe('approved');
    expect(g2.getApprovalStatus(r2.id)?.status).toBe('approved');
  });
});

describe('ApprovalDashboardService — LLM Response Review', () => {
  it('creates an LLM review', () => {
    const s = createService();
    const review = s.createLlmReview({
      agentId: 'agent-1', agentName: 'SalesAgent',
      prompt: 'Draft an email', response: 'Here is the email...',
      toolCalls: [{ toolName: 'send_email', args: { to: 'test@example.com' } }],
    });
    expect(review.id).toBeDefined();
    expect(review.reviewed).toBe(false);
    expect(review.agentName).toBe('SalesAgent');
  });

  it('gets an LLM review by id', () => {
    const s = createService();
    const review = s.createLlmReview({
      agentId: 'agent-1', agentName: 'TestAgent', prompt: 'Test prompt', response: 'Test response', toolCalls: [],
    });
    const fetched = s.getLlmReview(review.id);
    expect(fetched).toBeDefined();
    expect(fetched?.prompt).toBe('Test prompt');
  });

  it('returns undefined for unknown LLM review', () => {
    const s = createService();
    expect(s.getLlmReview('nonexistent')).toBeUndefined();
  });

  it('lists all LLM reviews', () => {
    const s = createService();
    s.createLlmReview({ agentId: 'a1', agentName: 'TestAgent', prompt: 'p1', response: 'r1', toolCalls: [] });
    s.createLlmReview({ agentId: 'a2', agentName: 'TestAgent', prompt: 'p2', response: 'r2', toolCalls: [] });
    expect(s.getAllLlmReviews().length).toBe(2);
  });

  it('filters LLM reviews by reviewed status', () => {
    const s = createService();
    const r1 = s.createLlmReview({ agentId: 'a1', agentName: 'TestAgent', prompt: 'p1', response: 'r1', toolCalls: [] });
    s.createLlmReview({ agentId: 'a2', agentName: 'TestAgent', prompt: 'p2', response: 'r2', toolCalls: [] });
    s.reviewLlmResponse(r1.id, true);
    const unreviewed = s.getAllLlmReviews({ reviewed: false });
    expect(unreviewed.length).toBe(1);
  });

  it('approves an LLM response', () => {
    const s = createService();
    const review = s.createLlmReview({ agentId: 'a1', agentName: 'TestAgent', prompt: 'p1', response: 'r1', toolCalls: [] });
    const result = s.reviewLlmResponse(review.id, true, 'founder');
    expect(result?.reviewed).toBe(true);
    expect(result?.approved).toBe(true);
    expect(result?.reviewedBy).toBe('founder');
  });

  it('rejects an LLM response with note', () => {
    const s = createService();
    const review = s.createLlmReview({ agentId: 'a1', agentName: 'TestAgent', prompt: 'p1', response: 'r1', toolCalls: [] });
    const result = s.reviewLlmResponse(review.id, false, 'founder', 'Contains sensitive info');
    expect(result?.approved).toBe(false);
    expect(result?.note).toBe('Contains sensitive info');
  });

  it('returns undefined reviewing unknown LLM response', () => {
    const s = createService();
    expect(s.reviewLlmResponse('nonexistent', true)).toBeUndefined();
  });

  it('lists only pending LLM reviews', () => {
    const s = createService();
    const r1 = s.createLlmReview({ agentId: 'a1', agentName: 'TestAgent', prompt: 'p1', response: 'r1', toolCalls: [] });
    s.createLlmReview({ agentId: 'a2', agentName: 'TestAgent', prompt: 'p2', response: 'r2', toolCalls: [] });
    s.reviewLlmResponse(r1.id, true);
    const pending = s.getPendingLlmReviews();
    expect(pending.length).toBe(1);
  });
});

describe('ApprovalDashboardService — Stats', () => {
  it('reports zero tool guard stats with no guards registered', () => {
    const s = createService();
    const stats = s.getStats();
    expect(stats.toolGuardPending).toBe(0);
    expect(stats.approvalRate).toBeGreaterThanOrEqual(0);
  });

  it('tracks tool guard pending items', () => {
    const s = createService();
    const guard = new DangerousToolGuard();
    s.registerToolGuard('g1', guard);
    guard.requestApproval('agent-1', 'delete_file', {});
    guard.requestApproval('agent-2', 'drop_table', {});
    const stats = s.getStats();
    expect(stats.toolGuardPending).toBe(2);
    expect(stats.totalPending).toBeGreaterThanOrEqual(2);
  });

  it('tracks decided items after approve/reject', () => {
    const s = createService();
    const guard = new DangerousToolGuard();
    s.registerToolGuard('g1', guard);
    const r1 = guard.requestApproval('agent-1', 'delete_file', {});
    guard.requestApproval('agent-2', 'drop_table', {});
    s.approve(r1.id, 'tool-guard');
    const stats = s.getStats();
    expect(stats.toolGuardPending).toBe(1);
  });

  it('calculates approval rate', () => {
    const s = createService();
    const guard = new DangerousToolGuard();
    s.registerToolGuard('g1', guard);
    const r1 = guard.requestApproval('a1', 'delete_file', {});
    const r2 = guard.requestApproval('a2', 'drop_table', {});
    s.approve(r1.id, 'tool-guard');
    s.reject(r2.id, 'tool-guard');
    const stats = s.getStats();
    expect(stats.approvalRate).toBe(50);
  });
});

describe('ApprovalDashboardService — Health', () => {
  it('does not report healthy when no guards registered', () => {
    const s = createService();
    const health = s.getHealth();
    expect(['degraded', 'critical']).toContain(health.status);
  });

  it('reports healthy with registered tool guard', () => {
    const s = createService();
    s.registerToolGuard('g1', new DangerousToolGuard());
    const health = s.getHealth();
    expect(health.status).toBe('healthy');
  });

  it('reports toolGuardInstances count', () => {
    const s = createService();
    s.registerToolGuard('g1', new DangerousToolGuard());
    s.registerToolGuard('g2', new DangerousToolGuard());
    const health = s.getHealth();
    expect(health.toolGuardInstances).toBe(2);
  });

  it('tracks lastSyncAt after getUnifiedFeed', () => {
    const s = createService();
    s.getUnifiedFeed();
    const health = s.getHealth();
    expect(health.lastSyncAt).toBeTruthy();
  });
});

describe('ApprovalDashboardService — Export/Import', () => {
  it('exports empty state', () => {
    const s = createService();
    const data = s.exportData();
    expect(data.config.maxFeedItems).toBe(500);
    expect(data.llmReviews).toEqual([]);
  });

  it('exports with LLM reviews', () => {
    const s = createService();
    s.createLlmReview({ agentId: 'a1', agentName: 'TestAgent', prompt: 'p1', response: 'r1', toolCalls: [] });
    const data = s.exportData();
    expect(data.llmReviews.length).toBe(1);
  });

  it('imports reviews', () => {
    const s1 = createService();
    s1.createLlmReview({ agentId: 'a1', agentName: 'TestAgent', prompt: 'p1', response: 'r1', toolCalls: [] });
    const data = s1.exportData();
    const s2 = createService();
    const result = s2.importData(data);
    expect(result.reviewsImported).toBe(1);
    expect(s2.getAllLlmReviews().length).toBe(1);
  });

  it('import preserves config', () => {
    const s1 = createService({ maxFeedItems: 777 });
    const data = s1.exportData();
    const s2 = createService();
    s2.importData(data);
    expect(s2.getConfig().maxFeedItems).toBe(777);
  });
});

describe('ApprovalDashboardService — Singleton', () => {
  it('is an instance of ApprovalDashboardService', () => {
    expect(approvalDashboardService).toBeInstanceOf(ApprovalDashboardService);
  });
});

describe('ApprovalDashboardService — Edge Cases', () => {
  it('handles multiple LLM reviews with same agentId', () => {
    const s = createService();
    const r1 = s.createLlmReview({ agentId: 'a1', agentName: 'TestAgent', prompt: 'p1', response: 'r1', toolCalls: [] });
    const r2 = s.createLlmReview({ agentId: 'a1', agentName: 'TestAgent', prompt: 'p2', response: 'r2', toolCalls: [] });
    expect(r1.id).not.toBe(r2.id);
    expect(s.getAllLlmReviews().length).toBe(2);
  });

  it('handles empty tool guard list gracefully', () => {
    const s = createService();
    expect(s.getAllToolGuards()).toEqual([]);
    expect(s.getUnifiedFeed({ source: 'tool-guard' })).toEqual([]);
    expect(s.getStats().toolGuardPending).toBe(0);
  });
});
