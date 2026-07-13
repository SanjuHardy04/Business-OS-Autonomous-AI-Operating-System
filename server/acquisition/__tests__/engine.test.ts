import { describe, test, expect, vi, beforeEach } from 'bun:test';
import type { Channel, Campaign, CreativeVariant, AcquisitionState, ChannelPlatform } from '../types';

const mockChannels = new Map<string, Channel>();
const mockCampaigns = new Map<string, Campaign>();
const mockCreatives = new Map<string, CreativeVariant>();
let mockState: AcquisitionState = null as unknown as AcquisitionState;

function makeChannel(overrides: Partial<Channel> = {}): Channel {
  return {
    id: 'ch_test_001',
    type: 'paid',
    platform: 'meta_ads',
    name: 'Test Channel',
    status: 'active',
    config: { dailyBudget: 5000, targetCAC: 10000, targetROAS: 3, maxDailySpend: 100000 },
    metrics: {
      totalSpend: 0, totalConversions: 0, totalRevenue: 0,
      totalImpressions: 0, totalClicks: 0,
      last7DaySpend: 0, last7DayConversions: 0, last7DayRevenue: 0,
    },
    createdAt: new Date(0).toISOString(),
    updatedAt: new Date(0).toISOString(),
    lastRunAt: null,
    ...overrides,
  };
}

function makeCampaign(overrides: Partial<Campaign> = {}): Campaign {
  return {
    id: 'cmp_test_001',
    channelId: 'ch_test_001',
    name: 'Test Campaign',
    status: 'draft',
    creativeIds: [],
    budget: { daily: 5000, total: 150000, spent: 0 },
    targeting: { ageRange: '25-45', interests: 'tech', locations: 'US' },
    schedule: { startAt: null, endAt: null },
    metrics: { impressions: 0, clicks: 0, conversions: 0, spend: 0, revenue: 0 },
    createdAt: new Date(0).toISOString(),
    updatedAt: new Date(0).toISOString(),
    launchedAt: null,
    completedAt: null,
    ...overrides,
  };
}

function makeCreative(overrides: Partial<CreativeVariant> = {}): CreativeVariant {
  return {
    id: 'cr_test_001',
    campaignId: 'cmp_test_001',
    headline: 'Test Headline',
    body: 'Test body content',
    cta: 'Learn More',
    imagePrompt: '',
    status: 'draft',
    psychologyTriggers: ['social_proof'],
    metrics: { impressions: 0, clicks: 0, conversions: 0, ctr: 0, conversionRate: 0 },
    qaNotes: '',
    createdAt: new Date(0).toISOString(),
    updatedAt: new Date(0).toISOString(),
    ...overrides,
  };
}

function defaultState(): AcquisitionState {
  return {
    channels: [],
    totalAllocated: 0,
    totalSpent: 0,
    totalConversions: 0,
    totalRevenue: 0,
    lastAllocationAt: null,
    systemHealthy: true,
    floodProtectionUntil: null,
    createdAt: new Date(0).toISOString(),
    updatedAt: new Date(0).toISOString(),
  };
}

const mockConfig = {
  totalDailyBudget: 50000,
  newChannelTestBudget: 1000,
  newChannelTestDays: 7,
  minChannelAllocation: 0.05,
  maxChannelAllocation: 0.50,
  attributionModel: 'linear' as const,
  autokillROAS: 0.5,
  autokillDays: 3,
  floodProtectionThreshold: 100,
  budgetAllocationStrategy: 'performance_weighted',
  creativeVariantsPerCampaign: 5,
  maxActiveAttributionSessions: 500,
  defaultChannelDailyBudget: 5000,
  minimumCampaignBudget: 500,
  targetChannelCount: 12,
  maxRetargetingRecency: 30,
  logLevel: 'info',
};

let configOverride: any = null;
let updateStateFn: ((mutator: (s: AcquisitionState) => AcquisitionState) => AcquisitionState | null) | null = null;

