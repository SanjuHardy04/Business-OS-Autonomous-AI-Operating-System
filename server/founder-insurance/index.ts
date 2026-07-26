export { FounderInsuranceEngine } from './engine';
export { createFounderInsuranceRoutes };
export * from './types';

import { FounderInsuranceEngine } from './engine';
import createFounderInsuranceRoutes from './routes';

let engine: FounderInsuranceEngine | null = null;

export function getFounderInsuranceEngine(): FounderInsuranceEngine {
  if (!engine) throw new Error('FounderInsuranceEngine not initialized. Call initFounderInsurance() first.');
  return engine;
}

export async function initFounderInsurance(dataDir?: string): Promise<{ engine: FounderInsuranceEngine; routes: import('hono').Hono }> {
  if (engine) return { engine, routes: createFounderInsuranceRoutes(engine) };
  engine = new FounderInsuranceEngine({ dataDir });
  await engine.init();
  const routes = createFounderInsuranceRoutes(engine);
  return { engine, routes };
}

export async function shutdownFounderInsurance(): Promise<void> {
  if (engine) {
    await engine.shutdown();
    engine = null;
  }
}
