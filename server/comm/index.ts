import * as path from 'node:path';
import { CommStore } from './store';
import { CommBus } from './bus';
import { ContextManager } from './contexts';
import { getDefaultRegistrations, getSeedContexts } from './seeds';
import { AgentInfoSchema, ContextSchema } from './types';
import { getConfig, resetConfig, loadConfigFromFile } from './config';

export { CommStore } from './store';
export { CommBus } from './bus';
export { ContextManager } from './contexts';
export { MessageRouter } from './router';
export { getConfig, updateConfig, resetConfig } from './config';
export * from './types';

let store: CommStore | null = null;
let bus: CommBus | null = null;
let contextManager: ContextManager | null = null;
let zombieInterval: ReturnType<typeof setInterval> | null = null;

export function getStore(): CommStore {
  if (!store) throw new Error('CommStore not initialized. Call initComm() first.');
  return store;
}

export function getBus(): CommBus {
  if (!bus) throw new Error('CommBus not initialized. Call initComm() first.');
  return bus;
}

export function getContextManager(): ContextManager {
  if (!contextManager) throw new Error('ContextManager not initialized. Call initComm() first.');
  return contextManager;
}

export interface CommServices {
  store: CommStore;
  bus: CommBus;
  contextManager: ContextManager;
}

export function initComm(dataDir: string, configPath?: string): CommServices {
  if (configPath) {
    loadConfigFromFile(configPath);
  }

  const commDir = path.join(dataDir, 'comm', 'v1');
  store = new CommStore(commDir);

  bus = new CommBus(store);
  contextManager = new ContextManager(store);

  zombieInterval = setInterval(() => {
    if (bus) {
      const zombies = bus.checkForZombies();
      if (zombies.length > 0) {
        console.log(`[CommBus] Detected ${zombies.length} zombie agent(s): ${zombies.map(z => z.agentId).join(', ')}`);
      }
    }
  }, getConfig().healthCheckIntervalMs);

  return { store, bus, contextManager };
}

export function seedDefaultAgents(): number {
  if (!store) return 0;
  const registrations = getDefaultRegistrations();
  let count = 0;
  for (const reg of registrations) {
    const agentInfo = AgentInfoSchema.parse({
      ...reg,
      registeredAt: new Date().toISOString(),
      lastHeartbeat: null,
      status: 'active',
    });
    if (store.registerAgent(agentInfo)) {
      count++;
    }
  }
  return count;
}

export function seedDefaultContexts(creatorId: string = 'orchestrator-ai'): number {
  if (!contextManager) return 0;
  const seedContexts = getSeedContexts();
  let count = 0;
  for (const ctx of seedContexts) {
    const parsed = ContextSchema.parse({
      ...ctx,
      contextId: crypto.randomUUID(),
      createdBy: creatorId,
      created: new Date().toISOString(),
      resolvedAt: null,
      status: 'active',
      thread: [],
    });
    if (store && store.createContext(parsed)) {
      count++;
    }
  }
  return count;
}

export function shutdownComm(): void {
  if (zombieInterval) {
    clearInterval(zombieInterval);
    zombieInterval = null;
  }
  if (bus) {
    bus.cleanup();
    bus = null;
  }
  if (store) {
    store.cleanup();
    store = null;
  }
  contextManager = null;
}
