import { Hono } from 'hono';
import { complianceEngine } from '../agents/infra/compliance';

const app = new Hono();

app.get('/', (c) => {
  return c.json(complianceEngine.getStatus());
});

app.put('/enable', (c) => {
  complianceEngine.enable();
  return c.json({ status: 'compliance_mode_enabled' });
});

app.put('/disable', (c) => {
  complianceEngine.disable();
  return c.json({ status: 'compliance_mode_disabled' });
});

app.get('/config', (c) => {
  return c.json(complianceEngine.getConfig());
});

app.patch('/config', async (c) => {
  let body: Record<string, unknown>;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }
  const cfg = complianceEngine.updateConfig(body as any);
  return c.json(cfg);
});

app.post('/report', (c) => {
  const report = complianceEngine.generateReport();
  return c.json(report);
});

app.get('/report', (c) => {
  const status = complianceEngine.getStatus();
  if (!status.report) return c.json({ error: 'No report generated yet. POST /api/compliance/report to generate one.' }, 404);
  return c.json(status.report);
});

app.get('/retention', (c) => {
  return c.json({
    categories: complianceEngine.getRetentionCategories(),
    config: {
      auditLogRetentionDays: complianceEngine.getConfig().auditLogRetentionDays,
      journalRetentionDays: complianceEngine.getConfig().journalRetentionDays,
      traceRetentionDays: complianceEngine.getConfig().traceRetentionDays,
      snapshotRetentionCount: complianceEngine.getConfig().snapshotRetentionCount,
    },
  });
});

app.post('/retention/sweep', (c) => {
  const result = complianceEngine.sweepRetention();
  return c.json(result);
});

app.get('/stats', (c) => {
  return c.json(complianceEngine.getStats());
});

app.get('/health', (c) => {
  return c.json(complianceEngine.health());
});

export default app;
