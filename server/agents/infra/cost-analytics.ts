import { costManager } from '../../ai/cost-manager';
import { getAllBudgets, getBudget } from '../../governance/budget';
import { readCostLines } from '../../observability/logger';
import type { LogEntry } from '../../observability/logger';
import type { AgentBudget } from '../../governance/types';

export interface PeriodOption {
  startDate?: string;
  endDate?: string;
  period?: 'day' | 'week' | 'month';
}

export interface AgentBreakdownRow {
  agentId: string;
  totalCost: number;
  totalRequests: number;
  totalTokens: number;
  model: string;
}

export interface ModelBreakdownRow {
  model: string;
  totalCost: number;
  totalRequests: number;
  totalTokens: number;
}

export interface TrendPoint {
  date: string;
  cost: number;
  requests: number;
  savings: number;
}

export interface ForecastPoint {
  date: string;
  actualCost: number;
  projectedCost: number;
}

export interface TopAgentRow {
  agentId: string;
  totalCost: number;
  totalRequests: number;
  avgCostPerRequest: number;
  dailyBudget: number;
  budgetUsed: number;
  budgetPct: number;
}

export interface BudgetAlert {
  agentId: string;
  dailyLimit: number;
  monthlyLimit: number;
  spentToday: number;
  spentThisMonth: number;
  dailyPct: number;
  monthlyPct: number;
  status: 'ok' | 'warning' | 'critical';
}

export interface OverviewSummary {
  totalSpendAllTime: number;
  spendMTD: number;
  projectedEOM: number;
  avgDailyLast7Days: number;
  totalSavings: number;
  savingsPct: number;
  totalRequests: number;
  activeModels: number;
  activeAgents: number;
  budgetAlerts: { critical: number; warning: number };
  topAgent: string | null;
  topAgentSpend: number;
}

export interface ExportRow {
  date: string;
  agentId: string;
  model: string;
  taskType: string;
  tokensIn: number;
  tokensOut: number;
  cost: number;
  savings: number;
}

export interface EngineStats {
  uptimeHours: number;
  cacheSize: number;
  sourceStatus: { costManager: boolean; governanceBudgets: boolean; costLogs: boolean };
  lastComputedAt: string;
  version: string;
}

const MS_PER_DAY = 86_400_000;

function now(): number {
  return Date.now();
}

function startOfMonth(ts = now()): number {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}

