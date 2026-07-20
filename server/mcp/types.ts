import { z } from 'zod';

export type McpTransportType = 'stdio' | 'streamable-http';
export const MCP_TRANSPORT_TYPES: McpTransportType[] = ['stdio', 'streamable-http'];
export const McpTransportTypeSchema = z.string().refine((v): v is McpTransportType => MCP_TRANSPORT_TYPES.includes(v as McpTransportType), { message: 'Invalid transport type' });

export const McpTransportConfigSchema = z.object({
  type: McpTransportTypeSchema.default('stdio'),
  command: z.string().optional(),
  args: z.array(z.string()).optional(),
  env: z.record(z.string(), z.string()).optional(),
  url: z.string().url().optional(),
  apiKey: z.string().optional(),
  timeoutMs: z.number().positive().default(30000),
  retryCount: z.number().int().min(0).default(3),
});
export type McpTransportConfig = z.infer<typeof McpTransportConfigSchema>;

export const McpToolSchema = z.object({
  name: z.string().min(1),
  description: z.string().default(''),
  inputSchema: z.any().default({}),
  toolVersion: z.string().optional(),
});
export type McpTool = z.infer<typeof McpToolSchema>;

export const McpResourceSchema = z.object({
  uri: z.string(),
  name: z.string(),
  description: z.string().default(''),
  mimeType: z.string().default('text/plain'),
});
export type McpResource = z.infer<typeof McpResourceSchema>;

export const McpPromptSchema = z.object({
  name: z.string().min(1),
  description: z.string().default(''),
  arguments: z.array(z.object({
    name: z.string(),
    description: z.string().default(''),
    required: z.boolean().default(false),
  })).default([]),
});
export type McpPrompt = z.infer<typeof McpPromptSchema>;

export const McpServerCapabilitiesSchema = z.object({
  tools: z.boolean().default(false),
  resources: z.boolean().default(false),
  prompts: z.boolean().default(false),
});
export type McpServerCapabilities = z.infer<typeof McpServerCapabilitiesSchema>;

export const McpServerInfoSchema = z.object({
  name: z.string().min(1).max(128),
  version: z.string().default('1.0.0'),
});
export type McpServerInfo = z.infer<typeof McpServerInfoSchema>;

export const McpServerStatusSchema = z.enum(['connecting', 'connected', 'disconnected', 'error']);
export type McpServerStatus = z.infer<typeof McpServerStatusSchema>;

export const McpRegisteredServerSchema = z.object({
  id: z.string().min(1),
  transport: McpTransportConfigSchema,
  status: McpServerStatusSchema.default('disconnected'),
  serverInfo: McpServerInfoSchema.optional(),
  capabilities: McpServerCapabilitiesSchema.optional(),
  tools: z.array(McpToolSchema).default([]),
  resources: z.array(McpResourceSchema).default([]),
  prompts: z.array(McpPromptSchema).default([]),
  lastSeen: z.string().optional(),
  error: z.string().optional(),
  enabled: z.boolean().default(true),
});
export type McpRegisteredServer = z.infer<typeof McpRegisteredServerSchema>;

export const McpConfigSchema = z.object({
  servers: z.array(McpRegisteredServerSchema).default([]),
  autoDiscovery: z.boolean().default(true),
  maxToolsPerServer: z.number().int().min(1).max(200).default(50),
  healthCheckIntervalMs: z.number().positive().default(60000),
});
export type McpConfig = z.infer<typeof McpConfigSchema>;

export const MCP_CONFIG_FILE = 'mcp-servers.json';
export const MCP_PERMISSIONS_FILE = 'mcp-permissions.json';

export const RISK_LEVEL_VALUES = ['low', 'medium', 'high', 'critical'] as const;
export type RiskLevel = typeof RISK_LEVEL_VALUES[number];

export const AgentPermissionSchema = z.object({
  agentId: z.string().min(1),
  allowedTools: z.array(z.string()).default([]),
  blockedTools: z.array(z.string()).default([]),
  allowedServers: z.array(z.string()).default([]),
  allowedCategories: z.array(z.string()).default([]),
  blockedCategories: z.array(z.string()).default([]),
  allowedRiskLevels: z.array(z.enum(RISK_LEVEL_VALUES)).default([]),
  maxCallsPerMinute: z.number().int().min(1).max(1000).default(60),
});
export type AgentPermission = z.infer<typeof AgentPermissionSchema>;

export const McpPermissionsConfigSchema = z.object({
  permissions: z.array(AgentPermissionSchema).default([]),
  defaultMaxCallsPerMinute: z.number().int().positive().default(30),
  auditLogEnabled: z.boolean().default(true),
});
export type McpPermissionsConfig = z.infer<typeof McpPermissionsConfigSchema>;

export const McpCallRequestSchema = z.object({
  serverId: z.string().min(1),
  toolName: z.string().min(1),
  arguments: z.record(z.string(), z.unknown()).default({}),
  agentId: z.string().optional(),
});
export type McpCallRequest = z.infer<typeof McpCallRequestSchema>;

export const McpCallResultSchema = z.object({
  success: z.boolean(),
  content: z.any().optional(),
  error: z.string().optional(),
  serverId: z.string(),
  toolName: z.string(),
  durationMs: z.number(),
});
export type McpCallResult = z.infer<typeof McpCallResultSchema>;

export const McpAuditLogSchema = z.object({
  id: z.string(),
  timestamp: z.string(),
  agentId: z.string().optional(),
  serverId: z.string(),
  toolName: z.string(),
  arguments: z.record(z.string(), z.unknown()).default({}),
  result: z.string(),
  durationMs: z.number(),
  error: z.string().optional(),
});
export type McpAuditLog = z.infer<typeof McpAuditLogSchema>;