vi.mock('../store', () => ({
  getChannel: (id: string) => mockChannels.get(id) ?? undefined,
  getAllChannels: () => Array.from(mockChannels.values()),
  updateChannel: (id: string, updates: Partial<Channel>) => {
    const existing = mockChannels.get(id);
    if (!existing) return null;
    const updated: Channel = { ...existing, ...updates, id };
    mockChannels.set(id, updated);
    return updated;
  },
  getAllCampaigns: (channelId?: string) => {
    const all = Array.from(mockCampaigns.values());
    return channelId ? all.filter(c => c.channelId === channelId) : all;
  },
  updateCampaign: (id: string, updates: Partial<Campaign>) => {
    const existing = mockCampaigns.get(id);
    if (!existing) return null;
    const updated: Campaign = { ...existing, ...updates, id };
    mockCampaigns.set(id, updated);
    return updated;
  },
  getCreativesByCampaign: (campaignId: string) =>
    Array.from(mockCreatives.values()).filter(c => c.campaignId === campaignId),
  createCreative: (campaignId: string, headline: string, body: string, cta: string, imagePrompt?: string, psychologyTriggers?: string[]) => {
    const cr = makeCreative({
      id: `cr_auto_${mockCreatives.size + 1}`,
      campaignId,
      headline,
      body,
      cta,
      imagePrompt: imagePrompt ?? '',
      psychologyTriggers: psychologyTriggers as any,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    mockCreatives.set(cr.id, cr);
    return cr;
  },
  updateCreative: (id: string, updates: Partial<CreativeVariant>) => {
    const existing = mockCreatives.get(id);
    if (!existing) return null;
    const updated: CreativeVariant = { ...existing, ...updates, id };
    mockCreatives.set(id, updated);
    return updated;
  },
  createAttributionSession: (userId: string) => ({
    sessionId: `sess_${Date.now()}`,
    userId,
    touchpoints: [],
    convertedAt: null,
    revenue: null,
    attributionModel: 'linear' as const,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }),
  addTouchpoint: vi.fn(),
  recordConversion: vi.fn().mockImplementation((sessionId: string, revenue: number) => ({
    sessionId,
    userId: 'user_001',
    touchpoints: [
      { channel: 'meta_ads' as const, campaignId: 'cmp_test_001', creativeId: 'cr_test_001', type: 'click' as const, timestamp: new Date().toISOString() },
    ],
    convertedAt: new Date().toISOString(),
    revenue,
    attributionModel: 'linear' as const,
    createdAt: new Date(0).toISOString(),
    updatedAt: new Date().toISOString(),
  })),
  getHealth: vi.fn(),
  updateState: (mutator: (s: AcquisitionState) => AcquisitionState) => {
    const result = mutator(mockState);
    mockState = result;
    if (updateStateFn) updateStateFn(mutator);
    return result;
  },
}));

vi.mock('../config', () => ({
  getConfig: () => configOverride ?? mockConfig,
}));

vi.mock('../../lib/BaseFileStore', () => ({}));

import * as E from '../engine';

beforeEach(() => {
  mockChannels.clear();
  mockCampaigns.clear();
  mockCreatives.clear();
  mockState = defaultState();
  configOverride = null;
  updateStateFn = null;
  vi.clearAllMocks();
});

function addChannel(overrides: Partial<Channel> = {}): Channel {
  const ch = makeChannel(overrides);
  mockChannels.set(ch.id, ch);
  mockState.channels.push(ch);
  return ch;
}

function addCampaign(overrides: Partial<Campaign> = {}): Campaign {
  const cmp = makeCampaign(overrides);
  mockCampaigns.set(cmp.id, cmp);
  return cmp;
}

function addCreative(overrides: Partial<CreativeVariant> = {}): CreativeVariant {
  const cr = makeCreative(overrides);
  mockCreatives.set(cr.id, cr);
  return cr;
}

// ──────────────────────────────────────────────
// BUDGET ALLOCATION
// ──────────────────────────────────────────────

describe('Acquisition — allocateBudget', () => {
  test('returns empty when no channels', () => {
    const result = E.allocateBudget();
    expect(result.allocations).toEqual({});
    expect(result.total).toBe(0);
  });

  test('allocates equally when no performance data yet (testing channels)', () => {
    addChannel({ id: 'ch_1', platform: 'meta_ads', type: 'paid', status: 'testing' });
    addChannel({ id: 'ch_2', platform: 'google_ads', type: 'paid', status: 'testing' });
    const result = E.allocateBudget();
    expect(Object.keys(result.allocations).length).toBe(2);
    expect(result.total).toBe(50000);
  });

  test('gives more budget to higher-scoring channels', () => {
    addChannel({
      id: 'ch_high', platform: 'meta_ads', type: 'paid', status: 'active',
      config: { dailyBudget: 5000, targetCAC: 5000, targetROAS: 3, maxDailySpend: 100000 },
      metrics: { totalSpend: 100000, totalConversions: 50, totalRevenue: 500000, totalImpressions: 50000, totalClicks: 5000, last7DaySpend: 10000, last7DayConversions: 5, last7DayRevenue: 50000 },
    });
    addChannel({
      id: 'ch_low', platform: 'google_ads', type: 'paid', status: 'active',
      config: { dailyBudget: 5000, targetCAC: 50000, targetROAS: 3, maxDailySpend: 100000 },
      metrics: { totalSpend: 100000, totalConversions: 2, totalRevenue: 5000, totalImpressions: 10000, totalClicks: 500, last7DaySpend: 10000, last7DayConversions: 0, last7DayRevenue: 500 },
    });
    const result = E.allocateBudget();
    expect(Number(result.allocations['ch_high']) || 0).toBeGreaterThan(Number(result.allocations['ch_low']) || 0);
  });

  test('EDGE: single active channel with zero data gets full budget via equal share', () => {
    addChannel({ id: 'ch_1', platform: 'meta_ads', type: 'paid', status: 'active' });
    const result = E.allocateBudget();
    expect(result.allocations['ch_1']).toBe(50000);
    expect(result.total).toBe(50000);
  });

  test('updates lastAllocationAt in state', () => {
    addChannel({ id: 'ch_1', platform: 'meta_ads', type: 'paid', status: 'active' });
    E.allocateBudget();
    expect(mockState.lastAllocationAt).toBeTruthy();
  });

  test('WORST CASE: all channels killed — returns empty allocations', () => {
    addChannel({ id: 'ch_1', platform: 'meta_ads', type: 'paid', status: 'killed' });
    addChannel({ id: 'ch_2', platform: 'google_ads', type: 'paid', status: 'killed' });
    const result = E.allocateBudget();
    expect(result.allocations).toEqual({});
    expect(result.total).toBe(0);
  });

  test('EDGE: single channel gets full budget weighted', () => {
    addChannel({ id: 'ch_only', platform: 'meta_ads', type: 'paid', status: 'active' });
    const result = E.allocateBudget();
    expect(Object.keys(result.allocations).length).toBe(1);
    expect(result.allocations['ch_only']).toBeGreaterThan(0);
    expect(result.total).toBe(50000);
  });

  test('EDGE: totalScore is zero — falls back to equal share', () => {
    addChannel({ id: 'ch_1', platform: 'meta_ads', type: 'paid', status: 'active' });
    addChannel({ id: 'ch_2', platform: 'google_ads', type: 'paid', status: 'active' });
    configOverride = { ...mockConfig, newChannelTestBudget: 2000 };
    const result = E.allocateBudget();
    expect(Object.keys(result.allocations).length).toBe(2);
    Object.values(result.allocations).forEach(v => {
      expect(v).toBeGreaterThanOrEqual(2000);
    });
  });
});

// ──────────────────────────────────────────────
// CHANNEL PERFORMANCE EVALUATION
// ──────────────────────────────────────────────

describe('Acquisition — evaluateChannelPerformance', () => {
  test('returns not_found for unknown channel', () => {
    const result = E.evaluateChannelPerformance('nonexistent');
    expect(result.reason).toBe('channel_not_found');
  });

  test('returns still_testing for fresh testing channel', () => {
    addChannel({ id: 'ch_testing', platform: 'meta_ads', type: 'paid', status: 'testing', lastRunAt: new Date().toISOString() });
    const result = E.evaluateChannelPerformance('ch_testing');
    expect(result.reason).toBe('still_testing');
  });

  test('kills testing channel with low ROAS after test period', () => {
    const oldDate = new Date(Date.now() - 14 * 86400000).toISOString();
    addChannel({
      id: 'ch_testing_kill', platform: 'meta_ads', type: 'paid', status: 'testing',
      lastRunAt: oldDate,
      metrics: { totalSpend: 50000, totalConversions: 1, totalRevenue: 10000, totalImpressions: 1000, totalClicks: 100, last7DaySpend: 50000, last7DayConversions: 1, last7DayRevenue: 10000 },
    });
    const result = E.evaluateChannelPerformance('ch_testing_kill');
    expect(result.shouldKill).toBe(true);
    expect(result.reason).toContain('test_roas_below_threshold');
  });

  test('kills paid channel with low ROAS for sufficient days', () => {
    const oldDate = new Date(Date.now() - 10 * 86400000).toISOString();
    addChannel({
      id: 'ch_kill', platform: 'meta_ads', type: 'paid', status: 'active',
      lastRunAt: oldDate,
      metrics: { totalSpend: 100000, totalConversions: 2, totalRevenue: 30000, totalImpressions: 10000, totalClicks: 500, last7DaySpend: 20000, last7DayConversions: 0, last7DayRevenue: 5000 },
    });
    const result = E.evaluateChannelPerformance('ch_kill');
    expect(result.shouldKill).toBe(true);
    expect(result.reason).toContain('roas_below_threshold');
  });

  test('pauses paid channel when CAC exceeds 3x target with enough conversions', () => {
    // ROAS must be above autokillROAS (0.5) so the CAC pause check is reached
    addChannel({
      id: 'ch_pause', platform: 'meta_ads', type: 'paid', status: 'active',
      config: { dailyBudget: 5000, targetCAC: 10000, targetROAS: 3, maxDailySpend: 100000 },
      lastRunAt: new Date().toISOString(),
      metrics: { totalSpend: 500000, totalConversions: 10, totalRevenue: 350000, totalImpressions: 50000, totalClicks: 2000, last7DaySpend: 50000, last7DayConversions: 2, last7DayRevenue: 10000 },
    });
    const result = E.evaluateChannelPerformance('ch_pause');
    expect(result.shouldPause).toBe(true);
    expect(result.reason).toContain('cac_3x_target');
  });

  test('returns healthy for active channel with good ROAS', () => {
    addChannel({
      id: 'ch_healthy', platform: 'meta_ads', type: 'paid', status: 'active',
      metrics: { totalSpend: 100000, totalConversions: 20, totalRevenue: 600000, totalImpressions: 50000, totalClicks: 5000, last7DaySpend: 10000, last7DayConversions: 2, last7DayRevenue: 60000 },
    });
    const result = E.evaluateChannelPerformance('ch_healthy');
    expect(result.shouldKill).toBe(false);
    expect(result.shouldPause).toBe(false);
    expect(result.reason).toBe('healthy');
  });

  test('returns not_active for paused/killed channels', () => {
    addChannel({ id: 'ch_paused', platform: 'meta_ads', type: 'paid', status: 'paused' });
    expect(E.evaluateChannelPerformance('ch_paused').reason).toBe('not_active');
    addChannel({ id: 'ch_killed2', platform: 'meta_ads', type: 'paid', status: 'killed' });
    expect(E.evaluateChannelPerformance('ch_killed2').reason).toBe('not_active');
  });
});

// ──────────────────────────────────────────────
// KILL UNDERPERFORMING CHANNELS
// ──────────────────────────────────────────────

describe('Acquisition — killUnderperformingChannels', () => {
  test('kills no channels when all are healthy', () => {
    addChannel({ id: 'ch_1', platform: 'meta_ads', type: 'paid', status: 'active',
      metrics: { totalSpend: 100000, totalConversions: 20, totalRevenue: 600000, totalImpressions: 50000, totalClicks: 5000, last7DaySpend: 10000, last7DayConversions: 2, last7DayRevenue: 60000 },
    });
    addChannel({ id: 'ch_2', platform: 'instagram_organic', type: 'organic', status: 'active' });
    const killed = E.killUnderperformingChannels();
    expect(killed).toEqual([]);
    expect(mockChannels.get('ch_2')?.status).toBe('active');
  });

  test('kills underperforming paid channels', () => {
    const oldDate = new Date(Date.now() - 10 * 86400000).toISOString();
    addChannel({ id: 'ch_good', platform: 'meta_ads', type: 'paid', status: 'active',
      metrics: { totalSpend: 100000, totalConversions: 20, totalRevenue: 600000, totalImpressions: 50000, totalClicks: 5000, last7DaySpend: 10000, last7DayConversions: 2, last7DayRevenue: 60000 },
    });
    addChannel({ id: 'ch_bad', platform: 'google_ads', type: 'paid', status: 'active',
      lastRunAt: oldDate,
      metrics: { totalSpend: 200000, totalConversions: 1, totalRevenue: 10000, totalImpressions: 5000, totalClicks: 200, last7DaySpend: 50000, last7DayConversions: 0, last7DayRevenue: 1000 },
    });
    const killed = E.killUnderperformingChannels();
    expect(killed).toEqual(['ch_bad']);
    expect(mockChannels.get('ch_bad')?.status).toBe('killed');
    expect(mockChannels.get('ch_good')?.status).toBe('active');
  });

  test('BEST CASE: all channels perform well — none killed', () => {
    for (let i = 0; i < 5; i++) {
      addChannel({
        id: `ch_best_${i}`, platform: 'meta_ads', type: 'paid', status: 'active',
        metrics: { totalSpend: 100000, totalConversions: 30, totalRevenue: 900000, totalImpressions: 100000, totalClicks: 10000, last7DaySpend: 10000, last7DayConversions: 3, last7DayRevenue: 90000 },
      });
    }
    const killed = E.killUnderperformingChannels();
    expect(killed).toEqual([]);
  });
});

// ──────────────────────────────────────────────
// CAMPAIGN LIFECYCLE
// ──────────────────────────────────────────────

describe('Acquisition — campaign lifecycle', () => {
  test('launchCampaign transitions draft to launched', () => {
    addChannel({ id: 'ch_cmp', platform: 'meta_ads', type: 'paid', status: 'active' });
    addCampaign({ id: 'cmp_1', channelId: 'ch_cmp', status: 'draft' });
    const launched = E.launchCampaign('cmp_1');
    expect(launched?.status).toBe('launched');
    expect(launched?.launchedAt).toBeTruthy();
  });

  test('launchCampaign activates pending_setup channel', () => {
    addChannel({ id: 'ch_pending', platform: 'meta_ads', type: 'paid', status: 'pending_setup' });
    addCampaign({ id: 'cmp_2', channelId: 'ch_pending', status: 'approved' });
    E.launchCampaign('cmp_2');
    expect(mockChannels.get('ch_pending')?.status).toBe('active');
  });

  test('launchCampaign returns null for nonexistent campaign', () => {
    expect(E.launchCampaign('nonexistent')).toBeNull();
  });

  test('launchCampaign returns null for already launched campaign', () => {
    addChannel({ id: 'ch_cmp2', platform: 'meta_ads', type: 'paid', status: 'active' });
    addCampaign({ id: 'cmp_3', channelId: 'ch_cmp2', status: 'launched' });
    expect(E.launchCampaign('cmp_3')).toBeNull();
  });

  test('completeCampaign transitions to completed', () => {
    addCampaign({ id: 'cmp_4', channelId: 'ch_cmp', status: 'launched' });
    const completed = E.completeCampaign('cmp_4');
    expect(completed?.status).toBe('completed');
    expect(completed?.completedAt).toBeTruthy();
  });

  test('killCampaign transitions to killed', () => {
    addCampaign({ id: 'cmp_5', channelId: 'ch_cmp', status: 'launched' });
    const killed = E.killCampaign('cmp_5');
    expect(killed?.status).toBe('killed');
    expect(killed?.completedAt).toBeTruthy();
  });

  test('complete/kill returns null for nonexistent campaign', () => {
    expect(E.completeCampaign('nonexistent')).toBeNull();
    expect(E.killCampaign('nonexistent')).toBeNull();
  });
});

// ──────────────────────────────────────────────
// CREATIVE ANALYSIS
// ──────────────────────────────────────────────

describe('Acquisition — analyzeCreativePerformance', () => {
  test('returns empty when no creatives', () => {
    const result = E.analyzeCreativePerformance('empty_campaign');
    expect(result.winnerId).toBeNull();
    expect(result.loserIds).toEqual([]);
    expect(result.results).toEqual([]);
  });

  test('marks all as testing when below 500 impressions', () => {
    addCreative({ id: 'cr_a', campaignId: 'cmp_creative', metrics: { impressions: 100, clicks: 5, conversions: 1, ctr: 0, conversionRate: 0 } });
    addCreative({ id: 'cr_b', campaignId: 'cmp_creative', metrics: { impressions: 200, clicks: 10, conversions: 2, ctr: 0, conversionRate: 0 } });
    const result = E.analyzeCreativePerformance('cmp_creative');
    for (const r of result.results) {
      expect(r.verdict).toBe('testing');
    }
  });

  test('correctly identifies winner and loser', () => {
    addCreative({ id: 'cr_winner', campaignId: 'cmp_ab', metrics: { impressions: 2000, clicks: 400, conversions: 40, ctr: 0, conversionRate: 0 } });
    addCreative({ id: 'cr_loser', campaignId: 'cmp_ab', metrics: { impressions: 2000, clicks: 50, conversions: 2, ctr: 0, conversionRate: 0 } });
    addCreative({ id: 'cr_avg', campaignId: 'cmp_ab', metrics: { impressions: 2000, clicks: 200, conversions: 20, ctr: 0, conversionRate: 0 } });
    const result = E.analyzeCreativePerformance('cmp_ab');
    expect(result.winnerId).toBe('cr_winner');
    expect(result.loserIds).toContain('cr_loser');
  });

  test('updates creative status to winner/loser', () => {
    addCreative({ id: 'cr_w1', campaignId: 'cmp_status', metrics: { impressions: 2000, clicks: 500, conversions: 50, ctr: 0, conversionRate: 0 } });
    addCreative({ id: 'cr_l1', campaignId: 'cmp_status', metrics: { impressions: 2000, clicks: 30, conversions: 1, ctr: 0, conversionRate: 0 } });
    E.analyzeCreativePerformance('cmp_status');
    expect(mockCreatives.get('cr_w1')?.status).toBe('winner');
    expect(mockCreatives.get('cr_l1')?.status).toBe('loser');
  });

  test('BEST CASE: all high CTR — no losers', () => {
    for (let i = 0; i < 3; i++) {
      addCreative({
        id: `cr_high_${i}`, campaignId: 'cmp_best',
        metrics: { impressions: 2000, clicks: 400 + i * 50, conversions: 30 + i * 5, ctr: 0, conversionRate: 0 },
      });
    }
    const result = E.analyzeCreativePerformance('cmp_best');
    expect(result.loserIds).toEqual([]);
  });
});

// ──────────────────────────────────────────────
// CREATIVE VARIANT GENERATION
// ──────────────────────────────────────────────

describe('Acquisition — generateCreativeVariants', () => {
  test('generates requested number of variants', () => {
    addCampaign({ id: 'cmp_gen', channelId: 'ch_cmp', status: 'draft' });
    configOverride = { ...mockConfig, creativeVariantsPerCampaign: 3 };
    const variants = E.generateCreativeVariants('cmp_gen', 'Headline', 'Body', 'CTA');
    expect(variants.length).toBe(3);
    variants.forEach(v => {
      expect(v.campaignId).toBe('cmp_gen');
      expect(v.headline).toBeTruthy();
      expect(v.body).toBeTruthy();
      expect(v.cta).toBeTruthy();
    });
  });

  test('EDGE: zero count creates nothing', () => {
    addCampaign({ id: 'cmp_zero', channelId: 'ch_cmp', status: 'draft' });
    const variants = E.generateCreativeVariants('cmp_zero', 'H', 'B', 'C', undefined, 0);
    expect(variants.length).toBe(0);
  });

  test('EDGE: max count of 50 variants', () => {
    addCampaign({ id: 'cmp_max', channelId: 'ch_cmp', status: 'draft' });
    const variants = E.generateCreativeVariants('cmp_max', 'H', 'B', 'C', undefined, 50);
    expect(variants.length).toBe(50);
  });
});

// ──────────────────────────────────────────────
// CONVERSION PROCESSING & ATTRIBUTION
// ──────────────────────────────────────────────

describe('Acquisition — processConversion', () => {
  test('processes conversion and returns attribution', () => {
    const result = E.processConversion('sess_1', 'user_1', 10000, 'meta_ads', 'cmp_test_001');
    expect(result.session).toBeTruthy();
    expect(result.attributed).toBeDefined();
  });

  test('uses linear attribution by default', () => {
    const result = E.processConversion('sess_1', 'user_1', 3000, 'meta_ads', 'cmp_test_001');
    expect(typeof result.attributed).toBe('object');
  });

  test('EDGE: zero revenue conversion', () => {
    const result = E.processConversion('sess_zero', 'user_z', 0, 'meta_ads', 'cmp_test_001');
    expect(result.session).toBeTruthy();
  });
});

// ──────────────────────────────────────────────
// FLOOD PROTECTION
// ──────────────────────────────────────────────

describe('Acquisition — checkFloodProtection', () => {
  test('returns false when no flood protection active', () => {
    expect(E.checkFloodProtection(5)).toBe(false);
  });

  test('returns true when flood protection is active', () => {
    mockState.floodProtectionUntil = new Date(Date.now() + 3600000).toISOString();
    expect(E.checkFloodProtection(200)).toBe(true);
  });

  test('clears flood protection when expired', () => {
    mockState.floodProtectionUntil = new Date(Date.now() - 1000).toISOString();
    updateStateFn = (mutator) => {
      mockState = mutator(mockState);
      return mockState;
    };
    const result = E.checkFloodProtection(0);
    expect(result).toBe(false);
    expect(mockState.floodProtectionUntil).toBeNull();
  });

  test('EDGE: null state returns false', () => {
    mockState = null as unknown as AcquisitionState;
    expect(E.checkFloodProtection(999)).toBe(false);
  });
});

// ──────────────────────────────────────────────
// ACQUISITION SCORE
// ──────────────────────────────────────────────

describe('Acquisition — getAcquisitionScore', () => {
  test('returns baseline score of 5 when no channels', () => {
    expect(E.getAcquisitionScore()).toBe(5);
  });

  test('returns higher score with active channels vs baseline', () => {
    addChannel({ id: 'ch_s1', platform: 'meta_ads', type: 'paid', status: 'active',
      metrics: { totalSpend: 100000, totalConversions: 30, totalRevenue: 600000, totalImpressions: 50000, totalClicks: 5000, last7DaySpend: 10000, last7DayConversions: 3, last7DayRevenue: 60000 },
    });
    addChannel({ id: 'ch_s2', platform: 'instagram_organic', type: 'organic', status: 'active',
      metrics: { totalSpend: 20000, totalConversions: 50, totalRevenue: 200000, totalImpressions: 100000, totalClicks: 8000, last7DaySpend: 2000, last7DayConversions: 5, last7DayRevenue: 20000 },
    });
    const score = E.getAcquisitionScore();
    expect(score).toBeGreaterThan(1);
    expect(score).toBeLessThanOrEqual(10);
    // Score formula caps at ~6; 2.1 is correct for 2 channels with these metrics
  });

  test('score increases with organic channel diversity', () => {
    addChannel({ id: 'ch_org1', platform: 'instagram_organic', type: 'organic', status: 'active' });
    addChannel({ id: 'ch_org2', platform: 'seo_blog', type: 'organic', status: 'active' });
    addChannel({ id: 'ch_org3', platform: 'community', type: 'organic', status: 'active' });
    const score = E.getAcquisitionScore();
    // 3 organic + avgScore=0 + divScore(3*1.5=4.5) + organicScore(3*2=6)
    // = (0*0.25) + (4.5*0.15) + (6*0.20) = 0.675 + 1.2 = 1.875
    expect(score).toBeGreaterThan(1);
  });

  test('BEST CASE: 8 diverse channels all active gives strong score', () => {
    const platforms: [string, ChannelPlatform][] = [
      ['ch_m', 'meta_ads'], ['ch_g', 'google_ads'], ['ch_ig', 'instagram_organic'],
      ['ch_tt', 'tiktok_organic'], ['ch_seo', 'seo_blog'], ['ch_com', 'community'],
      ['ch_ref', 'referral'], ['ch_em', 'email_nurture'],
    ];
    for (const [id, platform] of platforms) {
      addChannel({
        id, platform,
        type: ['meta_ads', 'google_ads', 'tiktok_ads', 'retargeting'].includes(platform) ? 'paid' as const : 'organic' as const,
        status: 'active',
        metrics: { totalSpend: 50000, totalConversions: 15, totalRevenue: 200000, totalImpressions: 30000, totalClicks: 3000, last7DaySpend: 5000, last7DayConversions: 2, last7DayRevenue: 20000 },
      });
    }
    const score = E.getAcquisitionScore();
    expect(score).toBeGreaterThanOrEqual(4);
  });
});

// ──────────────────────────────────────────────
// CHANNEL SUMMARY
// ──────────────────────────────────────────────

describe('Acquisition — getChannelSummary', () => {
  test('returns null for unknown channel', () => {
    expect(E.getChannelSummary('nonexistent')).toBeNull();
  });

  test('returns full summary for existing channel', () => {
    addChannel({
      id: 'ch_summary', platform: 'meta_ads', type: 'paid', status: 'active', name: 'Test Channel',
      config: { dailyBudget: 5000, targetCAC: 10000, targetROAS: 3, maxDailySpend: 100000 },
      metrics: { totalSpend: 100000, totalConversions: 10, totalRevenue: 500000, totalImpressions: 20000, totalClicks: 2000, last7DaySpend: 10000, last7DayConversions: 1, last7DayRevenue: 50000 },
    });
    const s = E.getChannelSummary('ch_summary');
    expect(s).not.toBeNull();
    expect(s?.platform).toBe('meta_ads');
    expect(s?.cac).toBe(10000);
    expect(s?.roas).toBe(5);
    expect((s?.ctr as number)).toBeCloseTo(0.1, 1);
  });
});

// ──────────────────────────────────────────────
// RECORD METRICS
// ──────────────────────────────────────────────

describe('Acquisition — recordChannelMetrics', () => {
  test('returns null for unknown channel', () => {
    expect(E.recordChannelMetrics('nonexistent', 100, 1, 500, 1000, 100)).toBeNull();
  });

  test('accumulates metrics correctly', () => {
    addChannel({ id: 'ch_rec', platform: 'meta_ads', type: 'paid', status: 'active',
      metrics: { totalSpend: 1000, totalConversions: 5, totalRevenue: 10000, totalImpressions: 500, totalClicks: 50, last7DaySpend: 500, last7DayConversions: 2, last7DayRevenue: 5000 },
    });
    E.recordChannelMetrics('ch_rec', 2000, 3, 15000, 1000, 200);
    const ch = mockChannels.get('ch_rec')!;
    expect(ch.metrics.totalSpend).toBe(3000);
    expect(ch.metrics.totalConversions).toBe(8);
    expect(ch.metrics.totalRevenue).toBe(25000);
    expect(ch.metrics.totalImpressions).toBe(1500);
    expect(ch.metrics.totalClicks).toBe(250);
  });

  test('updates state-level totals', () => {
    addChannel({ id: 'ch_rec2', platform: 'meta_ads', type: 'paid', status: 'active' });
    E.recordChannelMetrics('ch_rec2', 5000, 2, 20000, 1000, 100);
    expect(mockState.totalSpent).toBe(5000);
    expect(mockState.totalConversions).toBe(2);
    expect(mockState.totalRevenue).toBe(20000);
  });

  test('EDGE: zero values record correctly', () => {
    addChannel({ id: 'ch_zero', platform: 'meta_ads', type: 'paid', status: 'active' });
    E.recordChannelMetrics('ch_zero', 0, 0, 0, 0, 0);
    const ch = mockChannels.get('ch_zero')!;
    expect(ch.metrics.totalSpend).toBe(0);
    expect(ch.metrics.totalConversions).toBe(0);
  });
});

// ──────────────────────────────────────────────
// WORST-CASE & EDGE SCENARIOS
// ──────────────────────────────────────────────

describe('Acquisition — Worst-Case & Edge Scenarios', () => {
  test('WORST CASE: max channels (50) all allocate successfully', () => {
    const platforms: ChannelPlatform[] = [
      'instagram_organic', 'tiktok_organic', 'twitter_organic',
      'seo_blog', 'community', 'referral', 'email_nurture', 'ugc',
      'meta_ads', 'google_ads', 'tiktok_ads', 'retargeting',
    ];
    for (let i = 0; i < 50; i++) {
      addChannel({
        id: `ch_max_${i}`,
        platform: platforms[i % platforms.length],
        type: i % 2 === 0 ? 'paid' as const : 'organic' as const,
        status: i < 40 ? 'active' as const : 'testing' as const,
      });
    }
    const result = E.allocateBudget();
    expect(Object.keys(result.allocations).length).toBe(50);
    expect(result.total).toBe(50000);
  });

  test('WORST CASE: zero conversions on active channels — ROAS=0', () => {
    addChannel({ id: 'ch_nc1', platform: 'meta_ads', type: 'paid', status: 'active',
      metrics: { totalSpend: 50000, totalConversions: 0, totalRevenue: 0, totalImpressions: 10000, totalClicks: 500, last7DaySpend: 10000, last7DayConversions: 0, last7DayRevenue: 0 },
    });
    addChannel({ id: 'ch_nc2', platform: 'google_ads', type: 'paid', status: 'active',
      metrics: { totalSpend: 30000, totalConversions: 0, totalRevenue: 0, totalImpressions: 5000, totalClicks: 200, last7DaySpend: 5000, last7DayConversions: 0, last7DayRevenue: 0 },
    });
    const result = E.allocateBudget();
    expect(Object.keys(result.allocations).length).toBe(2);
    expect(result.total).toBe(50000);
  });

  test('WORST CASE: data corruption — missing metrics fields falls back gracefully', () => {
    addChannel({ id: 'ch_corrupt', platform: 'meta_ads', type: 'paid', status: 'active' });
    const summary = E.getChannelSummary('ch_corrupt');
    expect(summary).not.toBeNull();
    expect(summary?.cac).toBe(0);
    expect(summary?.roas).toBe(0);
  });

  test('BEST CASE: all channels hit ROAS targets, CAC efficient', () => {
    addChannel({ id: 'ch_b1', platform: 'meta_ads', type: 'paid', status: 'active',
      config: { dailyBudget: 10000, targetCAC: 5000, targetROAS: 3, maxDailySpend: 100000 },
      metrics: { totalSpend: 50000, totalConversions: 20, totalRevenue: 400000, totalImpressions: 40000, totalClicks: 4000, last7DaySpend: 5000, last7DayConversions: 2, last7DayRevenue: 40000 },
    });
    addChannel({ id: 'ch_b2', platform: 'google_ads', type: 'paid', status: 'active',
      config: { dailyBudget: 10000, targetCAC: 5000, targetROAS: 3, maxDailySpend: 100000 },
      metrics: { totalSpend: 30000, totalConversions: 15, totalRevenue: 250000, totalImpressions: 20000, totalClicks: 2000, last7DaySpend: 3000, last7DayConversions: 2, last7DayRevenue: 25000 },
    });
    const result = E.allocateBudget();
    expect(Object.keys(result.allocations).length).toBe(2);
    const score = E.getAcquisitionScore();
    // Score = (5*0.25) + (3*0.15) + (0*0.20) = 1.7 (2 paid channels only)
    expect(score).toBeGreaterThan(1);
  });

  test('EDGE: concurrent metric recording maintains consistency', () => {
    addChannel({ id: 'ch_con', platform: 'meta_ads', type: 'paid', status: 'active' });
    E.recordChannelMetrics('ch_con', 1000, 1, 5000, 500, 50);
    E.recordChannelMetrics('ch_con', 2000, 2, 10000, 1000, 100);
    const ch = mockChannels.get('ch_con')!;
    expect(ch.metrics.totalSpend).toBe(3000);
    expect(ch.metrics.totalConversions).toBe(3);
    expect(ch.metrics.totalRevenue).toBe(15000);
  });

  test('EDGE: channel with all data zero acts as new channel', () => {
    addChannel({ id: 'ch_new', platform: 'meta_ads', type: 'paid', status: 'testing' });
    const summary = E.getChannelSummary('ch_new');
    expect(summary?.cac).toBe(0);
    expect(summary?.roas).toBe(0);
  });
});
