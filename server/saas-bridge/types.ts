import { z } from 'zod';

// ── Auth Types ──

export const OAuth2ConfigSchema = z.object({
  type: z.literal('oauth2'),
  clientId: z.string().min(1),
  clientSecret: z.string().min(1),
  authUrl: z.string().url(),
  tokenUrl: z.string().url(),
  scopes: z.array(z.string()).default([] as string[]),
  redirectUri: z.string().url().optional(),
  accessToken: z.string().optional(),
  refreshToken: z.string().optional(),
  expiresAt: z.number().optional(),
});
export type OAuth2Config = z.infer<typeof OAuth2ConfigSchema>;

export const ApiKeyConfigSchema = z.object({
  type: z.literal('api_key'),
  apiKey: z.string().min(1),
  headerName: z.string().default('Authorization'),
  headerTemplate: z.string().default('Bearer {apiKey}'),
});
export type ApiKeyConfig = z.infer<typeof ApiKeyConfigSchema>;

export const BasicAuthConfigSchema = z.object({
  type: z.literal('basic'),
  username: z.string().min(1),
  password: z.string().min(1),
});
export type BasicAuthConfig = z.infer<typeof BasicAuthConfigSchema>;

export const SaaSAuthConfigSchema = z.discriminatedUnion('type', [
  OAuth2ConfigSchema,
  ApiKeyConfigSchema,
  BasicAuthConfigSchema,
]);
export type SaaSAuthConfig = z.infer<typeof SaaSAuthConfigSchema>;

// ── Rate Limit Config ──

export const RateLimitConfigSchema = z.object({
  maxRequestsPerMinute: z.number().positive().default(60),
  maxRequestsPerHour: z.number().positive().default(1000),
  concurrency: z.number().positive().default(5),
});
export type RateLimitConfig = z.infer<typeof RateLimitConfigSchema>;
export const DEFAULT_RATE_LIMIT: RateLimitConfig = { maxRequestsPerMinute: 60, maxRequestsPerHour: 1000, concurrency: 5 };

// ── Tool Definition ──

export const SaaSToolDefinitionSchema = z.object({
  name: z.string().min(1),
  description: z.string().default(''),
  inputSchema: z.record(z.string(), z.any()).default({} as Record<string, any>),
  outputSchema: z.record(z.string(), z.any()).optional(),
});
export type SaaSToolDefinition = z.infer<typeof SaaSToolDefinitionSchema>;

// ── Adapter ──

export const SaaSAdapterMetadataSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().default(''),
  tools: z.array(SaaSToolDefinitionSchema).default([] as SaaSToolDefinition[]),
  authType: z.enum(['oauth2', 'api_key', 'basic']),
});
export type SaaSAdapterMetadata = z.infer<typeof SaaSAdapterMetadataSchema>;

// ── Connector (instance) ──

export const SaaSConnectorSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  adapterType: z.string().min(1),
  auth: SaaSAuthConfigSchema,
  rateLimit: RateLimitConfigSchema.default(DEFAULT_RATE_LIMIT),
  status: z.enum(['connected', 'disconnected', 'error']).default('disconnected'),
  enabled: z.boolean().default(true),
  createdAt: z.number(),
  updatedAt: z.number(),
  connectedAt: z.number().optional(),
  lastUsedAt: z.number().optional(),
  error: z.string().optional(),
  metadata: z.record(z.string(), z.any()).default({} as Record<string, any>),
});
export type SaaSConnector = z.infer<typeof SaaSConnectorSchema>;

export const CreateSaaSConnectorSchema = SaaSConnectorSchema.omit({
  id: true, status: true, createdAt: true, updatedAt: true,
  connectedAt: true, lastUsedAt: true, error: true,
});
export type CreateSaaSConnector = z.infer<typeof CreateSaaSConnectorSchema>;
export type CreateSaaSConnectorInput = z.input<typeof CreateSaaSConnectorSchema>;

export const UpdateSaaSConnectorSchema = z.object({
  name: z.string().min(1).optional(),
  auth: SaaSAuthConfigSchema.optional(),
  rateLimit: RateLimitConfigSchema.optional(),
  enabled: z.boolean().optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});
export type UpdateSaaSConnector = z.infer<typeof UpdateSaaSConnectorSchema>;

// ── Tool Call ──

export const SaaSToolCallRequestSchema = z.object({
  connectorId: z.string().min(1),
  toolName: z.string().min(1),
  args: z.record(z.string(), z.any()).default({} as Record<string, any>),
});
export type SaaSToolCallRequest = z.infer<typeof SaaSToolCallRequestSchema>;

export const SaaSToolCallResultSchema = z.object({
  success: z.boolean(),
  content: z.any().optional(),
  error: z.string().optional(),
  durationMs: z.number(),
  connectorId: z.string(),
  toolName: z.string(),
});
export type SaaSToolCallResult = z.infer<typeof SaaSToolCallResultSchema>;

// ── Gateway Config ──

export const SaaSGatewayConfigSchema = z.object({
  enabled: z.boolean().default(true),
  defaultRateLimit: RateLimitConfigSchema.default(DEFAULT_RATE_LIMIT),
  maxConnectors: z.number().positive().default(50),
  healthCheckIntervalMs: z.number().positive().default(60000),
});
export type SaaSGatewayConfig = z.infer<typeof SaaSGatewayConfigSchema>;

// ── Gateway Stats ──

export const GatewayStatsSchema = z.object({
  totalConnectors: z.number(),
  connectedConnectors: z.number(),
  totalAdapters: z.number(),
  toolsAvailable: z.number(),
  callsTotal: z.number(),
  callsFailed: z.number(),
  callsSucceeded: z.number(),
  uptimeMs: z.number(),
});
export type GatewayStats = z.infer<typeof GatewayStatsSchema>;
