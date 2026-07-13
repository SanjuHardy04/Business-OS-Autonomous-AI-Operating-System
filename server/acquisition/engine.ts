import {
  type Channel, type Campaign, type CreativeVariant, type AcquisitionState,
  type ChannelPlatform, type CampaignStatus,
  ChannelSchema, CampaignSchema,
  computeCAC, computeROAS, computeROASScore, computeCACEfficiency,
  computeCTR, computeConversionRate, computeAllocationScore,
  linearAttribution, firstTouchAttribution, lastTouchAttribution,
  PAID_PLATFORMS, generateCampaignId, generateCreativeId,
} from './types';
import {
  getChannel, getAllChannels, updateChannel, getAllCampaigns,
  updateCampaign, getCreativesByCampaign, createCreative,
  updateCreative, createAttributionSession, addTouchpoint,
  recordConversion, getHealth, updateState,
} from './store';
import { getConfig } from './config';

export function allocateBudget(): { allocations: Record<string, number>; total: number } {
  const config = getConfig();
  const channels = getAllChannels().filter(c =>
    c.status === 'active' || c.status === 'testing'
  );
  if (channels.length === 0) return { allocations: {}, total: 0 };

  const channelsWithScore = channels.map(ch => {
    const actualCAC = computeCAC(ch.metrics.totalSpend, ch.metrics.totalConversions);
    const roas = computeROAS(ch.metrics.totalRevenue, ch.metrics.totalSpend);
    const cacEff = ch.config.targetCAC > 0 && actualCAC > 0
      ? computeCACEfficiency(ch.config.targetCAC, actualCAC)
      : ch.status === 'testing' ? 5 : 0;
    const score = computeAllocationScore(roas, cacEff);
    return { channel: ch, score, roas, cacEff };
  });

  const totalScore = channelsWithScore.reduce((s, c) => s + c.score, 0);
  const totalDailyBudget = config.totalDailyBudget;

  if (totalScore <= 0 || channelsWithScore.length === 0) {
    const equalShare = channels.length > 0 ? Math.floor(totalDailyBudget / channels.length) : 0;
    const allocations: Record<string, number> = {};
    for (const { channel } of channelsWithScore) {
      allocations[channel.id] = Math.max(equalShare, config.newChannelTestBudget);
    }
    updateState((state: AcquisitionState) => ({
      ...state,
      totalAllocated: totalDailyBudget,
      lastAllocationAt: new Date().toISOString(),
    }));
    return { allocations, total: totalDailyBudget };
  }

  const rawAllocations: Record<string, number> = {};
  for (const { channel, score } of channelsWithScore) {
    const rawShare = Math.floor((score / totalScore) * totalDailyBudget);
    rawAllocations[channel.id] = rawShare;
  }

  const minAlloc = Math.floor(totalDailyBudget * config.minChannelAllocation);
  const maxAlloc = Math.floor(totalDailyBudget * config.maxChannelAllocation);

  for (const ch of channelsWithScore) {
    rawAllocations[ch.channel.id] = Math.max(
      minAlloc,
      Math.min(maxAlloc, rawAllocations[ch.channel.id] ?? 0)
    );
  }

  const totalAllocated = Object.values(rawAllocations).reduce((s, v) => s + v, 0);
  const scaleFactor = totalAllocated > 0 ? totalDailyBudget / totalAllocated : 1;

  const allocations: Record<string, number> = {};
  for (const ch of channelsWithScore) {
    const scaled = Math.floor((rawAllocations[ch.channel.id] ?? 0) * scaleFactor);
    allocations[ch.channel.id] = Math.max(minAlloc, Math.min(maxAlloc, scaled));
  }

  updateState((state: AcquisitionState) => ({
    ...state,
    totalAllocated: totalDailyBudget,
    lastAllocationAt: new Date().toISOString(),
  }));

  return { allocations, total: totalDailyBudget };
}

