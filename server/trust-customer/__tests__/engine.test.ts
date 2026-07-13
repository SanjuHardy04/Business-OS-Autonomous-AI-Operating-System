import { describe, test, expect, vi, beforeEach } from 'bun:test';
import {
  type AgentTrustProfile, type TrustSession, type ConfidenceEvent,
  type ScoredClaim, MAX_CONFIDENCE_EVENTS,
} from '../types';

const mockProfiles = new Map<string, AgentTrustProfile>();
const mockSessions = new Map<string, TrustSession>();
const mockConfidenceEvents: ConfidenceEvent[] = [];
let eventIdCounter = 0;

vi.mock('../store', () => ({
  getOrCreateAgentProfile: (agentId: string, agentName?: string) => {
    let p = mockProfiles.get(agentId);
    if (!p) {
      const now = new Date().toISOString();
      p = {
        agentId, agentName: agentName || agentId, dept: 'test',
        totalClaimsScored: 0, avgConfidence: 1.0, minConfidence: 1.0, maxConfidence: 1.0,
        citationsGenerated: 0, citationsResolved: 0, citationsFailed: 0,
        messagesBlocked: 0, messagesSent: 0,
        selfCorrections: 0, transparencyViolations: 0,
        lastClaimTime: null, createdAt: now, updatedAt: now,
      };
      mockProfiles.set(agentId, p);
    }
    return p;
  },
  getProfile: (agentId: string) => mockProfiles.get(agentId) || undefined,
  getAllProfiles: () => Array.from(mockProfiles.values()),
  updateAgentProfile: async (agentId: string, updates: Partial<AgentTrustProfile>) => {
    const existing = mockProfiles.get(agentId);
    if (!existing) return;
    Object.assign(existing, updates);
    existing.updatedAt = new Date().toISOString();
  },
  getOrCreateSession: (sessionId: string, customerId?: string) => {
    let s = mockSessions.get(sessionId);
    if (!s) {
      const now = new Date().toISOString();
      s = {
        sessionId, customerId: customerId || 'anonymous',
        mode: 'natural', agentsInvolved: [],
        confidenceEvents: [], citationEvents: [],
        messagesSent: 0, messagesBlocked: 0,
        lastModeOverride: null, createdAt: now, updatedAt: now,
      };
      mockSessions.set(sessionId, s);
    }
    return s;
  },
  updateSession: async (sessionId: string, updates: Partial<TrustSession>) => {
    const existing = mockSessions.get(sessionId);
    if (!existing) return;
    Object.assign(existing, updates);
  },
  recordConfidenceEvent: (event: ConfidenceEvent) => {
    mockConfidenceEvents.push(event);
    if (mockConfidenceEvents.length > MAX_CONFIDENCE_EVENTS) {
      mockConfidenceEvents.shift();
    }
  },
  getConfidenceEvents: (agentId: string, limit = 50) => {
    return mockConfidenceEvents.filter(e => e.agentId === agentId).slice(-limit);
  },
  health: () => ({ agents: mockProfiles.size, sessions: mockSessions.size, events: mockConfidenceEvents.length }),
  seedTrustProfiles: async (profiles: AgentTrustProfile[]) => {
    let count = 0;
    for (const p of profiles) {
      if (!mockProfiles.has(p.agentId)) { mockProfiles.set(p.agentId, p); count++; }
    }
    return count;
  },
  resetTrustData: async () => {
    mockProfiles.clear(); mockSessions.clear(); mockConfidenceEvents.length = 0;
  },
  isEmergencyMode: () => false,
}));

vi.mock('../../events/bus', () => ({
  publish: vi.fn(),
}));

import * as E from '../engine';
import * as Scorer from '../scorer';
import * as Citation from '../citation';
import * as Transparency from '../transparency';
import { getConfig } from '../config';

function resetMocks() {
  mockProfiles.clear();
  mockSessions.clear();
  mockConfidenceEvents.length = 0;
  eventIdCounter = 0;
}

beforeEach(() => {
  resetMocks();
  vi.clearAllMocks();
});

// ─── Pure scorer logic ─────────────────────────────────────────────────────────

