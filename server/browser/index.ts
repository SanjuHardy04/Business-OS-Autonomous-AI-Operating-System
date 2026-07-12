import { initBrowserEngine, shutdownBrowserEngine, isBrowserEngineReady, getEngineStatus, getAllSessions, getActiveSessionCount, destroyAllSessions } from './session';
import { BROWSER_TOOLS, BROWSER_TOOL_HANDLERS } from './tools';
import { getBrowserConfig } from './config';
import { registerLocalTool, registerToolHandler } from '../mcp/server';
import { logger } from '../observability/logger';

export { getBrowserConfig } from './config';
export { initBrowserEngine, shutdownBrowserEngine, isBrowserEngineReady, getEngineStatus, getAllSessions, getActiveSessionCount, destroySession, destroyAllSessions } from './session';
export { BROWSER_TOOLS, BROWSER_TOOL_HANDLERS } from './tools';
export { validateUrl, sanitizeSelector, checkNavigationsPerMinute, truncateContent } from './security';

export function registerBrowserTools(): void {
  for (const tool of BROWSER_TOOLS) {
    registerLocalTool(tool);
  }

  for (const [name, handler] of Object.entries(BROWSER_TOOL_HANDLERS)) {
    registerToolHandler(name, handler);
  }

  logger.info('BROWSER', `Registered ${BROWSER_TOOLS.length} browser tools`);
}

export async function initBrowserSystem(): Promise<boolean> {
  const config = getBrowserConfig();
  if (!config.enabled) {
    logger.info('BROWSER', 'System disabled by config — tools available but will return graceful error');
    return false;
  }

  registerBrowserTools();
  const ready = await initBrowserEngine();

  if (ready) {
    logger.info('BROWSER', 'System initialized successfully');
  } else {
    logger.warn('BROWSER', 'Engine not ready — tools will return graceful degradation errors');
  }

  return ready;
}

export async function shutdownBrowserSystem(): Promise<void> {
  await shutdownBrowserEngine();
  logger.info('BROWSER', 'System shut down');
}