export function evaluateChannelPerformance(channelId: string): {
  shouldKill: boolean;
  shouldPause: boolean;
  reason: string;
} {
  const channel = getChannel(channelId);
  if (!channel) return { shouldKill: false, shouldPause: false, reason: 'channel_not_found' };

  const config = getConfig();
  const roas = computeROAS(channel.metrics.totalRevenue, channel.metrics.totalSpend);
  const cac = computeCAC(channel.metrics.totalSpend, channel.metrics.totalConversions);

  if (channel.status === 'testing') {
    const daysActive = channel.lastRunAt
      ? Math.floor((Date.now() - new Date(channel.lastRunAt).getTime()) / 86400000)
      : 0;
    if (daysActive >= config.newChannelTestDays && roas < config.autokillROAS) {
      return { shouldKill: true, shouldPause: false, reason: `test_roas_below_threshold:${roas}` };
    }
    return { shouldKill: false, shouldPause: false, reason: 'still_testing' };
  }

  if (channel.status !== 'active') {
    return { shouldKill: false, shouldPause: false, reason: 'not_active' };
  }

  if (channel.type === 'paid') {
    if (channel.metrics.totalSpend > 0 && roas < config.autokillROAS) {
      const daysSinceRun = channel.lastRunAt
        ? Math.floor((Date.now() - new Date(channel.lastRunAt).getTime()) / 86400000)
        : 999;
      if (daysSinceRun >= config.autokillDays) {
        return { shouldKill: true, shouldPause: false, reason: `roas_below_threshold_${config.autokillDays}_days:${roas}` };
      }
    }

    if (channel.metrics.totalSpend > 0 && cac > channel.config.targetCAC * 3 && channel.metrics.totalConversions >= 10) {
      return { shouldKill: false, shouldPause: true, reason: `cac_3x_target:${cac}` };
    }
  }

  return { shouldKill: false, shouldPause: false, reason: 'healthy' };
}

export function killUnderperformingChannels(): string[] {
  const channels = getAllChannels();
  const killed: string[] = [];
  for (const ch of channels) {
    const eval_ = evaluateChannelPerformance(ch.id);
    if (eval_.shouldKill) {
      updateChannel(ch.id, { status: 'killed' });
      killed.push(ch.id);
    } else if (eval_.shouldPause) {
      updateChannel(ch.id, { status: 'paused' });
    }
  }
  return killed;
}

export function launchCampaign(campaignId: string): Campaign | null {
  const campaign = getAllCampaigns().find(c => c.id === campaignId);
  if (!campaign) return null;
  if (campaign.status !== 'draft' && campaign.status !== 'approved') return null;

  const channel = getChannel(campaign.channelId);
  if (!channel) return null;

  const now = new Date().toISOString();
  const updated = updateCampaign(campaignId, {
    status: 'launched',
    launchedAt: now,
    schedule: {
      ...campaign.schedule,
      startAt: campaign.schedule.startAt ?? now,
    },
  });

  if (channel.status === 'pending_setup') {
    updateChannel(channel.id, { status: 'active', lastRunAt: now });
  }

  return updated;
}

export function completeCampaign(campaignId: string): Campaign | null {
  const campaign = getAllCampaigns().find(c => c.id === campaignId);
  if (!campaign) return null;
  const now = new Date().toISOString();
  return updateCampaign(campaignId, {
    status: 'completed',
    completedAt: now,
  });
}

export function killCampaign(campaignId: string): Campaign | null {
  const campaign = getAllCampaigns().find(c => c.id === campaignId);
  if (!campaign) return null;
  return updateCampaign(campaignId, {
    status: 'killed',
    completedAt: new Date().toISOString(),
  });
}