describe('Customer Trust — Scorer', () => {

  test('scoreClaim sop source with fresh data returns high confidence', () => {
    const r = Scorer.scoreClaim({
      claim: 'Revenue was $10M', sourceType: 'sop', sourceLabel: 'SEC Filing',
      dataAgeHours: 1, dataValue: 10_000_000, claimedValue: 10_000_000,
      isPrediction: false, crossReferenceValue: null,
    });
    expect(r.confidence.value).toBeGreaterThanOrEqual(0.95);
    expect(r.blocked).toBe(false);
  });

  test('scoreClaim inference with stale data returns low confidence', () => {
    const r = Scorer.scoreClaim({
      claim: 'Revenue will be $50M', sourceType: 'inference', sourceLabel: 'AI Prediction',
      dataAgeHours: 720, dataValue: null, claimedValue: 50_000_000,
      isPrediction: true, crossReferenceValue: null,
    });
    expect(r.confidence.value).toBeLessThan(0.5);
    expect(r.confidence.recencyPenalty).toBeGreaterThan(0);
  });

  test('scoreClaim cross-reference mismatch reduces confidence', () => {
    const r = Scorer.scoreClaim({
      claim: 'Revenue was $10M', sourceType: 'sop', sourceLabel: 'SEC Filing',
      dataAgeHours: 1, dataValue: 10_000_000, claimedValue: 12_000_000,
      isPrediction: false, crossReferenceValue: 100_000_000,
    });
    expect(r.confidence.crossReferenceMismatch).toBe(true);
    expect(r.confidence.value).toBeLessThan(0.9);
  });

  test('scoreClaim inference source blocked when below threshold', () => {
    const r = Scorer.scoreClaim({
      claim: 'Random rumor', sourceType: 'inference', sourceLabel: 'Twitter',
      dataAgeHours: 1000, dataValue: null, claimedValue: null,
      isPrediction: true, crossReferenceValue: null,
    });
    expect(r.confidence.value).toBeLessThan(0.5);
  });

  test('scoreClaim prediction penalty applied', () => {
    const r = Scorer.scoreClaim({
      claim: 'Stock will hit $500', sourceType: 'analytics', sourceLabel: 'Analyst Report',
      dataAgeHours: 1, dataValue: null, claimedValue: 500,
      isPrediction: true, crossReferenceValue: null,
    });
    expect(r.confidence.isPrediction).toBe(true);
    expect(r.confidence.value).toBeLessThan(0.95);
  });

  test('scoreClaim dataPrecision = 1.0 when no dataValue', () => {
    const r = Scorer.scoreClaim({
      claim: 'Company is growing', sourceType: 'sop', sourceLabel: 'CEO Statement',
      dataAgeHours: 24, dataValue: null, claimedValue: null,
      isPrediction: false, crossReferenceValue: null,
    });
    expect(r.confidence.dataPrecision).toBe(1.0);
  });

  test('scoreClaim recencyPenalty = 0 for fresh data', () => {
    const r = Scorer.scoreClaim({
      claim: 'Test', sourceType: 'sop', sourceLabel: 'Test',
      dataAgeHours: 0, dataValue: 100, claimedValue: 100,
      isPrediction: false, crossReferenceValue: null,
    });
    expect(r.confidence.recencyPenalty).toBe(0);
  });

});

// ─── Citation engine ────────────────────────────────────────────────────────────

