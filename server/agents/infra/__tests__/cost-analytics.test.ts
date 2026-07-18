import { describe, it, expect, beforeEach } from 'vitest';
import { costAnalyticsEngine } from '../cost-analytics';
import { costManager } from '../../../ai/cost-manager';
import { setBudget, resetBudgets, recordSpend } from '../../../governance/budget';

function seedCostData(count: number = 20): void {
  for (let i = 0; i < count; i++) {
    costManager.recordRequest({
      agentId: i % 3 === 0 ? 'agent-alpha' : i % 3 === 1 ? 'agent-beta' : 'agent-gamma',
      taskType: 'normal',
      model: i % 2 === 0 ? 'claude-sonnet-5' : 'gpt-4.1',
      inputTokens: 100 + i * 10,
      outputTokens: 50 + i * 5,
      truncated: false,
      retried: false,
    });
  }
}

describe('CostAnalyticsEngine', () => {
  beforeEach(() => {
    costManager.reset();
    resetBudgets();
    costAnalyticsEngine.clearCache();
  });

  describe('getStats', () => {
    it('returns engine stats with correct structure', () => {
      const stats = costAnalyticsEngine.getStats();
      expect(stats).toHaveProperty('uptimeHours');
      expect(stats).toHaveProperty('cacheSize');
      expect(stats).toHaveProperty('sourceStatus');
      expect(stats.sourceStatus.costManager).toBe(true);
      expect(stats.sourceStatus.governanceBudgets).toBe(true);
      expect(stats.sourceStatus.costLogs).toBe(true);
      expect(stats).toHaveProperty('version', '1.0.0');
    });
  });

  describe('getHealth', () => {
    it('returns healthy status', () => {
      const health = costAnalyticsEngine.getHealth();
      expect(health.status).toBe('healthy');
      expect(health).toHaveProperty('uptimeHours');
      expect(health).toHaveProperty('cacheSize');
    });
  });

  describe('getOverview', () => {
    it('returns zero overview when no data exists', () => {
      const overview = costAnalyticsEngine.getOverview();
      expect(overview.totalSpendAllTime).toBe(0);
      expect(overview.totalRequests).toBe(0);
      expect(overview.activeAgents).toBe(0);
      expect(overview.activeModels).toBe(0);
    });

    it('returns overview after seeding cost data', () => {
      seedCostData(10);
      const overview = costAnalyticsEngine.getOverview();
      expect(overview.totalRequests).toBeGreaterThan(0);
      expect(overview.totalSpendAllTime).toBeGreaterThan(0);
      expect(overview.activeAgents).toBeGreaterThan(0);
      expect(overview.activeModels).toBeGreaterThan(0);
      expect(overview).toHaveProperty('projectedEOM');
      expect(overview).toHaveProperty('avgDailyLast7Days');
      expect(overview).toHaveProperty('budgetAlerts');
    });
  });

  describe('getPeriodBreakdown', () => {
    it('returns empty array when no data', () => {
      const days = costAnalyticsEngine.getPeriodBreakdown();
      expect(days).toEqual([]);
    });

    it('returns daily breakdown after seeding data', () => {
      seedCostData(20);
      const days = costAnalyticsEngine.getPeriodBreakdown();
      expect(days.length).toBeGreaterThan(0);
      expect(days[0]).toHaveProperty('date');
      expect(days[0]).toHaveProperty('cost');
      expect(days[0]).toHaveProperty('requests');
    });

    it('filters by date range', () => {
      seedCostData(20);
      const days = costAnalyticsEngine.getPeriodBreakdown({
        startDate: '2099-01-01',
      });
      expect(days).toEqual([]);
    });
  });

  describe('getAgentBreakdown', () => {
    it('returns sorted agent breakdown', () => {
      seedCostData(20);
      const agents = costAnalyticsEngine.getAgentBreakdown({ limit: 5 });
      expect(agents.length).toBeGreaterThan(0);
      expect(agents.length).toBeLessThanOrEqual(5);
      expect(agents[0]).toHaveProperty('agentId');
      expect(agents[0]).toHaveProperty('totalCost');
      expect(agents[0]).toHaveProperty('totalRequests');
      for (let i = 1; i < agents.length; i++) {
        expect(agents[i - 1].totalCost).toBeGreaterThanOrEqual(agents[i].totalCost);
      }
    });
  });

  describe('getModelBreakdown', () => {
    it('returns sorted model breakdown', () => {
      seedCostData(20);
      const models = costAnalyticsEngine.getModelBreakdown();
      expect(models.length).toBeGreaterThan(0);
      expect(models[0]).toHaveProperty('model');
      expect(models[0]).toHaveProperty('totalCost');
      expect(models[0]).toHaveProperty('totalRequests');
      for (let i = 1; i < models.length; i++) {
        expect(models[i - 1].totalCost).toBeGreaterThanOrEqual(models[i].totalCost);
      }
    });
  });

  describe('getTrend', () => {
    it('returns trend data', () => {
      seedCostData(30);
      const trend = costAnalyticsEngine.getTrend(30);
      expect(trend.length).toBeGreaterThan(0);
      expect(trend[0]).toHaveProperty('date');
      expect(trend[0]).toHaveProperty('cost');
      expect(trend[0]).toHaveProperty('requests');
    });

    it('respects days parameter', () => {
      seedCostData(50);
      const trend = costAnalyticsEngine.getTrend(7);
      expect(trend.length).toBeLessThanOrEqual(7);
    });
  });

  describe('getForecast', () => {
    it('returns baseline forecast when insufficient data', () => {
      const forecast = costAnalyticsEngine.getForecast();
      expect(forecast.length).toBeGreaterThan(0);
      expect(forecast[0]).toHaveProperty('date');
      expect(forecast[0]).toHaveProperty('actualCost');
      expect(forecast[0]).toHaveProperty('projectedCost');
    });

    it('returns forecast with correct structure after seeding', () => {
      seedCostData(50);
      const forecast = costAnalyticsEngine.getForecast();
      expect(forecast.length).toBeGreaterThan(0);
      expect(forecast[0]).toHaveProperty('date');
      expect(forecast[0]).toHaveProperty('actualCost');
      expect(forecast[0]).toHaveProperty('projectedCost');
      expect(forecast.every(f => typeof f.date === 'string')).toBe(true);
    });
  });

  describe('getTopCostAgents', () => {
    it('returns sorted top agents by cost', () => {
      seedCostData(20);
      const agents = costAnalyticsEngine.getTopCostAgents(5);
      expect(agents.length).toBeLessThanOrEqual(5);
      expect(agents[0]).toHaveProperty('agentId');
      expect(agents[0]).toHaveProperty('totalCost');
      expect(agents[0]).toHaveProperty('avgCostPerRequest');
      expect(agents[0]).toHaveProperty('dailyBudget');
      if (agents.length > 1) {
        expect(agents[0].totalCost).toBeGreaterThanOrEqual(agents[1].totalCost);
      }
    });
  });

  describe('getBudgetAlerts', () => {
    it('returns budget alerts', () => {
      setBudget('agent-alpha', { daily: 10, monthly: 100, perAction: 5 });
      seedCostData(20);
      const alerts = costAnalyticsEngine.getBudgetAlerts();
      expect(alerts.length).toBeGreaterThan(0);
      expect(alerts[0]).toHaveProperty('agentId');
      expect(alerts[0]).toHaveProperty('dailyLimit');
      expect(alerts[0]).toHaveProperty('monthlyLimit');
      expect(alerts[0]).toHaveProperty('dailyPct');
      expect(alerts[0]).toHaveProperty('monthlyPct');
      expect(alerts[0]).toHaveProperty('status');
      expect(['ok', 'warning', 'critical']).toContain(alerts[0].status);
    });

    it('marks agents as critical when budget exceeded', () => {
      setBudget('agent-alpha', { daily: 0.01, monthly: 0.01, perAction: 100 });
      recordSpend('agent-alpha', 0.01);
      const alerts = costAnalyticsEngine.getBudgetAlerts();
      const alpha = alerts.find(a => a.agentId === 'agent-alpha');
      expect(alpha).toBeDefined();
      if (alpha) expect(alpha.status).toBe('critical');
    });
  });

  describe('exportCSV', () => {
    it('returns CSV string with header', () => {
      seedCostData(5);
      const csv = costAnalyticsEngine.exportCSV();
      expect(typeof csv).toBe('string');
      expect(csv).toContain('date,agentId,model,taskType,tokensIn,tokensOut,cost,savings');
      const lines = csv.trim().split('\n');
      expect(lines.length).toBeGreaterThan(1);
    });
  });

  describe('exportJSON', () => {
    it('returns valid JSON string', () => {
      seedCostData(5);
      const json = costAnalyticsEngine.exportJSON();
      const parsed = JSON.parse(json);
      expect(Array.isArray(parsed)).toBe(true);
      expect(parsed.length).toBeGreaterThan(0);
      expect(parsed[0]).toHaveProperty('date');
      expect(parsed[0]).toHaveProperty('agentId');
      expect(parsed[0]).toHaveProperty('model');
      expect(parsed[0]).toHaveProperty('cost');
    });
  });

  describe('clearCache', () => {
    it('clears the internal cache', () => {
      costAnalyticsEngine.getOverview();
      const before = costAnalyticsEngine.getStats().cacheSize;
      costAnalyticsEngine.clearCache();
      const after = costAnalyticsEngine.getStats().cacheSize;
      expect(after).toBe(0);
    });
  });
});
