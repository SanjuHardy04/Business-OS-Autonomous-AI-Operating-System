import { BaseFileStore } from '../lib/BaseFileStore';
import { logger } from '../observability/logger';
import { MCP_CONFIG_FILE, McpConfigSchema, type McpConfig, MCP_PERMISSIONS_FILE, McpPermissionsConfigSchema, type McpPermissionsConfig } from './types';
import { setPermissionsConfig } from './permissions';

class McpConfigStore extends BaseFileStore<McpConfig> {
  constructor() {
    super({ domain: 'MCP', fileName: MCP_CONFIG_FILE });
  }
  protected createDefault(): McpConfig | null {
    return { servers: [], autoDiscovery: true, maxToolsPerServer: 50, healthCheckIntervalMs: 60000 };
  }
  get(): McpConfig | null { return this.getRaw(); }
}

class McpPermissionsStore extends BaseFileStore<McpPermissionsConfig> {
  constructor() {
    super({ domain: 'MCP_PERMISSIONS', fileName: MCP_PERMISSIONS_FILE });
  }
  protected createDefault(): McpPermissionsConfig | null {
    return { permissions: [], defaultMaxCallsPerMinute: 30, auditLogEnabled: true };
  }
  get(): McpPermissionsConfig | null { return this.getRaw(); }
}

const configStore = new McpConfigStore();
const permissionsStore = new McpPermissionsStore();

export function initMcpStores(): void {
  configStore.get();
  const permConfig = permissionsStore.get();
  if (permConfig) {
    setPermissionsConfig(permConfig);
  }
  logger.info('MCP', 'Stores initialized');
}

export function getMcpConfig(): McpConfig {
  return configStore.get() ?? { servers: [], autoDiscovery: true, maxToolsPerServer: 50, healthCheckIntervalMs: 60000 };
}

export function updateMcpConfig(data: Partial<McpConfig>): McpConfig {
  const current = getMcpConfig();
  const merged = { ...current, ...data };
  const parsed = McpConfigSchema.parse(merged);
  configStore.doAtomicWrite(parsed);
  configStore.invalidateCache();
  return parsed;
}

export function getMcpPermissionsConfig(): McpPermissionsConfig {
  return permissionsStore.get() ?? { permissions: [], defaultMaxCallsPerMinute: 30, auditLogEnabled: true };
}

export function updateMcpPermissionsConfig(data: Partial<McpPermissionsConfig>): McpPermissionsConfig {
  const current = getMcpPermissionsConfig();
  const merged = { ...current, ...data };
  const parsed = McpPermissionsConfigSchema.parse(merged);
  permissionsStore.doAtomicWrite(parsed);
  permissionsStore.invalidateCache();
  setPermissionsConfig(parsed);
  return parsed;
}

export function addServer(server: import('./types').McpRegisteredServer): McpConfig {
  const config = getMcpConfig();
  config.servers.push(server);
  configStore.doAtomicWrite(config);
  configStore.invalidateCache();
  return config;
}

export function removeServer(serverId: string): McpConfig {
  const config = getMcpConfig();
  config.servers = config.servers.filter(s => s.id !== serverId);
  configStore.doAtomicWrite(config);
  configStore.invalidateCache();
  return config;
}

export function updateServer(serverId: string, updates: Partial<import('./types').McpRegisteredServer>): McpConfig {
  const config = getMcpConfig();
  const server = config.servers.find(s => s.id === serverId);
  if (server) {
    Object.assign(server, updates);
    configStore.doAtomicWrite(config);
    configStore.invalidateCache();
  }
  return config;
}

export function getMcpConfigStoreHealth(): Record<string, unknown> {
  return {
    ...configStore.health(),
    serverCount: getMcpConfig().servers.length,
  };
}