describe('Customer Trust — Citation', () => {

  test('generateCitation matched source returns matched status', () => {
    const r = Citation.generateCitation({
      claim: 'Revenue was $10M', sourceType: 'sop',
      sourceId: 'sec-2024-001', sourceTitle: 'SEC Filing 2024',
    });
    expect(r.citations.length).toBe(1);
    expect(r.citations[0].matchStatus).toBe('matched');
    expect(r.blocked).toBe(false);
  });

  test('generateCitation empty sourceId returns not_found', () => {
    const r = Citation.generateCitation({
      claim: 'Test', sourceType: 'inference',
      sourceId: '', sourceTitle: '',
    });
    expect(r.citations[0].matchStatus).toBe('not_found');
    expect(r.blocked).toBe(true);
  });

  test('generateCitation empty title returns ambiguous', () => {
    const r = Citation.generateCitation({
      claim: 'Test', sourceType: 'sop',
      sourceId: 'src-001', sourceTitle: '',
    });
    expect(r.citations[0].matchStatus).toBe('ambiguous');
    expect(r.reason).toContain('empty');
  });

  test('resolveCitationSummary empty citations', () => {
    const r = Citation.resolveCitationSummary([], 3);
    expect(r.inline).toBe('');
    expect(r.appendix).toBeNull();
  });

  test('resolveCitationSummary respects maxInline', () => {
    const citations = [
      Citation.generateCitation({
        claim: '1', sourceType: 'sop',
        sourceId: 's1', sourceTitle: 'Source One',
      }).citations[0],
      Citation.generateCitation({
        claim: '2', sourceType: 'sop',
        sourceId: 's2', sourceTitle: 'Source Two',
      }).citations[0],
    ];
    const r = Citation.resolveCitationSummary(citations, 1);
    expect(r.inline).toBeTruthy();
    expect(r.appendix).toBeTruthy();
  });

  test('generateCitation trims long source title', () => {
    const longTitle = 'A'.repeat(100);
    const r = Citation.generateCitation({
      claim: 'Test', sourceType: 'sop',
      sourceId: 'src-001', sourceTitle: longTitle,
    });
    expect(r.citations[0].sourceTitle.length).toBe(100);
    expect(r.citations[0].citation.length).toBeLessThan(100);
  });

});

// ─── Transparency layer ─────────────────────────────────────────────────────────

describe('Customer Trust — Transparency', () => {

  test('resolveTransparencyMode enterprise forces full', () => {
    const mode = Transparency.resolveTransparencyMode(null, true, false, 0.8);
    expect(mode).toBe('full');
  });

  test('resolveTransparencyMode social media with high confidence uses full', () => {
    const mode = Transparency.resolveTransparencyMode(null, false, true, 0.96);
    expect(mode).toBe('full');
  });

  test('resolveTransparencyMode social media with low confidence uses minimal', () => {
    const mode = Transparency.resolveTransparencyMode(null, false, true, 0.5);
    expect(mode).toBe('minimal');
  });

  test('resolveTransparencyMode session current mode preserved when full', () => {
    const mode = Transparency.resolveTransparencyMode('full', false, false, 0.8);
    expect(mode).toBe('full');
  });

  test('resolveTransparencyMode high confidence defaults to full', () => {
    const mode = Transparency.resolveTransparencyMode(null, false, false, 0.96);
    expect(mode).toBe('full');
  });

  test('formatConfidenceMessage internal mode', () => {
    const msg = Transparency.formatConfidenceMessage(0.85, 'internal');
    expect(msg).toContain('85%');
  });

  test('formatConfidenceMessage full mode high confidence', () => {
    const msg = Transparency.formatConfidenceMessage(0.97, 'full');
    expect(msg).toContain('97% confident');
  });

  test('formatConfidenceMessage full mode low confidence', () => {
    const msg = Transparency.formatConfidenceMessage(0.45, 'full');
    expect(msg).toContain('Low confidence');
    expect(msg).toContain('verify');
  });

  test('formatConfidenceMessage natural mode high confidence', () => {
    const msg = Transparency.formatConfidenceMessage(0.96, 'natural');
    expect(msg).toBe('Based on our records');
  });

  test('formatConfidenceMessage natural mode low confidence', () => {
    const msg = Transparency.formatConfidenceMessage(0.3, 'natural');
    expect(msg).toBe('I don\'t have confident data on this');
  });

  test('applyTransparency blocks message below block threshold', () => {
    const r = Transparency.applyTransparency({
      mode: 'full', confidenceValue: 0.1,
      citationsInline: '', citationsAppendix: null,
      message: 'Test message', isEnterprise: false, isSocialMedia: false,
    });
    expect(r.blocked).toBe(true);
    expect(r.blockReason).toContain('block threshold');
  });

  test('applyTransparency enriches message with confidence', () => {
    const r = Transparency.applyTransparency({
      mode: 'full', confidenceValue: 0.95,
      citationsInline: '', citationsAppendix: null,
      message: 'Revenue was $10M', isEnterprise: false, isSocialMedia: false,
    });
    expect(r.blocked).toBe(false);
    expect(r.enrichedMessage).toContain('confident');
    expect(r.enrichedMessage).toContain('revenue');
  });

  test('applyTransparency appends citations when showCitation true', () => {
    const r = Transparency.applyTransparency({
      mode: 'full', confidenceValue: 0.95,
      citationsInline: '[source: SEC Filing]', citationsAppendix: null,
      message: 'Revenue was $10M', isEnterprise: false, isSocialMedia: false,
    });
    expect(r.enrichedMessage).toContain('[source: SEC Filing]');
  });

  test('applyTransparency appends appendix when present', () => {
    const r = Transparency.applyTransparency({
      mode: 'full', confidenceValue: 0.95,
      citationsInline: '', citationsAppendix: 'See also: Doc 2',
      message: 'Revenue was $10M', isEnterprise: false, isSocialMedia: false,
    });
    expect(r.enrichedMessage).toContain('See also');
  });

});