function startOfDay(ts = now()): number {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function daysAgo(n: number): number {
  return now() - n * MS_PER_DAY;
}

function formatDate(ts: number): string {
  return new Date(ts).toISOString().slice(0, 10);
}

function parseLogEntryCost(entry: LogEntry): number {
  return typeof entry.d?.cost === 'number' ? entry.d.cost : 0;
}

function parseLogEntryModel(entry: LogEntry): string {
  return typeof entry.d?.model === 'string' ? entry.d.model : 'unknown';
}

function parseLogEntryAgent(entry: LogEntry): string {
  return typeof entry.d?.agentId === 'string' ? entry.d.agentId : 'unknown';
}

function parseLogEntryTokens(entry: LogEntry): { in: number; out: number } {
  const tokensIn = typeof entry.d?.tokensIn === 'number' ? entry.d.tokensIn : 0;
  const tokensOut = typeof entry.d?.tokensOut === 'number' ? entry.d.tokensOut : 0;
  return { in: tokensIn, out: tokensOut };
}

export class CostAnalyticsEngine {
  private startTime = now();
  private cache = new Map<string, { data: unknown; expiresAt: number }>();
  private cacheTTLMs = 60_000;

  private fromCache<T>(key: string): T | null {
    const hit = this.cache.get(key);
    if (hit && hit.expiresAt > now()) return hit.data as T;
    this.cache.delete(key);
    return null;
  }

  private toCache<T>(key: string, data: T): void {
    this.cache.set(key, { data, expiresAt: now() + this.cacheTTLMs });
  }

  clearCache(): void {
    this.cache.clear();
  }

  getStats(): EngineStats {
    return {
      uptimeHours: Math.round((now() - this.startTime) / 3_600_000 * 100) / 100,
      cacheSize: this.cache.size,
      sourceStatus: {
        costManager: true,
        governanceBudgets: true,
        costLogs: true,
      },
      lastComputedAt: new Date().toISOString(),
      version: '1.0.0',
    };
  }

  getHealth(): { status: string; uptimeHours: number; cacheSize: number } {
    return {
      status: 'healthy',
      uptimeHours: Math.round((now() - this.startTime) / 3_600_000 * 100) / 100,
      cacheSize: this.cache.size,
    };
  }

  private getLogEntries(agentId?: string): LogEntry[] {
    try {
      return readCostLines(agentId, 5000);
    } catch {
      return [];
    }
  }

  private mergeCostRecords() {
    const cm = costManager.getStats();
    const inMemory = cm.recentRecords || [];

    const logEntries = this.getLogEntries();

    const map = new Map<string, {
      totalCost: number;
      totalRequests: number;
      totalTokensIn: number;
      totalTokensOut: number;
      agents: Map<string, { cost: number; requests: number }>;
      models: Map<string, { cost: number; requests: number; tokens: number }>;
      byDate: Map<string, { cost: number; requests: number; savings: number }>;
    }>();

    const root = {
      totalCost: 0,
      totalRequests: 0,
      totalTokensIn: 0,
      totalTokensOut: 0,
      agents: new Map<string, { cost: number; requests: number }>(),
      models: new Map<string, { cost: number; requests: number; tokens: number }>(),
      byDate: new Map<string, { cost: number; requests: number; savings: number }>(),
    };
    map.set('_root', root);

    for (const r of inMemory) {
      root.totalCost += r.cost || 0;
      root.totalRequests++;
      root.totalTokensIn += r.inputTokens || 0;
      root.totalTokensOut += r.outputTokens || 0;

      const agent = root.agents.get(r.agentId) || { cost: 0, requests: 0 };
      agent.cost += r.cost || 0;
      agent.requests++;
      root.agents.set(r.agentId, agent);

      const model = root.models.get(r.model) || { cost: 0, requests: 0, tokens: 0 };
      model.cost += r.cost || 0;
      model.requests++;
      model.tokens += (r.inputTokens || 0) + (r.outputTokens || 0);
      root.models.set(r.model, model);

      const day = formatDate(r.timestamp);
      const d = root.byDate.get(day) || { cost: 0, requests: 0, savings: 0 };
      d.cost += r.cost || 0;
      d.requests++;
      root.byDate.set(day, d);
    }

    for (const entry of logEntries) {
      const cost = parseLogEntryCost(entry);
      if (cost <= 0) continue;
      root.totalCost += cost;
      root.totalRequests++;

      const agentId = parseLogEntryAgent(entry);
      const agent = root.agents.get(agentId) || { cost: 0, requests: 0 };
      agent.cost += cost;
      agent.requests++;
      root.agents.set(agentId, agent);

      const modelN = parseLogEntryModel(entry);
      const tokens = parseLogEntryTokens(entry);
      const model = root.models.get(modelN) || { cost: 0, requests: 0, tokens: 0 };
      model.cost += cost;
      model.requests++;
      model.tokens += tokens.in + tokens.out;
      root.models.set(modelN, model);

      const day = entry.t ? entry.t.slice(0, 10) : formatDate(now());
      const d = root.byDate.get(day) || { cost: 0, requests: 0, savings: 0 };
      d.cost += cost;
      d.requests++;
      root.byDate.set(day, d);
    }

    return root;
  }

  getOverview(): OverviewSummary {
    const cached = this.fromCache<OverviewSummary>('overview');
    if (cached) return cached;

    const cm = costManager.getStats();

    const mtdStart = startOfMonth();
    const spendMTD = costManager.getSpendSince(mtdStart);

    const sevenDaysAgo = daysAgo(7);
    const spendLast7 = costManager.getSpendSince(sevenDaysAgo);
    const avgDailyLast7Days = Math.round(spendLast7 / 7 * 100) / 100;

    const today = startOfDay();
    const daysInMonth = new Date().getDate();
    const daysTotal = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();
    const remainingDays = daysTotal - daysInMonth + 1;
    const projectedEOM = Math.round((spendMTD + avgDailyLast7Days * remainingDays) * 100) / 100;

    const merged = this.mergeCostRecords();
    const activeAgents = merged.agents.size;
    const activeModels = merged.models.size;

    let topAgent: string | null = null;
    let topAgentSpend = 0;
    for (const [id, a] of merged.agents) {
      if (a.cost > topAgentSpend) {
        topAgentSpend = a.cost;
        topAgent = id;
      }
    }

    let criticalAlerts = 0;
    let warningAlerts = 0;
    try {
      const alerts = this.getBudgetAlerts();
      for (const a of alerts) {
        if (a.status === 'critical') criticalAlerts++;
        if (a.status === 'warning') warningAlerts++;
      }
    } catch { /* best-effort */ }

    const result: OverviewSummary = {
      totalSpendAllTime: Math.round(cm.totalCost * 100) / 100,
      spendMTD: Math.round(spendMTD * 100) / 100,
      projectedEOM,
      avgDailyLast7Days,
      totalSavings: Math.round(cm.costSaved * 100) / 100,
      savingsPct: cm.savingsPercent,
      totalRequests: cm.totalRequests,
      activeModels,
      activeAgents,
      budgetAlerts: { critical: criticalAlerts, warning: warningAlerts },
      topAgent,
      topAgentSpend: Math.round(topAgentSpend * 100) / 100,
    };

    this.toCache('overview', result);
    return result;
  }

  getPeriodBreakdown(opts: PeriodOption = {}): TrendPoint[] {
    const merged = this.mergeCostRecords();
    let days = Array.from(merged.byDate.entries())
      .map(([date, d]) => ({ date, cost: Math.round(d.cost * 100) / 100, requests: d.requests, savings: Math.round(d.savings * 100) / 100 }))
      .sort((a, b) => a.date.localeCompare(b.date));

    if (opts.startDate) {
      days = days.filter(d => d.date >= opts.startDate!);
    }
    if (opts.endDate) {
      days = days.filter(d => d.date <= opts.endDate!);
    }

    return days;
  }

  getAgentBreakdown(opts: { limit?: number; period?: PeriodOption } = {}): AgentBreakdownRow[] {
    const merged = this.mergeCostRecords();
    const rows: AgentBreakdownRow[] = [];

    for (const [agentId, data] of merged.agents) {
      const firstModel = Array.from(merged.models.entries()).find(([, m]) => m.requests > 0)?.[0] || 'unknown';
      rows.push({
        agentId,
        totalCost: Math.round(data.cost * 100) / 100,
        totalRequests: data.requests,
        totalTokens: 0,
        model: firstModel,
      });
    }

    rows.sort((a, b) => b.totalCost - a.totalCost);
    if (opts.limit) return rows.slice(0, opts.limit);
    return rows;
  }

  getModelBreakdown(opts: { limit?: number } = {}): ModelBreakdownRow[] {
    const merged = this.mergeCostRecords();
    const rows: ModelBreakdownRow[] = [];

    for (const [model, data] of merged.models) {
      rows.push({
        model,
        totalCost: Math.round(data.cost * 100) / 100,
        totalRequests: data.requests,
        totalTokens: data.tokens,
      });
    }

    rows.sort((a, b) => b.totalCost - a.totalCost);
    if (opts.limit) return rows.slice(0, opts.limit);
    return rows;
  }

  getTrend(days = 30): TrendPoint[] {
    const cached = this.fromCache<TrendPoint[]>(`trend:${days}`);
    if (cached) return cached;

    const hourly = costManager.getHourlyStats();
    const byDate = new Map<string, { cost: number; requests: number; savings: number }>();

    for (const h of hourly) {
      const date = h.hour.slice(0, 10);
      const d = byDate.get(date) || { cost: 0, requests: 0, savings: 0 };
      d.cost += h.cost;
      d.requests += h.requests;
      d.savings += h.savings;
      byDate.set(date, d);
    }

    const logEntries = this.getLogEntries();
    for (const entry of logEntries) {
      const date = entry.t ? entry.t.slice(0, 10) : '';
      if (!date) continue;
      const cost = parseLogEntryCost(entry);
      if (cost <= 0) continue;
      const d = byDate.get(date) || { cost: 0, requests: 0, savings: 0 };
      d.cost += cost;
      d.requests++;
      byDate.set(date, d);
    }

    const result = Array.from(byDate.entries())
      .map(([date, d]) => ({
        date,
        cost: Math.round(d.cost * 100) / 100,
        requests: d.requests,
        savings: Math.round(d.savings * 100) / 100,
      }))
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-days);

    this.toCache(`trend:${days}`, result);
    return result;
  }

  getForecast(): ForecastPoint[] {
    const trend = this.getTrend(30);
    if (trend.length < 2) {
      const today = formatDate(now());
      return [{ date: today, actualCost: trend.length > 0 ? trend[trend.length - 1].cost : 0, projectedCost: 0 }];
    }

    const recent = trend.slice(-7);
    const avgDaily = recent.reduce((sum, d) => sum + d.cost, 0) / recent.length;

    const result: ForecastPoint[] = [];
    const lastDate = new Date(trend[trend.length - 1].date);

    for (let i = 0; i < trend.length; i++) {
      result.push({
        date: trend[i].date,
        actualCost: trend[i].cost,
        projectedCost: 0,
      });
    }

    const actualStart = trend.length > 14 ? trend.length - 14 : 0;
    const actualTrend = trend.slice(actualStart);
    const xMean = (actualTrend.length - 1) / 2;
    let num = 0;
    let den = 0;
    for (let i = 0; i < actualTrend.length; i++) {
      num += (i - xMean) * actualTrend[i].cost;
      den += (i - xMean) * (i - xMean);
    }
    const slope = den !== 0 ? num / den : 0;
    const intercept = actualTrend.length > 0
      ? actualTrend.reduce((s, d) => s + d.cost, 0) / actualTrend.length - slope * xMean
      : avgDaily;

    for (let i = 1; i <= 30; i++) {
      const d = new Date(lastDate);
      d.setDate(d.getDate() + i);
      const proj = Math.max(0, intercept + slope * (actualTrend.length + i));
      result.push({
        date: d.toISOString().slice(0, 10),
        actualCost: 0,
        projectedCost: Math.round(proj * 100) / 100,
      });
    }

    return result;
  }

  getTopCostAgents(limit = 10): TopAgentRow[] {
    const merged = this.mergeCostRecords();
    const budgets = getAllBudgets();

    const rows: TopAgentRow[] = [];
    for (const [agentId, data] of merged.agents) {
      const budget = budgets[agentId];
      const dailyBudget = budget?.daily || 0;
      const budgetUsed = budget?.spentToday || 0;
      const budgetPct = dailyBudget > 0 ? Math.round((budgetUsed / dailyBudget) * 100) : 0;

      rows.push({
        agentId,
        totalCost: Math.round(data.cost * 100) / 100,
        totalRequests: data.requests,
        avgCostPerRequest: data.requests > 0 ? Math.round((data.cost / data.requests) * 10000) / 10000 : 0,
        dailyBudget,
        budgetUsed,
        budgetPct,
      });
    }

    rows.sort((a, b) => b.totalCost - a.totalCost);
    return rows.slice(0, limit);
  }

  getBudgetAlerts(): BudgetAlert[] {
    const budgets = getAllBudgets();
    const merged = this.mergeCostRecords();
    const alerts: BudgetAlert[] = [];

    for (const [agentId, b] of Object.entries(budgets)) {
      const agentCost = merged.agents.get(agentId);
      const spentToday = b.spentToday || 0;
      const spentThisMonth = b.spentThisMonth || 0;
      const dailyPct = b.daily > 0 ? Math.round((spentToday / b.daily) * 100) : 0;
      const monthlyPct = b.monthly > 0 ? Math.round((spentThisMonth / b.monthly) * 100) : 0;

      let status: 'ok' | 'warning' | 'critical' = 'ok';
      if (dailyPct >= 90 || monthlyPct >= 90) status = 'critical';
      else if (dailyPct >= 75 || monthlyPct >= 75) status = 'warning';

      alerts.push({
        agentId,
        dailyLimit: b.daily,
        monthlyLimit: b.monthly,
        spentToday,
        spentThisMonth,
        dailyPct,
        monthlyPct,
        status,
      });
    }

    return alerts.sort((a, b) => b.monthlyPct - a.monthlyPct);
  }

  getExportRows(opts: PeriodOption = {}): ExportRow[] {
    const cm = costManager.getStats();
    const records = cm.recentRecords || [];
    const rows: ExportRow[] = [];
    const startTs = opts.startDate ? new Date(opts.startDate).getTime() : 0;
    const endTs = opts.endDate ? new Date(opts.endDate + 'T23:59:59').getTime() : Infinity;

    for (const r of records) {
      if (r.timestamp < startTs || r.timestamp > endTs) continue;
      rows.push({
        date: new Date(r.timestamp).toISOString(),
        agentId: r.agentId,
        model: r.model,
        taskType: r.taskType,
        tokensIn: r.inputTokens,
        tokensOut: r.outputTokens,
        cost: Math.round(r.cost * 100000) / 100000,
        savings: 0,
      });
    }

    const logEntries = this.getLogEntries();
    for (const entry of logEntries) {
      const entryTs = entry.t ? new Date(entry.t).getTime() : 0;
      if (entryTs < startTs || entryTs > endTs) continue;
      const cost = parseLogEntryCost(entry);
      if (cost <= 0) continue;
      const tokens = parseLogEntryTokens(entry);
      rows.push({
        date: entry.t || new Date().toISOString(),
        agentId: parseLogEntryAgent(entry),
        model: parseLogEntryModel(entry),
        taskType: typeof entry.d?.taskType === 'string' ? entry.d.taskType as string : 'unknown',
        tokensIn: tokens.in,
        tokensOut: tokens.out,
        cost: Math.round(cost * 100000) / 100000,
        savings: 0,
      });
    }

    rows.sort((a, b) => a.date.localeCompare(b.date));
    return rows;
  }

  exportCSV(opts: PeriodOption = {}): string {
    const rows = this.getExportRows(opts);
    const header = 'date,agentId,model,taskType,tokensIn,tokensOut,cost,savings';
    const lines = rows.map(r =>
      `${r.date},${r.agentId},${r.model},${r.taskType},${r.tokensIn},${r.tokensOut},${r.cost},${r.savings}`
    );
    return [header, ...lines].join('\n');
  }

  exportJSON(opts: PeriodOption = {}): string {
    return JSON.stringify(this.getExportRows(opts), null, 2);
  }
}

export const costAnalyticsEngine = new CostAnalyticsEngine();
