import { Hono } from 'hono';
import { costAnalyticsEngine } from '../agents/infra/cost-analytics';

const app = new Hono();

app.get('/', (c) => {
  return c.json(costAnalyticsEngine.getOverview());
});

app.get('/breakdown', (c) => {
  const result = costAnalyticsEngine.getPeriodBreakdown({
    startDate: c.req.query('startDate') || undefined,
    endDate: c.req.query('endDate') || undefined,
    period: (c.req.query('period') as 'day' | 'week' | 'month') || undefined,
  });
  return c.json(result);
});

app.get('/agent-breakdown', (c) => {
  const limit = c.req.query('limit') ? parseInt(c.req.query('limit')!, 10) : undefined;
  return c.json(costAnalyticsEngine.getAgentBreakdown({ limit }));
});

app.get('/model-breakdown', (c) => {
  const limit = c.req.query('limit') ? parseInt(c.req.query('limit')!, 10) : undefined;
  return c.json(costAnalyticsEngine.getModelBreakdown({ limit }));
});

app.get('/trend', (c) => {
  const days = c.req.query('days') ? parseInt(c.req.query('days')!, 10) : 30;
  return c.json(costAnalyticsEngine.getTrend(days));
});

app.get('/forecast', (c) => {
  return c.json(costAnalyticsEngine.getForecast());
});

app.get('/top-agents', (c) => {
  const limit = c.req.query('limit') ? parseInt(c.req.query('limit')!, 10) : 10;
  return c.json(costAnalyticsEngine.getTopCostAgents(limit));
});

app.get('/budget-alerts', (c) => {
  return c.json(costAnalyticsEngine.getBudgetAlerts());
});

app.get('/export', (c) => {
  const format = c.req.query('format') || 'json';
  const startDate = c.req.query('startDate') || undefined;
  const endDate = c.req.query('endDate') || undefined;

  if (format === 'csv') {
    const csv = costAnalyticsEngine.exportCSV({ startDate, endDate });
    c.header('Content-Type', 'text/csv');
    c.header('Content-Disposition', 'attachment; filename="cost-analytics.csv"');
    return c.body(csv);
  }

  return c.json(costAnalyticsEngine.getExportRows({ startDate, endDate }));
});

app.get('/stats', (c) => {
  return c.json(costAnalyticsEngine.getStats());
});

app.get('/health', (c) => {
  return c.json(costAnalyticsEngine.getHealth());
});

export default app;
