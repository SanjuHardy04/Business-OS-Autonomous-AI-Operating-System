import { IrreversibleActionGuard } from './engine';
import createIrreversibleGuardRoutes from './routes';

export { IrreversibleActionGuard } from './engine';
export { createIrreversibleGuardRoutes };
export * from './types';

let engine: IrreversibleActionGuard | null = null;

export function getIrreversibleGuardEngine(): IrreversibleActionGuard {
  if (!engine) throw new Error('IrreversibleActionGuard not initialized. Call initIrreversibleGuard() first.');
  return engine;
}

export async function initIrreversibleGuard(dataDir?: string): Promise<{ engine: IrreversibleActionGuard; routes: import('hono').Hono }> {
  if (engine) return { engine, routes: createIrreversibleGuardRoutes(engine) };
  engine = new IrreversibleActionGuard({ dataDir });
  await engine.init();
  const routes = createIrreversibleGuardRoutes(engine);
  return { engine, routes };
}

export async function shutdownIrreversibleGuard(): Promise<void> {
  if (engine) {
    await engine.shutdown();
    engine = null;
  }
}
