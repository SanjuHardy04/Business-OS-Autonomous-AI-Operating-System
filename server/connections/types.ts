import { z } from 'zod';

export const ConnectionStatusSchema = z.enum(['connected', 'error', 'pending', 'disabled']);
export type ConnectionStatus = z.infer<typeof ConnectionStatusSchema>;

export const AuraConfigSchema = z.object({
  type: z.literal('aura'),
  baseUrl: z.string().url(),
  apiKey: z.string().min(1),
  enabled: z.boolean().default(true),
});

export const GitHubConfigSchema = z.object({
  type: z.literal('github'),
  repo: z.string().min(1),
  token: z.string().min(1),
  enabled: z.boolean().default(true),
});

export const VercelConfigSchema = z.object({
  type: z.literal('vercel'),
  token: z.string().min(1),
  teamId: z.string().optional(),
  enabled: z.boolean().default(true),
});

export const MetaConfigSchema = z.object({
  type: z.literal('meta'),
  accessToken: z.string().min(1),
  adAccountId: z.string().optional(),
  enabled: z.boolean().default(true),
});

export const GoogleAdsConfigSchema = z.object({
  type: z.literal('google-ads'),
  developerToken: z.string().min(1),
  accessToken: z.string().optional(),
  loginCustomerId: z.string().optional(),
  clientId: z.string().optional(),
  clientSecret: z.string().optional(),
  enabled: z.boolean().default(true),
});

export const ResendConfigSchema = z.object({
  type: z.literal('resend'),
  apiKey: z.string().min(1),
  enabled: z.boolean().default(true),
});

export const ZendeskConfigSchema = z.object({
  type: z.literal('zendesk'),
  subdomain: z.string().min(1),
  email: z.string().email().optional(),
  apiToken: z.string().min(1),
  enabled: z.boolean().default(true),
});

export const SearchConsoleConfigSchema = z.object({
  type: z.literal('search-console'),
  apiKey: z.string().min(1),
  accessToken: z.string().optional(),
  siteUrl: z.string().optional(),
  enabled: z.boolean().default(true),
});

export const ConnectionConfigSchema = z.discriminatedUnion('type', [
  AuraConfigSchema,
  GitHubConfigSchema,
  VercelConfigSchema,
  MetaConfigSchema,
  GoogleAdsConfigSchema,
  ResendConfigSchema,
  ZendeskConfigSchema,
  SearchConsoleConfigSchema,
]);
export type ConnectionConfig = z.infer<typeof ConnectionConfigSchema>;

export const AuraResultSchema = z.object({
  mrr: z.number().default(0),
  arr: z.number().default(0),
  growth: z.number().default(0),
  totalUsers: z.number().default(0),
  payingUsers: z.number().default(0),
  freeUsers: z.number().default(0),
  newSignups: z.number().default(0),
  churnedThisMonth: z.number().default(0),
  churnRate: z.number().default(0),
  csat: z.number().default(0),
  nps: z.number().default(0),
  dailyActiveUsers: z.number().default(0),
  trialCount: z.number().default(0),
  trialConversionRate: z.number().default(0),
  totalTickets: z.number().default(0),
});

export const GitHubResultSchema = z.object({
  openIssues: z.number().default(0),
  openPRs: z.number().default(0),
  newIssuesToday: z.number().default(0),
  stars: z.number().default(0),
  forks: z.number().default(0),
  lastCommitDate: z.string().optional(),
  vulnerabilityAlerts: z.number().default(0),
});

export const VercelResultSchema = z.object({
  activeDeployments: z.number().default(0),
  lastDeployDate: z.string().optional(),
  lastDeployStatus: z.string().optional(),
  cpuUsage: z.number().default(0),
  ramUsage: z.number().default(0),
  errorRate: z.number().default(0),
  p95Latency: z.number().default(0),
  bandwidthUsage: z.number().default(0),
  monthlyCost: z.number().default(0),
});

export const MetaResultSchema = z.object({
  spend: z.number().default(0),
  impressions: z.number().default(0),
  clicks: z.number().default(0),
  conversions: z.number().default(0),
  roas: z.number().default(0),
  ctr: z.number().default(0),
  cpc: z.number().default(0),
  activeCampaigns: z.number().default(0),
  dailyBudget: z.number().default(0),
});

export const GoogleAdsResultSchema = z.object({
  spend: z.number().default(0),
  impressions: z.number().default(0),
  clicks: z.number().default(0),
  conversions: z.number().default(0),
  roas: z.number().default(0),
  ctr: z.number().default(0),
  cpc: z.number().default(0),
});

export const ResendResultSchema = z.object({
  emailsSent: z.number().default(0),
  openRate: z.number().default(0),
  clickRate: z.number().default(0),
  bounceRate: z.number().default(0),
  spamRate: z.number().default(0),
  activeCampaigns: z.number().default(0),
  monthlyCost: z.number().default(0),
});