// ─── Full pipeline ──────────────────────────────────────────────────────────────

describe('Customer Trust — Pipeline', () => {

  test('runTrustPipeline sop source returns high confidence unblocked', async () => {
    const r = await E.runTrustPipeline({
      agentId: 'sales-ai', agentName: 'Sales AI',
      claim: 'Q3 revenue was $10M', sourceType: 'sop', sourceLabel: 'SEC Filing',
      sourceId: 'sec-001', sourceTitle: 'SEC Filing Q3',
      dataAgeHours: 1, dataValue: 10_000_000, claimedValue: 10_000_000,
      isPrediction: false, isEnterprise: false, isSocialMedia: false,
    });
    expect(r.claim.blocked).toBe(false);
    expect(r.claim.confidence.value).toBeGreaterThanOrEqual(0.95);
    expect(r.sessionId).toBeTruthy();
  });

  test('runTrustPipeline with analytics source gets moderate confidence', async () => {
    const r = await E.runTrustPipeline({
      agentId: 'marketing-ai', agentName: 'Marketing AI',
      claim: 'Dashboard analytics', sourceType: 'analytics', sourceLabel: 'Dashboard',
      dataAgeHours: 1, dataValue: 100, claimedValue: 100,
      isPrediction: false, isEnterprise: false, isSocialMedia: false,
    });
    expect(r.claim.blocked).toBe(false);
    expect(r.claim.confidence.value).toBeGreaterThanOrEqual(0.5);
    expect(r.claim.confidence.value).toBeLessThan(1.0);
  });

  test('runTrustPipeline blocks inference low confidence', async () => {
    const r = await E.runTrustPipeline({
      agentId: 'support-ai', agentName: 'Support AI',
      claim: 'Rumor from chat', sourceType: 'inference', sourceLabel: 'Chat Message',
      dataAgeHours: 5000, dataValue: null, claimedValue: null,
      isPrediction: false, isEnterprise: false, isSocialMedia: false,
    });
    expect(r.claim.blocked).toBe(true);
    expect(r.claim.blockReason).toBeTruthy();
  });

  test('runTrustPipeline enterprise mode always full transparency', () => {
    const r = E.runTrustPipeline({
      agentId: 'sales-ai',
      claim: 'Revenue $10M', sourceType: 'sop', sourceLabel: 'SEC',
      dataAgeHours: 1, dataValue: 10_000_000, claimedValue: 10_000_000,
      isPrediction: false, isEnterprise: true, isSocialMedia: false,
    });
    r.then(result => {
      expect(result.claim.transparencyModeUsed).toBe('full');
    });
  });

  test('runTrustPipeline social media with low confidence uses minimal', async () => {
    const r = await E.runTrustPipeline({
      agentId: 'marketing-ai',
      claim: 'Market will grow', sourceType: 'inference', sourceLabel: 'AI',
      dataAgeHours: 2000, dataValue: null, claimedValue: 20,
      isPrediction: true, isEnterprise: false, isSocialMedia: true,
    });
    expect(r.claim.transparencyModeUsed).toBe('minimal');
  });

  test('runTrustPipeline creates new session when no sessionId', async () => {
    const r = await E.runTrustPipeline({
      agentId: 'sales-ai',
      claim: 'Test', sourceType: 'sop', sourceLabel: 'Test',
      dataAgeHours: 1, dataValue: 100, claimedValue: 100,
      isPrediction: false, isEnterprise: false, isSocialMedia: false,
    });
    expect(r.sessionId).toBeTruthy();
    expect(typeof r.sessionId).toBe('string');
  });

  test('runTrustPipeline reuses existing sessionId', async () => {
    const r1 = await E.runTrustPipeline({
      agentId: 'sales-ai',
      claim: 'First', sourceType: 'sop', sourceLabel: 'Test',
      dataAgeHours: 1, dataValue: 100, claimedValue: 100,
      isPrediction: false, isEnterprise: false, isSocialMedia: false,
    });
    const r2 = await E.runTrustPipeline({
      agentId: 'sales-ai', sessionId: r1.sessionId,
      claim: 'Second', sourceType: 'sop', sourceLabel: 'Test',
      dataAgeHours: 1, dataValue: 100, claimedValue: 100,
      isPrediction: false, isEnterprise: false, isSocialMedia: false,
    });
    expect(r2.sessionId).toBe(r1.sessionId);
  });

  test('runTrustPipeline cross-reference mismatch sets flag', async () => {
    const r = await E.runTrustPipeline({
      agentId: 'sales-ai',
      claim: 'Revenue $10M', sourceType: 'sop', sourceLabel: 'SEC',
      dataAgeHours: 1, dataValue: 10_000_000, claimedValue: 12_000_000,
      isPrediction: false, crossReferenceValue: 100_000_000,
      isEnterprise: false, isSocialMedia: false,
    });
    expect(r.claim.confidence.crossedReferenced).toBe(true);
  });

  test('runTrustPipeline records agent profile stats', async () => {
    await E.runTrustPipeline({
      agentId: 'new-agent',
      claim: 'Test', sourceType: 'sop', sourceLabel: 'Test',
      dataAgeHours: 1, dataValue: 100, claimedValue: 100,
      isPrediction: false, isEnterprise: false, isSocialMedia: false,
    });
    const profile = mockProfiles.get('new-agent')!;
    expect(profile).toBeTruthy();
    expect(profile.totalClaimsScored).toBe(1);
  });

});