export function analyzeCreativePerformance(campaignId: string): {
  winnerId: string | null;
  loserIds: string[];
  results: Array<{ creativeId: string; ctr: number; conversionRate: number; verdict: 'winner' | 'loser' | 'testing' }>;
} {
  const creatives = getCreativesByCampaign(campaignId);
  if (creatives.length === 0) {
    return { winnerId: null, loserIds: [], results: [] };
  }

  const results = creatives.map(cr => {
    const ctr = computeCTR(cr.metrics.impressions, cr.metrics.clicks);
    const convRate = computeConversionRate(cr.metrics.clicks, cr.metrics.conversions);

    let verdict: 'winner' | 'loser' | 'testing';
    if (cr.metrics.impressions < 500) {
      verdict = 'testing';
    } else {
      const allCtr = creatives
        .filter(c => c.id !== cr.id && c.metrics.impressions >= 500)
        .map(c => computeCTR(c.metrics.impressions, c.metrics.clicks));
      const medianOtherCtr = allCtr.length > 0
        ? allCtr.sort((a, b) => a - b)[Math.floor(allCtr.length / 2)]
        : ctr;
      verdict = ctr > medianOtherCtr * 1.5 ? 'winner' :
        ctr < medianOtherCtr * 0.5 ? 'loser' : 'testing';
    }

    return { creativeId: cr.id, ctr, conversionRate: convRate, verdict };
  });

  const winner = results.find(r => r.verdict === 'winner');
  const losers = results.filter(r => r.verdict === 'loser');

  for (const r of results) {
    if (r.verdict !== 'testing') {
      updateCreative(r.creativeId, { status: r.verdict === 'winner' ? 'winner' : 'loser' });
    }
  }

  return {
    winnerId: winner?.creativeId ?? null,
    loserIds: losers.map(l => l.creativeId),
    results,
  };
}

export function generateCreativeVariants(
  campaignId: string,
  baseHeadline: string,
  baseBody: string,
  baseCta: string,
  imagePrompt?: string,
  count?: number,
): CreativeVariant[] {
  const config = getConfig();
  const numVariants = count ?? config.creativeVariantsPerCampaign;

  const triggerVariants: Array<{
    headline: string; body: string; cta: string; triggers: string[];
  }> = [];

  const triggerSet = [
    { triggers: ['social_proof'], headline: `Join ${Math.floor(Math.random() * 9000 + 1000)} Happy Customers`, body: baseBody, cta: baseCta },
    { triggers: ['urgency'], headline: `Limited Time Offer — ${Math.floor(Math.random() * 7 + 1)} Days Left`, body: baseBody, cta: 'Act Now' },
    { triggers: ['loss_aversion'], headline: 'Don\'t Miss Out on This Opportunity', body: baseBody, cta: 'Secure Your Spot' },
    { triggers: ['authority'], headline: 'Trusted by Industry Leaders', body: baseBody, cta: baseCta },
    { triggers: ['storytelling'], headline: 'How One Customer Transformed Their Business', body: `Read their story: ${baseBody}`, cta: 'Read More' },
    { triggers: ['scarcity'], headline: 'Only ${Math.floor(Math.random() * 20 + 5)} Spots Remaining', body: baseBody, cta: 'Reserve Now' },
    { triggers: ['reciprocity'], headline: 'Get Your Free Guide Today', body: baseBody, cta: 'Download Free' },
    { triggers: ['commitment'], headline: 'Start Your Journey Today', body: baseBody, cta: 'Get Started' },
    { triggers: ['liking'], headline: 'Join a Community of Like-Minded Professionals', body: baseBody, cta: 'Join Free' },
  ];

  for (let i = 0; i < numVariants; i++) {
    const tpl = triggerSet[i % triggerSet.length];
    triggerVariants.push({
      headline: tpl.headline,
      body: tpl.body,
      cta: tpl.cta,
      triggers: tpl.triggers,
    });
  }

  const creatives: CreativeVariant[] = [];
  for (const variant of triggerVariants) {
    const cr = createCreative(
      campaignId,
      variant.headline,
      variant.body,
      variant.cta,
      imagePrompt,
      variant.triggers,
    );
    creatives.push(cr);
  }

  return creatives;
}

export function processConversion(
  sessionId: string,
  userId: string,
  revenue: number,
  channel: ChannelPlatform,
  campaignId: string,
): {
  session: any;
  attributed: Record<string, number>;
} {
  addTouchpoint(sessionId, channel, campaignId, '', 'click');
  const session = recordConversion(sessionId, revenue);
  if (!session) return { session: null, attributed: {} };

  const config = getConfig();
  let attributed: Map<string, number>;
  switch (config.attributionModel) {
    case 'first_touch':
      attributed = firstTouchAttribution(session.touchpoints, revenue);
      break;
    case 'last_touch':
      attributed = lastTouchAttribution(session.touchpoints, revenue);
      break;
    default:
      attributed = linearAttribution(session.touchpoints, revenue);
  }

  const channelAttribution: Record<string, number> = {};
  for (const [ch, rev] of attributed) {
    channelAttribution[ch] = rev;
  }

  return { session, attributed: channelAttribution };
}

