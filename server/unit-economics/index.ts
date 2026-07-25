import { UnitEconomicsEngine } from './engine';
import createUnitEconomicsRoutes from './routes';

export { UnitEconomicsEngine } from './engine';
export { createUnitEconomicsRoutes };
export * from './types';

let engine: UnitEconomicsEngine | null = null;

export function getUnitEconomicsEngine(): UnitEconomicsEngine {
  if (!engine) throw new Error('UnitEconomicsEngine not initialized. Call initUnitEconomics() first.');
  return engine;
}

export async function initUnitEconomics(config?: Partial<import('./types').UnitEconomicsConfig>): Promise<{ engine: UnitEconomicsEngine; routes: import('hono').Hono }> {
  if (engine) return { engine, routes: createUnitEconomicsRoutes(engine) };
  engine = new UnitEconomicsEngine(config);
  await engine.init();
  const routes = createUnitEconomicsRoutes(engine);
  return { engine, routes };
}

export async function shutdownUnitEconomics(): Promise<void> {
  if (engine) {
    await engine.shutdown();
    engine = null;
  }
}
