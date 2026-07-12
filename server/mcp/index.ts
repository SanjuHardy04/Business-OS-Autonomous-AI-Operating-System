export * from './types';
export * from './security';
export * from './permissions';
export * from './store';
export * from './client';
export * from './server';
export * from './registry';
export * from './hot-reload';

export function initMcpSystem(): void {
  const { initMcpStores } = require('./store');
  const { discoverServers, startHealthChecks } = require('./registry');
  const { startHotReload } = require('./hot-reload');

  initMcpStores();
  discoverServers().catch(() => {});
  startHealthChecks();
  startHotReload();
}
