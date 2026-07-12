import { logger } from '../observability/logger';
import { getMcpConfig } from './store';
import { disconnectServer, connectServer } from './registry';
import { isConnected } from './client';

let watchInterval: ReturnType<typeof setInterval> | null = null;
let lastServerIds = new Set<string>();

export function startHotReload(intervalMs = 10000): void {
  if (watchInterval) return;

  lastServerIds = new Set(getMcpConfig().servers.filter(s => s.enabled).map(s => s.id));

  watchInterval = setInterval(() => {
    try {
      const config = getMcpConfig();
      const currentIds = new Set(config.servers.filter(s => s.enabled).map(s => s.id));

      const added = [...currentIds].filter(id => !lastServerIds.has(id));
      const removed = [...lastServerIds].filter(id => !currentIds.has(id));

      for (const id of removed) {
        disconnectServer(id).catch(e => logger.warn('MCP_HOTRELOAD', `Disconnect failed for '${id}'`, { error: (e as Error)?.message }));
        logger.info('MCP_HOTRELOAD', `Server '${id}' removed`);
      }

      for (const id of added) {
        const server = config.servers.find(s => s.id === id);
        if (server) {
          connectServer(server).catch(e => logger.warn('MCP_HOTRELOAD', `Connect failed for '${id}'`, { error: (e as Error)?.message }));
          logger.info('MCP_HOTRELOAD', `Server '${id}' added`);
        }
      }

      for (const server of config.servers) {
        if (server.enabled && currentIds.has(server.id) && !isConnected(server.id)) {
          connectServer(server).catch(e => logger.warn('MCP_HOTRELOAD', `Reconnect failed for '${server.id}'`, { error: (e as Error)?.message }));
        }
      }

      lastServerIds = currentIds;
    } catch (err) {
      logger.error('MCP_HOTRELOAD', 'Watch cycle failed', { error: err instanceof Error ? err.message : String(err) });
    }
  }, intervalMs);

  logger.info('MCP_HOTRELOAD', `Hot-reload started (interval: ${intervalMs}ms)`);
}

export function stopHotReload(): void {
  if (watchInterval) {
    clearInterval(watchInterval);
    watchInterval = null;
  }
  logger.info('MCP_HOTRELOAD', 'Hot-reload stopped');
}

export function isHotReloadRunning(): boolean {
  return watchInterval !== null;
}
