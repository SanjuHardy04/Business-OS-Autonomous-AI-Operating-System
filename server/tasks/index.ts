import { TaskEngine } from './engine';
import createTaskRoutes from './routes';

export { TaskEngine } from './engine';
export { createTaskRoutes };
export * from './types';

let engine: TaskEngine | null = null;

export function getTaskEngine(): TaskEngine {
  if (!engine) throw new Error('TaskEngine not initialized. Call initTaskEngine() first.');
  return engine;
}

export async function initTaskEngine(): Promise<TaskEngine> {
  if (engine) return engine;
  engine = new TaskEngine();
  await engine.init();
  return engine;
}

export async function shutdownTaskEngine(): Promise<void> {
  if (engine) {
    await engine.shutdown();
    engine = null;
  }
}

export function createRoutes(): ReturnType<typeof createTaskRoutes> {
  return createTaskRoutes(getTaskEngine());
}
