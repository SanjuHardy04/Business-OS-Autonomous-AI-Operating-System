import { logger } from '../observability/logger';
import type { McpRegisteredServer } from './types';
import { connectToServer, disconnectFromServer, isConnected, getConnectedServers } from './client';
import { getMcpConfig } from './store';

const healthCheckTimers = new Map<string, ReturnType<typeof setInterval>>();
let healthCheckIntervalId: ReturnType<typeof setInterval> | null = null;

export async function discoverServers(): Promise<void> {
  const config = getMcpConfig();
  const enabledServers = config.servers.filter(s => s.enabled);

  for (const server of enabledServers) {
    if (!isConnected(server.id)) {
      try {
        await connectToServer(server);
      } catch (err) {
        logger.warn('MCP_REGISTRY', `Failed to discover server '${server.id}'`, { error: err instanceof Error ? err.message : String(err) });
      }
    }
  }
}

export async function connectServer(server: McpRegisteredServer): Promise<void> {
  await connectToServer(server);
}

export async function disconnectServer(serverId: string): Promise<void> {
  await disconnectFromServer(serverId);
  const timer = healthCheckTimers.get(serverId);
  if (timer) {
    clearInterval(timer);
    healthCheckTimers.delete(serverId);
  }
}

export async function reconnectServer(serverId: string, server: McpRegisteredServer): Promise<void> {
  await disconnectFromServer(serverId);
  await connectToServer(server);
}

async function checkHealth(serverId: string): Promise<boolean> {
  if (!isConnected(serverId)) {
    logger.warn('MCP_REGISTRY', `Health check failed for '${serverId}' — not connected`);
    return false;
  }
  return true;
}

export function startHealthChecks(intervalMs = 60000): void {
  if (healthCheckIntervalId) return;

  healthCheckIntervalId = setInterval(async () => {
    const connected = getConnectedServers();
    for (const serverId of connected) {
      const ok = await checkHealth(serverId);
      if (!ok) {
        logger.warn('MCP_REGISTRY', `Server '${serverId}' health check failed`);
      }
    }
  }, intervalMs);

  logger.info('MCP_REGISTRY', `Health checks started (interval: ${intervalMs}ms)`);
}

export function stopHealthChecks(): void {
  if (healthCheckIntervalId) {
    clearInterval(healthCheckIntervalId);
    healthCheckIntervalId = null;
  }
  for (const timer of healthCheckTimers.values()) {
    clearInterval(timer);
  }
  healthCheckTimers.clear();
}

export function getRegistryHealth(): Record<string, unknown> {
  return {
    connectedCount: getConnectedServers().length,
    connectedServers: getConnectedServers(),
    healthCheckRunning: healthCheckIntervalId !== null,
  };
}