// ─── Batch pipeline ─────────────────────────────────────────────────────────────

describe('Customer Trust — Batch', () => {

  test('trustPipelineBatch processes multiple inputs', async () => {
    const inputs = [
      {
        agentId: 'sales-ai',
        claim: 'First claim', sourceType: 'sop' as const, sourceLabel: 'SEC',
        dataAgeHours: 1, dataValue: 100, claimedValue: 100,
        isPrediction: false, isEnterprise: false, isSocialMedia: false,
      },
      {
        agentId: 'sales-ai',
        claim: 'Second claim', sourceType: 'analytics' as const, sourceLabel: 'Audit',
        dataAgeHours: 24, dataValue: 200, claimedValue: 200,
        isPrediction: false, isEnterprise: false, isSocialMedia: false,
      },
    ];
    const results = await E.trustPipelineBatch(inputs);
    expect(results.length).toBe(2);
    expect(results[0].claim.blocked).toBe(false);
    expect(results[1].claim.blocked).toBe(false);
  });

  test('trustPipelineBatch results have unique sessionIds', async () => {
    const inputs = [
      {
        agentId: 'a1',
        claim: 'A1', sourceType: 'sop' as const, sourceLabel: 'S1',
        dataAgeHours: 1, dataValue: 100, claimedValue: 100,
        isPrediction: false, isEnterprise: false, isSocialMedia: false,
      },
      {
        agentId: 'a2',
        claim: 'A2', sourceType: 'sop' as const, sourceLabel: 'S2',
        dataAgeHours: 1, dataValue: 200, claimedValue: 200,
        isPrediction: false, isEnterprise: false, isSocialMedia: false,
      },
    ];
    const results = await E.trustPipelineBatch(inputs);
    expect(results[0].sessionId).not.toBe(results[1].sessionId);
  });

});

