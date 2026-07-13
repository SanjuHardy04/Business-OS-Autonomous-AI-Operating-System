import { z } from 'zod';

export const ACQUISITION_STATE_FILE = 'acquisition-state.json';
export const ACQUISITION_CAMPAIGNS_FILE = 'acquisition-campaigns.json';
export const ACQUISITION_CREATIVES_FILE = 'acquisition-creatives.json';
export const ACQUISITION_ATTRIBUTION_FILE = 'acquisition-attribution.json';

export const MAX_CHANNELS = 50;
export const MAX_CAMPAIGNS_PER_CHANNEL = 20;
export const MAX_CREATIVES_PER_CAMPAIGN = 50;
export const MAX_ATTRIBUTION_SESSIONS = 10000;
export const MAX_TOUCHPOINTS_PER_SESSION = 10;

export const ChannelPlatformEnum = z.enum([
  'instagram_organic', 'tiktok_organic', 'twitter_organic',
  'seo_blog', 'community', 'referral', 'email_nurture', 'ugc',
  'meta_ads', 'google_ads', 'tiktok_ads', 'retargeting',
]);
export type ChannelPlatform = z.infer<typeof ChannelPlatformEnum>;

export const ChannelTypeEnum = z.enum(['organic', 'paid']);
export type ChannelType = z.infer<typeof ChannelTypeEnum>;

export const ChannelStatusEnum = z.enum([
  'active', 'paused', 'testing', 'killed', 'pending_setup',
]);
export type ChannelStatus = z.infer<typeof ChannelStatusEnum>;

export const CampaignStatusEnum = z.enum([
  'draft', 'qa_review', 'approved', 'launched', 'optimizing',
  'paused', 'completed', 'killed',
]);
export type CampaignStatus = z.infer<typeof CampaignStatusEnum>;

export const CreativeStatusEnum = z.enum([
  'draft', 'qa_passed', 'qa_rejected', 'live', 'winner', 'loser',
]);
export type CreativeStatus = z.infer<typeof CreativeStatusEnum>;

export const AttributionModelEnum = z.enum(['first_touch', 'last_touch', 'linear']);
export type AttributionModel = z.infer<typeof AttributionModelEnum>;

export const PsychologyTriggerEnum = z.enum([
  'social_proof', 'authority', 'scarcity', 'loss_aversion',
  'reciprocity', 'commitment', 'liking', 'storytelling', 'urgency',
]);
export type PsychologyTrigger = z.infer<typeof PsychologyTriggerEnum>;

export const ChannelConfigSchema = z.object({
  dailyBudget: z.number().int().min(0).default(5000),
  targetCAC: z.number().int().min(1).default(50000),
  targetROAS: z.number().min(0.1).max(100).default(2.0),
  maxDailySpend: z.number().int().min(0).default(100000),
});
export type ChannelConfig = z.infer<typeof ChannelConfigSchema>;

export const ChannelMetricsSchema = z.object({
  totalSpend: z.number().int().min(0).default(0),
  totalConversions: z.number().int().min(0).default(0),
  totalRevenue: z.number().int().min(0).default(0),
  totalImpressions: z.number().int().min(0).default(0),
  totalClicks: z.number().int().min(0).default(0),
  last7DaySpend: z.number().int().min(0).default(0),
  last7DayConversions: z.number().int().min(0).default(0),
  last7DayRevenue: z.number().int().min(0).default(0),
});
export type ChannelMetrics = z.infer<typeof ChannelMetricsSchema>;

export const ChannelSchema = z.object({
  id: z.string(),
  type: ChannelTypeEnum,
  platform: ChannelPlatformEnum,
  name: z.string().min(1).max(100),
  status: ChannelStatusEnum,
  config: ChannelConfigSchema,
  metrics: ChannelMetricsSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
  lastRunAt: z.string().nullable().default(null),
});
export type Channel = z.infer<typeof ChannelSchema>;