export function checkFloodProtection(recentConversions: number): boolean {
  const config = getConfig();

  const state = (() => {
    let result: AcquisitionState | null = null;
    updateState((s) => {
      result = s;
      return s;
    });
    return result;
  })();

  if (!state) return false;

  if (state.floodProtectionUntil) {
    const until = new Date(state.floodProtectionUntil).getTime();
    if (Date.now() < until) return true;
    updateState((s) => ({ ...s, floodProtectionUntil: null }));
    return false;
  }

  return false;
}

export function getAcquisitionScore(): number {
  const channels = getAllChannels().filter(c => c.status === 'active' || c.status === 'testing');
  if (channels.length === 0) return 5;

  const totalScore = channels.reduce((sum, ch) => {
    const targetCAC = ch.config.targetCAC || 50000;
    const actualCAC = computeCAC(ch.metrics.totalSpend, ch.metrics.totalConversions);
    const cacEff = computeCACEfficiency(targetCAC, actualCAC <= 0 ? targetCAC : actualCAC);
    const roas = computeROAS(ch.metrics.totalRevenue, ch.metrics.totalSpend);
    const roasScore = computeROASScore(roas);
    return sum + (cacEff * 0.25) + (roasScore * 0.25);
  }, 0);

  const avgScore = totalScore / channels.length;

  const activeCount = channels.filter(c => c.status === 'active').length;
  const divScore = Math.min(10, activeCount * 1.5);

  const organicCount = channels.filter(c => c.type === 'organic' && c.status === 'active').length;
  const organicScore = Math.min(10, organicCount * 2);

  const healthScore = (avgScore * 0.25) + (divScore * 0.15) + (organicScore * 0.20);

  return Math.round(healthScore * 10) / 10;
}

export function getChannelSummary(channelId: string): Record<string, unknown> | null {
  const channel = getChannel(channelId);
  if (!channel) return null;

  const roas = computeROAS(channel.metrics.totalRevenue, channel.metrics.totalSpend);
  const cac = computeCAC(channel.metrics.totalSpend, channel.metrics.totalConversions);
  const ctr = computeCTR(channel.metrics.totalImpressions, channel.metrics.totalClicks);
  const convRate = computeConversionRate(channel.metrics.totalClicks, channel.metrics.totalConversions);

  return {
    id: channel.id,
    platform: channel.platform,
    name: channel.name,
    type: channel.type,
    status: channel.status,
    dailyBudget: channel.config.dailyBudget,
    totalSpend: channel.metrics.totalSpend,
    totalConversions: channel.metrics.totalConversions,
    totalRevenue: channel.metrics.totalRevenue,
    cac,
    roas,
    ctr,
    conversionRate: convRate,
    lastRunAt: channel.lastRunAt,
  };
}

export function recordChannelMetrics(
  channelId: string,
  spend: number,
  conversions: number,
  revenue: number,
  impressions: number,
  clicks: number,
): Channel | null {
  const channel = getChannel(channelId);
  if (!channel) return null;

  const updatedMetrics = {
    totalSpend: channel.metrics.totalSpend + spend,
    totalConversions: channel.metrics.totalConversions + conversions,
    totalRevenue: channel.metrics.totalRevenue + revenue,
    totalImpressions: channel.metrics.totalImpressions + impressions,
    totalClicks: channel.metrics.totalClicks + clicks,
    last7DaySpend: spend,
    last7DayConversions: conversions,
    last7DayRevenue: revenue,
  };

  const updated = updateChannel(channelId, {
    metrics: updatedMetrics,
    lastRunAt: new Date().toISOString(),
  });

  if (updated) {
    updateState((state: AcquisitionState) => ({
      ...state,
      totalSpent: state.totalSpent + spend,
      totalConversions: state.totalConversions + conversions,
      totalRevenue: state.totalRevenue + revenue,
    }));
  }

  return updated;
}

export { getHealth };
