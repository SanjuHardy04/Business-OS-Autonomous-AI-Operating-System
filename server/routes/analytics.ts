import { Hono } from 'hono';
import { getAgents } from '../store';

const app = new Hono();

app.get('/health', async (c) => {
  const org = (c as any).get('orgId') as string | undefined;
  const agents = await getAgents(org);
  const layers = agents.map(a => ({
    name: a.name,
    health: a.status === 'active' ? 100 : a.status === 'degraded' ? 60 : 0,
    status: a.status === 'active' ? 'Online' : a.status === 'degraded' ? 'Degraded' : a.status === 'paused' ? 'Paused' : 'Offline',
    deptId: a.id,
  }));
  return c.json(layers);
});

app.get('/costs', async (c) => {
  const org = (c as any).get('orgId') as string | undefined;
  const agents = await getAgents(org);
  const totalSpend = agents.reduce((s, a) => s + a.costToday, 0);
  const totalBudget = agents.reduce((s, a) => s + a.dailyBudget, 0);
  const byDept = agents.map(a => ({
    id: a.id, name: a.name, icon: a.icon,
    costToday: a.costToday, dailyBudget: a.dailyBudget,
    usagePct: Math.round((a.costToday / a.dailyBudget) * 100),
  }));
  return c.json({ totalSpend, totalBudget, byDept });
});

app.get('/revenue', (c) => {
  return c.json({
    totalRevenue: 0, mrr: 0, projectedArr: 0, grossMargin: null,
    chartData: [], channelData: [],
    unitEconomics: { cac: null, ltv: null, ltvCac: null, arpu: null, churnRate: null },
  });
});

app.get('/benchmarks', (c) => {
  return c.json({ models: [], overallAccuracy: null });
});

export default app;