export const CreativeVariantSchema = z.object({
  id: z.string(),
  campaignId: z.string(),
  headline: z.string().min(1).max(200),
  body: z.string().min(1).max(2000),
  cta: z.string().min(1).max(100),
  imagePrompt: z.string().max(500).default(''),
  status: CreativeStatusEnum,
  psychologyTriggers: z.array(PsychologyTriggerEnum).default([]),
  metrics: z.object({
    impressions: z.number().int().min(0).default(0),
    clicks: z.number().int().min(0).default(0),
    conversions: z.number().int().min(0).default(0),
    ctr: z.number().min(0).max(1).default(0),
    conversionRate: z.number().min(0).max(1).default(0),
  }).default(() => ({ impressions: 0, clicks: 0, conversions: 0, ctr: 0, conversionRate: 0 })),
  qaNotes: z.string().max(1000).default(''),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type CreativeVariant = z.infer<typeof CreativeVariantSchema>;

export const CampaignSchema = z.object({
  id: z.string(),
  channelId: z.string(),
  name: z.string().min(1).max(200),
  status: CampaignStatusEnum,
  creativeIds: z.array(z.string()).default([]),
  budget: z.object({
    daily: z.number().int().min(0).default(5000),
    total: z.number().int().min(0).default(150000),
    spent: z.number().int().min(0).default(0),
  }).default(() => ({ daily: 5000, total: 150000, spent: 0 })),
  targeting: z.record(z.string(), z.unknown()).optional(),
  schedule: z.object({
    startAt: z.string().nullable().default(null),
    endAt: z.string().nullable().default(null),
  }).default(() => ({ startAt: null, endAt: null })),
  metrics: z.object({
    impressions: z.number().int().min(0).default(0),
    clicks: z.number().int().min(0).default(0),
    conversions: z.number().int().min(0).default(0),
    spend: z.number().int().min(0).default(0),
    revenue: z.number().int().min(0).default(0),
  }).default(() => ({ impressions: 0, clicks: 0, conversions: 0, spend: 0, revenue: 0 })),
  createdAt: z.string(),
  updatedAt: z.string(),
  launchedAt: z.string().nullable().default(null),
  completedAt: z.string().nullable().default(null),
});
export type Campaign = z.infer<typeof CampaignSchema>;

export const TouchpointSchema = z.object({
  channel: ChannelPlatformEnum,
  campaignId: z.string(),
  creativeId: z.string().default(''),
  timestamp: z.string(),
  type: z.enum(['impression', 'click', 'view', 'visit']).default('click'),
});
export type Touchpoint = z.infer<typeof TouchpointSchema>;

export const AttributionSessionSchema = z.object({
  sessionId: z.string(),
  userId: z.string(),
  touchpoints: z.array(TouchpointSchema).default([]),
  convertedAt: z.string().nullable().default(null),
  revenue: z.number().int().nullable().default(null),
  attributionModel: AttributionModelEnum.default('linear'),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AttributionSession = z.infer<typeof AttributionSessionSchema>;

export const ChannelAttributionSchema = z.object({
  channel: ChannelPlatformEnum,
  firstTouchConversions: z.number().int().min(0).default(0),
  lastTouchConversions: z.number().int().min(0).default(0),
  linearConversions: z.number().int().min(0).default(0),
  attributedRevenue: z.number().int().min(0).default(0),
});
export type ChannelAttribution = z.infer<typeof ChannelAttributionSchema>;

export const AcquisitionStateSchema = z.object({
  channels: z.array(ChannelSchema).default([]),
  totalAllocated: z.number().int().min(0).default(0),
  totalSpent: z.number().int().min(0).default(0),
  totalConversions: z.number().int().min(0).default(0),
  totalRevenue: z.number().int().min(0).default(0),
  lastAllocationAt: z.string().nullable().default(null),
  systemHealthy: z.boolean().default(true),
  floodProtectionUntil: z.string().nullable().default(null),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AcquisitionState = z.infer<typeof AcquisitionStateSchema>;

export const AcquisitionHealthSchema = z.object({
  status: z.enum(['ok', 'degraded', 'critical']),
  channels: z.object({
    total: z.number().int().min(0),
    active: z.number().int().min(0),
    testing: z.number().int().min(0),
    killed: z.number().int().min(0),
    degraded: z.number().int().min(0),
  }),
  lastAllocationAge: z.string(),
  totalDailySpend: z.number().int().min(0),
  totalConversionsToday: z.number().int().min(0),
  platformsConnected: z.array(z.string()),
  platformsDegraded: z.array(z.string()),
  floodProtectionActive: z.boolean(),
});
export type AcquisitionHealth = z.infer<typeof AcquisitionHealthSchema>;

export function generateChannelId(): string {
  return `ch-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

export function generateCampaignId(): string {
  return `cmp-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

export function generateCreativeId(): string {
  return `cr-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

export function generateSessionId(): string {
  return `sess-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

export function computeCTR(impressions: number, clicks: number): number {
  if (impressions <= 0 || clicks <= 0) return 0;
  return Math.min(1, clicks / impressions);
}

export function computeConversionRate(clicks: number, conversions: number): number {
  if (clicks <= 0 || conversions <= 0) return 0;
  return Math.min(1, conversions / clicks);
}

export function computeCAC(spend: number, conversions: number): number {
  if (conversions <= 0) return 0;
  return Math.round(spend / conversions);
}

export function computeROAS(revenue: number, spend: number): number {
  if (spend <= 0) return 0;
  const roas = revenue / spend;
  return Math.round(roas * 100) / 100;
}

export function computeROASScore(roas: number): number {
  return Math.min(10, roas * 2.5);
}

export function computeCACEfficiency(targetCAC: number, actualCAC: number): number {
  if (actualCAC <= 0) return 10;
  return Math.min(10, (targetCAC / actualCAC) * 10);
}

export function computeAllocationScore(roas: number, cacEfficiency: number): number {
  return (computeROASScore(roas) * 0.5) + (cacEfficiency * 0.5);
}

export function linearAttribution(touchpoints: Touchpoint[], totalRevenue: number): Map<string, number> {
  const attribution = new Map<string, number>();
  if (touchpoints.length === 0 || totalRevenue <= 0) return attribution;
  const perChannel = totalRevenue / touchpoints.length;
  for (const tp of touchpoints) {
    attribution.set(tp.channel, (attribution.get(tp.channel) ?? 0) + perChannel);
  }
  return attribution;
}

export function firstTouchAttribution(touchpoints: Touchpoint[], totalRevenue: number): Map<string, number> {
  const attribution = new Map<string, number>();
  if (touchpoints.length === 0 || totalRevenue <= 0) return attribution;
  const sorted = [...touchpoints].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  attribution.set(sorted[0].channel, totalRevenue);
  return attribution;
}

export function lastTouchAttribution(touchpoints: Touchpoint[], totalRevenue: number): Map<string, number> {
  const attribution = new Map<string, number>();
  if (touchpoints.length === 0 || totalRevenue <= 0) return attribution;
  const sorted = [...touchpoints].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  attribution.set(sorted[0].channel, totalRevenue);
  return attribution;
}

export const CHANNEL_LABELS: Record<ChannelPlatform, string> = {
  instagram_organic: 'Instagram (Organic)',
  tiktok_organic: 'TikTok (Organic)',
  twitter_organic: 'Twitter / X (Organic)',
  seo_blog: 'SEO Blog',
  community: 'Community & Forums',
  referral: 'Referral Program',
  email_nurture: 'Email Nurture',
  ugc: 'User-Generated Content',
  meta_ads: 'Meta Ads',
  google_ads: 'Google Ads',
  tiktok_ads: 'TikTok Ads',
  retargeting: 'Retargeting',
};

export const ORGANIC_PLATFORMS: ChannelPlatform[] = [
  'instagram_organic', 'tiktok_organic', 'twitter_organic',
  'seo_blog', 'community', 'referral', 'email_nurture', 'ugc',
];

export const PAID_PLATFORMS: ChannelPlatform[] = [
  'meta_ads', 'google_ads', 'tiktok_ads', 'retargeting',
];

export const PLATFORM_DEFAULT_BUDGETS: Record<ChannelPlatform, number> = {
  instagram_organic: 0,
  tiktok_organic: 0,
  twitter_organic: 0,
  seo_blog: 0,
  community: 0,
  referral: 500,
  email_nurture: 0,
  ugc: 0,
  meta_ads: 5000,
  google_ads: 5000,
  tiktok_ads: 5000,
  retargeting: 3000,
};
