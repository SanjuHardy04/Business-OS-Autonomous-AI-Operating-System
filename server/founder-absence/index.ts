export { FounderAbsenceEngine } from './engine';
export { createFounderAbsenceRoutes };
export * from './types';

import { FounderAbsenceEngine } from './engine';
import createFounderAbsenceRoutes from './routes';

let engine: FounderAbsenceEngine | null = null;

export function getFounderAbsenceEngine(): FounderAbsenceEngine {
  if (!engine) throw new Error('FounderAbsenceEngine not initialized. Call initFounderAbsence() first.');
  return engine;
}

export async function initFounderAbsence(dataDir?: string): Promise<{ engine: FounderAbsenceEngine; routes: import('hono').Hono }> {
  if (engine) return { engine, routes: createFounderAbsenceRoutes(engine) };
  engine = new FounderAbsenceEngine({ dataDir });
  await engine.init();
  const routes = createFounderAbsenceRoutes(engine);
  return { engine, routes };
}

export async function shutdownFounderAbsence(): Promise<void> {
  if (engine) {
    await engine.shutdown();
    engine = null;
  }
}
