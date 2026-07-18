import { Hono } from 'hono';
import { fusionEngine, FusionConfigSchema } from '../agents/advanced/provider-fusion';

const app = new Hono();

/**
 * Multi-Provider Fusion API — combines answers from multiple LLM providers into one.
 *
 * All endpoints are config-gated at the engine level (FusionConfig.enabled, default OFF).
 * Mutation endpoints (PUT /config, POST /import) mutate runtime engine state; in
 * production, gate these behind auth + rate limiting (see ADR-005).
 *
 * @example
 * POST /api/provider-fusion/fuse
 *   body: { prompt: string, system?: string, providers?: {name,model?,weight?}[], strategy?: 'weightedVote'|'majority'|'longest'|'llmSynthesize' }
 *   → 200 { answer, strategy, contributions[], weights, okCount, errorCount, durationMs }
 *   → 400 { error } when no providers / no resolver configured
 *
 * GET  /config                 → current FusionConfig
 * PUT  /config                 → merge partial FusionConfig (Zod-validated)
 * GET  /stats                  → FusionStats
 * GET  /health                 → { status: 'healthy'|'degraded'|'critical', ... }
 * POST /reset                  → { success: true }
 * GET  /export                 → { state: string } (JSON-serialized config+stats)
 * POST /import                 → { success: true } body: { state: string }
 */

app.post('/fuse', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body.prompt !== 'string') {
    return c.json({ error: 'prompt (string) is required' }, 400);
  }
  // Provider resolver: use the engine's configured resolver (router-provided) or reject
  try {
    const result = await fusionEngine.fuse({
      prompt: body.prompt,
      system: typeof body.system === 'string' ? body.system : undefined,
      providers: Array.isArray(body.providers) ? body.providers : undefined,
      strategy: body.strategy,
    });
    return c.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return c.json({ error: msg }, 400);
  }
});

app.get('/config', (c) => c.json(fusionEngine.getConfig()));

app.put('/config', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const config = fusionEngine.updateConfig(FusionConfigSchema.partial().parse(body));
  return c.json(config);
});

app.get('/stats', (c) => c.json(fusionEngine.getStats()));

app.get('/health', (c) => c.json(fusionEngine.getHealth()));

app.post('/reset', (c) => {
  fusionEngine.reset();
  return c.json({ success: true });
});

app.get('/export', (c) => c.json({ state: fusionEngine.exportState() }));

app.post('/import', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (typeof body?.state !== 'string') return c.json({ error: 'state (string) is required' }, 400);
  try {
    fusionEngine.importState(body.state);
  } catch {
    return c.json({ error: 'Invalid state JSON' }, 400);
  }
  return c.json({ success: true });
});

export default app;
