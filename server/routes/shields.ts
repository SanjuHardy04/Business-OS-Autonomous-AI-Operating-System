import { Hono } from 'hono';
import { ShieldEngine } from '../shields/shield-engine';
import { SHIELD_POINTS, SealState, type ModuleSnapshot } from '../shields/shield-types';
import { createHandler } from '../lib/BaseRouter';

const app = new Hono();

app.get('/status', createHandler(async (c) => {
  const engine = ShieldEngine.getInstance();
  const sealState = engine.getSealState();
  const token = engine.isSealed() ? {
    sealedBy: sealState.token?.sealedBy,
    timestamp: sealState.token?.timestamp,
    modules: sealState.token?.modules,
    hash: sealState.token?.hash?.slice(0, 16) + '...',
  } : null;
  return c.json({
    state: sealState.state,
    sealed: engine.isSealed(),
    token,
    shieldPoints: SHIELD_POINTS.map(sp => ({
      name: sp.name,
      file: sp.file,
      mutationPoints: sp.mutationPoints.length,
    })),
  });
}));

app.post('/seal', createHandler(async (c) => {
  const engine = ShieldEngine.getInstance();
  const raw = await c.req.text().catch(() => '{}');
  let body: { sealedBy?: string; snapshots?: ModuleSnapshot[] } = {};
  try { body = JSON.parse(raw); } catch { /* use empty */ }
  const sealedBy = body.sealedBy || 'system';
  const snapshots = body.snapshots || [];
  const token = engine.seal(snapshots, sealedBy);
  return c.json({
    sealed: true,
    token: {
      sealedBy: token.sealedBy,
      timestamp: token.timestamp,
      modules: token.modules,
      hash: token.hash.slice(0, 16) + '...',
    },
  }, 201);
}));

app.post('/unseal', createHandler(async (c) => {
  const engine = ShieldEngine.getInstance();
  const raw = await c.req.text().catch(() => '{}');
  let body: { callerId?: string } = {};
  try { body = JSON.parse(raw); } catch { /* use empty */ }
  engine.unseal(body.callerId || 'api');
  return c.json({
    sealed: false,
    state: engine.getSealState().state,
  });
}));

app.get('/health', createHandler(async (c) => {
  const engine = ShieldEngine.getInstance();
  const sealState = engine.getSealState();
  const verification = sealState.state === SealState.Sealed
    ? engine.verifySeal()
    : { intact: true, state: sealState.state };
  return c.json({
    healthy: sealState.state === SealState.Unsealed || verification.intact,
    state: sealState.state,
    intact: verification.intact,
    shieldPointsTotal: SHIELD_POINTS.length,
  });
}));

export default app;
