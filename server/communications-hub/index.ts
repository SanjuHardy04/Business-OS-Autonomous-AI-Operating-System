import { HubEngine } from './engine';
import { EmailAdapter } from './email-adapter';
import { createCommunicationsHubRoutes } from './routes';

export { HubEngine } from './engine';
export { EmailAdapter } from './email-adapter';
export { createCommunicationsHubRoutes } from './routes';
export * from './types';

let hubEngine: HubEngine | null = null;
let emailAdapter: EmailAdapter | null = null;

export function getHubEngine(): HubEngine {
  if (!hubEngine) throw new Error('Communications Hub not initialized. Call initCommunicationsHub() first.');
  return hubEngine;
}

export function getEmailAdapter(): EmailAdapter | null {
  return emailAdapter;
}

export function initCommunicationsHub(dataDir: string, config?: Partial<import('./types').HubConfig>): { engine: HubEngine; emailAdapter: EmailAdapter; routes: import('hono').Hono } {
  hubEngine = new HubEngine(dataDir, config);
  emailAdapter = new EmailAdapter();
  const routes = createCommunicationsHubRoutes(hubEngine, emailAdapter);
  return { engine: hubEngine, emailAdapter, routes };
}

export function shutdownCommunicationsHub(): void {
  hubEngine = null;
  emailAdapter = null;
}