export const ZendeskResultSchema = z.object({
  newTickets: z.number().default(0),
  openTickets: z.number().default(0),
  solvedTickets: z.number().default(0),
  avgResponseTime: z.number().default(0),
  avgSatisfactionScore: z.number().default(0),
  unassignedTickets: z.number().default(0),
});

export const SearchConsoleResultSchema = z.object({
  totalClicks: z.number().default(0),
  totalImpressions: z.number().default(0),
  avgPosition: z.number().default(0),
  clickThroughRate: z.number().default(0),
  topKeywords: z.array(z.string()).default([]),
});

export const ConnectionResultSchema = z.object({
  type: z.string(),
  status: ConnectionStatusSchema,
  lastSync: z.string().optional(),
  error: z.string().optional(),
  latencyMs: z.number().optional(),
  data: z.record(z.string(), z.unknown()).default({}),
});
export type ConnectionResult = z.infer<typeof ConnectionResultSchema>;

export const ConnectionsStoreSchema = z.record(z.string(), z.unknown());
export type ConnectionsStore = z.infer<typeof ConnectionsStoreSchema>;

export const CONNECTION_TYPES = [
  'aura', 'github', 'vercel', 'meta', 'google-ads',
  'resend', 'zendesk', 'search-console',
] as const;
export type ConnectionType = typeof CONNECTION_TYPES[number];

export const CONNECTION_META: Record<ConnectionType, {
  label: string;
  icon: string;
  description: string;
  agents: string[];
  fields: { key: string; label: string; type: 'text' | 'password' | 'url'; placeholder: string }[];
}> = {
  aura: {
    label: 'Aura Dashboard',
    icon: '🟢',
    description: 'Your product dashboard — MRR, users, churn, CSAT, signups',
    agents: ['Revenue Tracker', 'Success Agent', 'Feedback Analyzer', 'Head of Sales'],
    fields: [
      { key: 'baseUrl', label: 'API URL', type: 'url', placeholder: 'https://aura.app/api/dashboard' },
      { key: 'apiKey', label: 'API Key', type: 'password', placeholder: 'sk_aura_...' },
    ],
  },
  github: {
    label: 'GitHub',
    icon: '🐙',
    description: 'Code repository — bugs, PRs, security alerts',
    agents: ['Bug Fixer', 'Code Reviewer', 'Security Agent'],
    fields: [
      { key: 'repo', label: 'Repository', type: 'text', placeholder: 'owner/repo-name' },
      { key: 'token', label: 'Personal Access Token', type: 'password', placeholder: 'ghp_...' },
    ],
  },
  vercel: {
    label: 'Vercel',
    icon: '☁️',
    description: 'Hosting & deployments — deploy status, server health, costs',
    agents: ['Deployment Agent', 'Infrastructure Agent', 'Cost Tracker'],
    fields: [
      { key: 'token', label: 'Vercel Token', type: 'password', placeholder: 'vercel_...' },
    ],
  },
  meta: {
    label: 'Meta Ads',
    icon: '📺',
    description: 'Facebook & Instagram ads — spend, ROAS, campaign performance',
    agents: ['Ad Manager'],
    fields: [
      { key: 'accessToken', label: 'Access Token', type: 'password', placeholder: 'EAAT...' },
    ],
  },
  'google-ads': {
    label: 'Google Ads',
    icon: '🎯',
    description: 'Google search & display ads — spend, ROAS, conversions',
    agents: ['Ad Manager'],
    fields: [
      { key: 'developerToken', label: 'Developer Token', type: 'password', placeholder: '...' },
    ],
  },
  resend: {
    label: 'Resend (Email)',
    icon: '📧',
    description: 'Transactional & marketing emails — send rate, opens, clicks',
    agents: ['Email Marketing Agent'],
    fields: [
      { key: 'apiKey', label: 'API Key', type: 'password', placeholder: 're_...' },
    ],
  },
  zendesk: {
    label: 'Zendesk',
    icon: '🎧',
    description: 'Customer support — tickets, response time, satisfaction',
    agents: ['Customer Support Agent', 'Feedback Analyzer'],
    fields: [
      { key: 'subdomain', label: 'Subdomain', type: 'text', placeholder: 'your-company' },
      { key: 'apiToken', label: 'API Token', type: 'password', placeholder: '...' },
    ],
  },
  'search-console': {
    label: 'Google Search Console',
    icon: '🔍',
    description: 'SEO — keyword rankings, impressions, clicks, CTR',
    agents: ['SEO Agent'],
    fields: [
      { key: 'apiKey', label: 'API Key', type: 'password', placeholder: '...' },
    ],
  },
};
