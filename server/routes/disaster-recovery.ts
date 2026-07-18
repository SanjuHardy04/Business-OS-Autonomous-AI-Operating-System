import { Hono } from 'hono';
import { disasterRecovery } from '../agents/infra/disaster-recovery';

const app = new Hono();

app.get('/stores', (c) => {
  return c.json({ stores: disasterRecovery.listStores() });
});

app.post('/snapshot', async (c) => {
  let body: Record<string, unknown> = {};
  try {
    body = await c.req.json();
  } catch {}
  try {
    const snaps = typeof body.storeName === 'string' && body.storeName
      ? disasterRecovery.snapshot(body.storeName)
      : disasterRecovery.snapshot();
    return c.json({ snapshots: snaps }, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

app.get('/snapshots', (c) => {
  const storeName = c.req.query('storeName');
  if (storeName) {
    return c.json({ storeName, snapshots: disasterRecovery.listSnapshots(storeName) });
  }
  return c.json({ snapshots: disasterRecovery.listAllSnapshots() });
});

app.post('/restore', async (c) => {
  let body: Record<string, unknown>;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }
  if (typeof body.storeName !== 'string' || !body.storeName) return c.json({ error: 'storeName is required' }, 400);
  if (typeof body.timestamp !== 'string' || !body.timestamp) return c.json({ error: 'timestamp is required' }, 400);
  const result = disasterRecovery.restore(body.storeName, body.timestamp);
  if (!result) return c.json({ error: 'Snapshot not found' }, 404);
  return c.json(result);
});

app.post('/restore-latest', async (c) => {
  let body: Record<string, unknown>;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }
  if (typeof body.storeName !== 'string' || !body.storeName) return c.json({ error: 'storeName is required' }, 400);
  const result = disasterRecovery.restoreLatest(body.storeName);
  if (!result) return c.json({ error: 'No snapshots found' }, 404);
  return c.json(result);
});

app.get('/export/:storeName/:timestamp', (c) => {
  const { storeName, timestamp } = c.req.param();
  const decodedTimestamp = decodeURIComponent(timestamp);
  const snapshot = disasterRecovery.exportSnapshot(storeName, decodedTimestamp);
  if (!snapshot) return c.json({ error: 'Snapshot not found' }, 404);
  return c.json(snapshot);
});

app.post('/import', async (c) => {
  let body: Record<string, unknown>;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }
  if (typeof body.storeName !== 'string' || !body.storeName) return c.json({ error: 'storeName is required' }, 400);
  if (body.data === undefined) return c.json({ error: 'data is required' }, 400);
  const snapshot = disasterRecovery.importSnapshot(
    body.storeName,
    body.data,
    typeof body.timestamp === 'string' ? body.timestamp : undefined,
  );
  return c.json(snapshot, 201);
});

app.post('/register', async (c) => {
  let body: Record<string, unknown>;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }
  if (typeof body.storeName !== 'string' || !body.storeName) return c.json({ error: 'storeName is required' }, 400);
  if (!body.store || typeof body.store !== 'object') return c.json({ error: 'store with exportData/importData is required' }, 400);
  try {
    disasterRecovery.registerStore(body.storeName, body.store as any);
    return c.json({ storeName: body.storeName, status: 'registered' }, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 409);
  }
});

app.delete('/stores/:storeName', (c) => {
  const { storeName } = c.req.param();
  const removed = disasterRecovery.unregisterStore(storeName);
  if (!removed) return c.json({ error: 'Store not found' }, 404);
  return c.json({ storeName, status: 'unregistered' });
});

app.delete('/snapshots', (c) => {
  const storeName = c.req.query('storeName');
  disasterRecovery.clearSnapshots(storeName || undefined);
  return c.json({ status: 'cleared' });
});

app.get('/stats', (c) => {
  return c.json(disasterRecovery.getStats());
});

app.get('/health', (c) => {
  return c.json(disasterRecovery.health());
});

export default app;
