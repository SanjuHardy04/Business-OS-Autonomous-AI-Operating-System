import type { ChannelPlatform } from './types';

export interface SeedChannelDef {
  platform: ChannelPlatform;
  name: string;
  targetCAC?: number;
  targetROAS?: number;
  maxDailySpend?: number;
}

export interface CampaignTemplateDef {
  channelPlatform: ChannelPlatform;
  name: string;
  dailyBudget: number;
  totalBudget: number;
}

export function getAllChannels(): SeedChannelDef[] {
  return [
    { platform: 'instagram_organic', name: 'Instagram (Organic)', targetCAC: 0, targetROAS: 0, maxDailySpend: 0 },
    { platform: 'tiktok_organic', name: 'TikTok (Organic)', targetCAC: 0, targetROAS: 0, maxDailySpend: 0 },
    { platform: 'twitter_organic', name: 'Twitter / X (Organic)', targetCAC: 0, targetROAS: 0, maxDailySpend: 0 },
    { platform: 'seo_blog', name: 'SEO Blog', targetCAC: 0, targetROAS: 0, maxDailySpend: 0 },
    { platform: 'community', name: 'Community & Forums', targetCAC: 0, targetROAS: 0, maxDailySpend: 0 },
    { platform: 'referral', name: 'Referral Program', targetCAC: 25000, targetROAS: 3.0, maxDailySpend: 50000 },
    { platform: 'email_nurture', name: 'Email Nurture', targetCAC: 0, targetROAS: 0, maxDailySpend: 0 },
    { platform: 'ugc', name: 'User-Generated Content', targetCAC: 0, targetROAS: 0, maxDailySpend: 0 },
    { platform: 'meta_ads', name: 'Meta Ads', targetCAC: 50000, targetROAS: 2.5, maxDailySpend: 100000 },
    { platform: 'google_ads', name: 'Google Ads', targetCAC: 50000, targetROAS: 2.0, maxDailySpend: 100000 },
    { platform: 'tiktok_ads', name: 'TikTok Ads', targetCAC: 50000, targetROAS: 2.0, maxDailySpend: 50000 },
    { platform: 'retargeting', name: 'Retargeting', targetCAC: 30000, targetROAS: 3.0, maxDailySpend: 50000 },
  ];
}

export function getAllCampaignTemplates(): CampaignTemplateDef[] {
  return [
    { channelPlatform: 'meta_ads', name: 'Brand Awareness Campaign', dailyBudget: 5000, totalBudget: 150000 },
    { channelPlatform: 'meta_ads', name: 'Conversion Campaign', dailyBudget: 10000, totalBudget: 300000 },
    { channelPlatform: 'google_ads', name: 'Search Campaign', dailyBudget: 5000, totalBudget: 150000 },
    { channelPlatform: 'tiktok_ads', name: 'Viral Reach Campaign', dailyBudget: 3000, totalBudget: 90000 },
    { channelPlatform: 'retargeting', name: 'Abandoned Cart Retargeting', dailyBudget: 3000, totalBudget: 90000 },
    { channelPlatform: 'instagram_organic', name: 'Weekly Reel Series', dailyBudget: 0, totalBudget: 0 },
    { channelPlatform: 'twitter_organic', name: 'Thought Leadership Threads', dailyBudget: 0, totalBudget: 0 },
    { channelPlatform: 'seo_blog', name: 'Weekly SEO Blog Posts', dailyBudget: 0, totalBudget: 0 },
    { channelPlatform: 'referral', name: 'Customer Referral Drive', dailyBudget: 500, totalBudget: 15000 },
    { channelPlatform: 'email_nurture', name: 'Drip Nurture Sequence', dailyBudget: 0, totalBudget: 0 },
  ];
}
