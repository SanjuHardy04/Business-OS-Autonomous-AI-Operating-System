import { AcquisitionReadinessEngine, type CollectorMap } from './engine';
import createAcquisitionReadinessRoutes from './routes';

export { AcquisitionReadinessEngine } from './engine';
export { createAcquisitionReadinessRoutes };
export * from './types';

let engine: AcquisitionReadinessEngine | null = null;

export function getAcquisitionReadinessEngine(): AcquisitionReadinessEngine {
  if (!engine) throw new Error('AcquisitionReadinessEngine not initialized. Call initAcquisitionReadiness() first.');
  return engine;
}

export function initAcquisitionReadiness(deps?: { collectors?: CollectorMap }): { engine: AcquisitionReadinessEngine; routes: import('hono').Hono } {
  if (engine) return { engine, routes: createAcquisitionReadinessRoutes(engine) };
  engine = new AcquisitionReadinessEngine(deps);
  engine.init();
  const routes = createAcquisitionReadinessRoutes(engine);
  return { engine, routes };
}

export function shutdownAcquisitionReadiness(): void {
  if (engine) {
    engine.shutdown();
    engine = null;
  }
}
