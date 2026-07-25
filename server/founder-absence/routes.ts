import { Hono } from 'hono';
import { FounderAbsenceEngine } from './engine';
import {
  SetAbsenceSchema,
  UpdateConfigSchema,
  AbsenceFilterSchema,
  EvaluateDecisionSchema,
  SpendingRequestSchema,
  WeeklyReportSummarySchema,
} from './types';

export default function createFounderAbsenceRoutes(engine: FounderAbsenceEngine): Hono {
  const app = new Hono();

  app.get('/status', async (c) => {
    const summary = await engine.getCurrentModeSummary();
    return c.json(summary);
  });

  app.post('/status', async (c) => {
    const body = await c.req.json();
    const parsed = SetAbsenceSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Invalid input', details: parsed.error.flatten() }, 400);
    }
    try {
      const record = await engine.setAbsence(parsed.data);
      return c.json(record, 201);
    } catch (err) {
      return c.json({ error: String(err) }, 400);
    }
  });

  app.get('/status/:id', async (c) => {
    const id = c.req.param('id');
    const record = await engine.getAbsence(id);
    if (!record) return c.json({ error: 'Absence record not found' }, 404);
    return c.json(record);
  });

  app.get('/history', async (c) => {
    const query = c.req.query();
    const parsed = AbsenceFilterSchema.safeParse({
      limit: query.limit ? parseInt(query.limit) : undefined,
      offset: query.offset ? parseInt(query.offset) : undefined,
      level: query.level || undefined,
    });
    const filter = parsed.success ? parsed.data : {};
    const result = await engine.listAbsences(filter);
    return c.json(result);
  });

  app.get('/config', async (c) => {
    const config = await engine.getConfig();
    return c.json(config);
  });

  app.put('/config', async (c) => {
    const body = await c.req.json();
    const parsed = UpdateConfigSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Invalid input', details: parsed.error.flatten() }, 400);
    }
    try {
      const config = await engine.updateConfig(parsed.data);
      return c.json(config);
    } catch (err) {
      return c.json({ error: String(err) }, 400);
    }
  });

  app.post('/decisions/evaluate', async (c) => {
    const body = await c.req.json();
    const parsed = EvaluateDecisionSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Invalid input', details: parsed.error.flatten() }, 400);
    }
    try {
      const decision = await engine.evaluateDecision(parsed.data);
      return c.json(decision, 201);
    } catch (err) {
      return c.json({ error: String(err) }, 400);
    }
  });

  app.get('/decisions', async (c) => {
    const query = c.req.query();
    const result = await engine.getDecisions({
      limit: query.limit ? parseInt(query.limit) : undefined,
      offset: query.offset ? parseInt(query.offset) : undefined,
      action: query.action || undefined,
    });
    return c.json(result);
  });

  app.post('/spending/evaluate', async (c) => {
    const body = await c.req.json();
    const parsed = SpendingRequestSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Invalid input', details: parsed.error.flatten() }, 400);
    }
    try {
      const spending = await engine.evaluateSpending(parsed.data);
      return c.json(spending, 201);
    } catch (err) {
      return c.json({ error: String(err) }, 400);
    }
  });

  app.get('/spending', async (c) => {
    const query = c.req.query();
    const result = await engine.getSpendingLog({
      limit: query.limit ? parseInt(query.limit) : undefined,
      offset: query.offset ? parseInt(query.offset) : undefined,
      approved: query.approved !== undefined ? query.approved === 'true' : undefined,
    });
    return c.json(result);
  });

  app.post('/reports', async (c) => {
    const body = await c.req.json();
    const parsed = WeeklyReportSummarySchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Invalid input', details: parsed.error.flatten() }, 400);
    }
    try {
      const report = await engine.generateWeeklyReport(parsed.data);
      return c.json(report, 201);
    } catch (err) {
      return c.json({ error: String(err) }, 400);
    }
  });

  app.get('/reports/:id', async (c) => {
    const id = c.req.param('id');
    const report = await engine.getReport(id);
    if (!report) return c.json({ error: 'Report not found' }, 404);
    return c.json(report);
  });

  app.get('/reports', async (c) => {
    const absenceId = c.req.query('absenceId') || undefined;
    const reports = await engine.listReports(absenceId);
    return c.json(reports);
  });

  app.get('/stats', async (c) => {
    const stats = await engine.getStats();
    return c.json(stats);
  });

  return app;
}
