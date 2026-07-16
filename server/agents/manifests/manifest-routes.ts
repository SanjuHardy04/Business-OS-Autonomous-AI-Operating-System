import { Router, Request, Response } from 'express';
import { ManifestStore } from './manifest-store';
import { manifestToAgentConfig } from './manifest-loader';

export function createManifestRoutes(store: ManifestStore): Router {
  const router = Router();

  router.get('/manifests', async (_req: Request, res: Response) => {
    await store.reload();
    res.json({ manifests: store.list(), count: store.list().length });
  });

  router.get('/manifests/health', async (_req: Request, res: Response) => {
    res.json({ status: 'ok', ...store.getHealth() });
  });

  router.get('/manifests/:id', async (req: Request, res: Response) => {
    await store.reload();
    const manifest = store.get(req.params.id);
    if (!manifest) {
      res.status(404).json({ error: 'Manifest not found' });
      return;
    }
    res.json({ manifest });
  });

  router.get('/manifests/:id/agent-config', async (req: Request, res: Response) => {
    await store.reload();
    const manifest = store.get(req.params.id);
    if (!manifest) {
      res.status(404).json({ error: 'Manifest not found' });
      return;
    }
    res.json({ agentConfig: manifestToAgentConfig(manifest) });
  });

  router.post('/manifests', async (req: Request, res: Response) => {
    try {
      const manifest = await store.set(req.body);
      res.status(201).json({ manifest });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid manifest';
      res.status(400).json({ error: msg });
    }
  });

  router.delete('/manifests/:id', async (req: Request, res: Response) => {
    const deleted = await store.delete(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Manifest not found' });
      return;
    }
    res.json({ deleted: true });
  });

  return router;
}
