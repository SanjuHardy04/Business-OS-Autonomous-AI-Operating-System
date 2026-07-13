import { Hono } from 'hono';
import type { CommServices } from '../comm';
import { createCommRoutes } from '../comm/routes';

export function createCommRouter(services: CommServices): Hono {
  return createCommRoutes(services.store, services.bus, services.contextManager);
}
