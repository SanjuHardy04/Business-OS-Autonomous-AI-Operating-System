import { DevilsAdvocateEngine } from './engine';
import createDevilsAdvocateRoutes from './routes';

export { DevilsAdvocateEngine } from './engine';
export { createDevilsAdvocateRoutes };
export * from './types';

let engine: DevilsAdvocateEngine | null = null;

export function getDevilsAdvocateEngine(): DevilsAdvocateEngine {
  if (!engine) throw new Error('DevilsAdvocateEngine not initialized. Call initDevilsAdvocate() first.');
  return engine;
}

export async function initDevilsAdvocate(dataDir?: string): Promise<{ engine: DevilsAdvocateEngine; routes: import('hono').Hono }> {
  if (engine) return { engine, routes: createDevilsAdvocateRoutes(engine) };
  engine = new DevilsAdvocateEngine({ dataDir });
  await engine.init();
  const routes = createDevilsAdvocateRoutes(engine);
  return { engine, routes };
}

export async function shutdownDevilsAdvocate(): Promise<void> {
  if (engine) {
    await engine.shutdown();
    engine = null;
  }
}
