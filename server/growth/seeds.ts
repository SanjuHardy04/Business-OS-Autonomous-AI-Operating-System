import type { Milestone, GrowthConfig, GrowthStrategy } from './types';

export function createDefaultConfig(productName: string): GrowthConfig {
  return {
    targetValuation: 1_000_000_000,
    timelineYears: 10,
    businessType: 'saas',
    baseCurrency: 'USD',
    productName,
    valuationFormula: {
      baseMultiple: 8,
      adjustForGrowth: true,
      adjustForRetention: true,
      adjustForMargin: true,
      adjustForConcentration: false,
    },
    valuationHistoryDays: 365,
    autoUpdateHours: 1,
    weeklyReviewDay: 1,
    alertThreshold: 10,
  };
}

export function createDefaultMilestones(): Milestone[] {
  return [
    { id: 'ms-1', name: 'Seed', level: 'seed', revenueTarget: 0, customerTarget: 0, status: 'completed', targetDate: '2025-01-01', completedDate: '2025-01-01', strategy: 'Founder-built MVP' },
    { id: 'ms-2', name: 'Early Traction', level: 'early', revenueTarget: 100_000, customerTarget: 1_000, status: 'next', targetDate: '2026-06-01', strategy: 'Influencer-led growth + paid ads' },
    { id: 'ms-3', name: 'Series A Ready', level: 'series_a', revenueTarget: 500_000, customerTarget: 5_000, status: 'future', targetDate: '2027-01-01', strategy: 'Scale content engine + hire team' },
    { id: 'ms-4', name: 'Series B Ready', level: 'series_b', revenueTarget: 5_000_000, customerTarget: 50_000, status: 'future', targetDate: '2028-06-01', strategy: 'International expansion' },
    { id: 'ms-5', name: 'Series C Ready', level: 'series_c', revenueTarget: 20_000_000, customerTarget: 200_000, status: 'future', targetDate: '2030-01-01', strategy: 'Multi-product ecosystem' },
    { id: 'ms-6', name: 'Series D Ready', level: 'series_d', revenueTarget: 50_000_000, customerTarget: 500_000, status: 'future', targetDate: '2032-01-01', strategy: 'Market domination' },
    { id: 'ms-7', name: 'IPO Ready', level: 'ipo', revenueTarget: 100_000_000, customerTarget: 1_000_000, status: 'future', targetDate: '2035-01-01', strategy: 'Public markets' },
  ];
}

export function createDefaultStrategy(): GrowthStrategy[] {
  return [
    {
      id: 'gs-1', title: 'Launch AI Influencer Army',
      description: 'Deploy 25 AI avatars across Instagram/TikTok creating daily content about the product',
      expectedImpact: 'Low-cost virality, 100k+ impressions/day',
      riskLevel: 'low',
      channels: ['instagram', 'tiktok'],
      estimatedCost: 500,
      estimatedRevenue: 50000,
      status: 'draft',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'gs-2', title: 'Psychology-Optimized Ad Campaign',
      description: 'Use neuroscience copywriting (Cialdini, AIDA, PAS) to 3x conversion rates on paid ads',
      expectedImpact: '3x conversion rate improvement',
      riskLevel: 'low',
      channels: ['facebook', 'google'],
      estimatedCost: 10000,
      estimatedRevenue: 150000,
      status: 'draft',
      createdAt: new Date().toISOString(),
    },
  ];
}