// ─── Edge cases ─────────────────────────────────────────────────────────────────

describe('Customer Trust — Edge Cases', () => {

  test('scoreClaim with exact match gets maximum precision', () => {
    const r = Scorer.scoreClaim({
      claim: 'Revenue $10M', sourceType: 'sop', sourceLabel: 'SEC',
      dataAgeHours: 0, dataValue: 10_000_000, claimedValue: 10_000_000,
      isPrediction: false, crossReferenceValue: null,
    });
    expect(r.confidence.dataPrecision).toBe(1.0);
  });

  test('scoreClaim large dataValue mismatch gets low precision', () => {
    const r = Scorer.scoreClaim({
      claim: 'Revenue $10M', sourceType: 'sop', sourceLabel: 'SEC',
      dataAgeHours: 0, dataValue: 10_000_000, claimedValue: 100_000_000,
      isPrediction: false, crossReferenceValue: null,
    });
    expect(r.confidence.dataPrecision).toBeLessThan(0.17);
  });

  test('scoreClaim very stale data maxes recency penalty', () => {
    const r = Scorer.scoreClaim({
      claim: 'Test', sourceType: 'sop', sourceLabel: 'Test',
      dataAgeHours: 100_000, dataValue: 100, claimedValue: 100,
      isPrediction: false, crossReferenceValue: null,
    });
    expect(r.confidence.recencyPenalty).toBeCloseTo(0.99, 1);
  });

  test('generateCitation with URL sets sourceUrl', () => {
    const r = Citation.generateCitation({
      claim: 'Test', sourceType: 'sop',
      sourceId: 'src-001', sourceTitle: 'Test', sourceUrl: 'https://example.com',
    });
    expect(r.citations[0].sourceUrl).toBe('https://example.com');
  });

  test('formatConfidenceMessage empty for empty mode string', () => {
    const msg = Transparency.formatConfidenceMessage(0.5, '' as any);
    expect(msg).toBe('');
  });

  test('applyTransparency mode config is returned', () => {
    const r = Transparency.applyTransparency({
      mode: 'full', confidenceValue: 0.95,
      citationsInline: '', citationsAppendix: null,
      message: 'Test', isEnterprise: false, isSocialMedia: false,
    });
    expect(r.mode.mode).toBe('full');
    expect(r.mode.modeLabel).toBeTruthy();
  });

  test('applyTransparency with null appendix does not add appendix', () => {
    const r = Transparency.applyTransparency({
      mode: 'natural', confidenceValue: 0.95,
      citationsInline: '', citationsAppendix: null,
      message: 'Test', isEnterprise: false, isSocialMedia: false,
    });
    expect(r.enrichedMessage).not.toContain('\n\n');
  });

  test('runTrustPipeline unknown agentId creates profile', async () => {
    const r = await E.runTrustPipeline({
      agentId: 'brand-new-agent',
      claim: 'Hello', sourceType: 'sop', sourceLabel: 'Test',
      dataAgeHours: 0, dataValue: 1, claimedValue: 1,
      isPrediction: false, isEnterprise: false, isSocialMedia: false,
    });
    expect(r.claim.blocked).toBe(false);
    const profile = mockProfiles.get('brand-new-agent')!;
    expect(profile).toBeTruthy();
    expect(profile.totalClaimsScored).toBe(1);
  });

  test('runTrustPipeline wrong data value produces lower confidence', async () => {
    const r = await E.runTrustPipeline({
      agentId: 'sales-ai',
      claim: 'Revenue $10M', sourceType: 'sop', sourceLabel: 'SEC',
      dataAgeHours: 1, dataValue: 10_000_000, claimedValue: 1_000_000_000,
      isPrediction: false, isEnterprise: false, isSocialMedia: false,
    });
    expect(r.claim.confidence.value).toBeLessThan(0.5);
  });

});
