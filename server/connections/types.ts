import { z } from 'zod';

export const ConnectionStatusSchema = z.enum(['connected', 'error', 'pending', 'disabled']);
export type ConnectionStatus = z.infer<typeof ConnectionStatusSchema>;

export const AuraConfigSchema = z.object({
  type: z.literal('aura'),
  baseUrl: z.string().url(),
  apiKey: z.string().min(1),
  enabled: z.boolean().default(true),
});

export const ConnectionConfigSchema = z.discriminatedUnion('type', [
  AuraConfigSchema,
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
  'aura',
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
    label: 'Dashboard',
    icon: '',
    description: 'Your product dashboard — MRR, users, churn, CSAT, signups',
    agents: ['Revenue Tracker', 'Success Agent', 'Feedback Analyzer', 'Head of Sales'],
    fields: [
      { key: 'baseUrl', label: 'API URL', type: 'url', placeholder: 'https://aura.app/api/dashboard' },
      { key: 'apiKey', label: 'API Key', type: 'password', placeholder: 'sk_aura_...' },
    ],
  },
};
