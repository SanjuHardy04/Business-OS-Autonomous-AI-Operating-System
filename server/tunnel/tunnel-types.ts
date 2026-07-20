import { z } from 'zod';

export const VALID_TUNNEL_MODES = ['local', 'remote'] as const;
export const VALID_TUNNEL_STATUSES = ['starting', 'running', 'stopped', 'error', 'reconnecting'] as const;

export type TunnelMode = (typeof VALID_TUNNEL_MODES)[number];
export type TunnelStatus = (typeof VALID_TUNNEL_STATUSES)[number];

export const TunnelModeSchema = z.enum(VALID_TUNNEL_MODES);
export const TunnelStatusSchema = z.enum(VALID_TUNNEL_STATUSES);

export const TunnelConfigSchema = z.object({
  agentId: z.string().min(1, 'agentId is required'),
  port: z.number().int().min(1024, 'Port must be >= 1024').max(65535, 'Port must be <= 65535').default(3001),
  host: z.string().default('127.0.0.1'),
  sshHost: z.string().default('localhost'),
  sshUser: z.string().default('root'),
  keyPath: z.string().optional(),
  mode: TunnelModeSchema.default('local'),
});

export type TunnelConfigInput = z.input<typeof TunnelConfigSchema>;
export type TunnelConfig = z.output<typeof TunnelConfigSchema>;

export const TunnelRecordSchema = TunnelConfigSchema.extend({
  status: TunnelStatusSchema,
  pid: z.number().int().positive().optional(),
  startedAt: z.string(),
  reconnectAttempts: z.number().int().min(0),
  errorMessage: z.string().optional(),
});

export interface TunnelRecord extends z.infer<typeof TunnelRecordSchema> {}

export const TunnelStatsSchema = z.object({
  totalTunnels: z.number().int().min(0),
  activeTunnels: z.number().int().min(0),
  erroredTunnels: z.number().int().min(0),
  sshAvailable: z.boolean(),
});

export interface TunnelStats extends z.infer<typeof TunnelStatsSchema> {}

export const DEFAULT_TUNNEL_CONFIG = {
  port: 3001,
  host: '127.0.0.1',
  sshHost: 'localhost',
  sshUser: 'root',
  mode: 'local' as const,
};
