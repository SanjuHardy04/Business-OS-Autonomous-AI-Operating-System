import type { DashboardSummary, Anomaly, AgentPerformance, PendingApproval } from './types';

interface AnomalyRule {
  id: string;
  name: string;
  severity: 'critical' | 'warning' | 'info';
  enabled: boolean;
  check: (current: DashboardSummary, history: DashboardSummary[]) => Anomaly | null;
}

function avg(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function isYesterday(ts: string): boolean {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const target = new Date(ts);
  return yesterday.toDateString() === target.toDateString();
}

const ANOMALY_RULES: AnomalyRule[] = [
  {
    id: 'ai_spend_spike',
    name: 'AI Spend Spike',
    severity: 'critical',
    enabled: true,
    check: (current, history) => {
      const recentTotals = history.map(h => h.aiSpend?.total ?? 0);
      const avg7d = avg(recentTotals);
      if (avg7d > 0 && current.aiSpend.total > avg7d * 3) {
        return {
          id: `anomaly-ai_spend_spike-${Date.now()}`,
          type: 'ai_spend_spike',
          severity: 'critical',
          message: `AI spend $${current.aiSpend.total.toFixed(0)} (${Math.round(current.aiSpend.total / (avg7d || 1) * 100)}% of 7d avg $${avg7d.toFixed(0)})`,
          data: { current: current.aiSpend.total, avg7d: Math.round(avg7d) },
          timestamp: current.timestamp,
          acknowledged: false,
        };
      }
      return null;
    },
  },
  {
    id: 'revenue_drop',
    name: 'Revenue Drop',
    severity: 'critical',
    enabled: true,
    check: (current, history) => {
      const yesterdaySnap = history.find(h => isYesterday(h.timestamp));
      if (yesterdaySnap && yesterdaySnap.revenue?.mrr > 0 && current.revenue.mrr < yesterdaySnap.revenue.mrr * 0.7) {
        const pct = Math.round((1 - current.revenue.mrr / yesterdaySnap.revenue.mrr) * 100);
        return {
          id: `anomaly-revenue_drop-${Date.now()}`,
          type: 'revenue_drop',
          severity: 'critical',
          message: `Revenue dropped ${pct}% vs yesterday: $${yesterdaySnap.revenue.mrr.toLocaleString()} → $${current.revenue.mrr.toLocaleString()}`,
          data: { current: current.revenue.mrr, yesterday: yesterdaySnap.revenue.mrr, pct },
          timestamp: current.timestamp,
          acknowledged: false,
        };
      }
      return null;
    },
  },
  {
    id: 'hallucination_spike',
    name: 'Hallucination Rate Spike',
    severity: 'warning',
    enabled: true,
    check: (current) => {
      if (current.modelQuality.hallucinationRate > 5) {
        return {
          id: `anomaly-hallucination-${Date.now()}`,
          type: 'hallucination_spike',
          severity: 'warning',
          message: `Hallucination rate ${current.modelQuality.hallucinationRate}% exceeds 5% threshold`,
          data: { rate: current.modelQuality.hallucinationRate },
          timestamp: current.timestamp,
          acknowledged: false,
        };
      }
      return null;
    },
  },
  {
    id: 'budget_overrun',
    name: 'Budget Overrun Warning',
    severity: 'warning',
    enabled: true,
    check: (current) => {
      const nearLimit = current.agents.list.filter(
        (a: AgentPerformance) => a.budget > 0 && a.spend / a.budget > 0.9
      );
      if (nearLimit.length > 0) {
        return {
          id: `anomaly-budget_overrun-${Date.now()}`,
          type: 'budget_overrun',
          severity: 'warning',
          message: `${nearLimit.length} agent(s) over 90% budget: ${nearLimit.map((a: AgentPerformance) => `${a.name} $${a.spend}/${a.budget}`).join(', ')}`,
          data: { agents: nearLimit.map((a: AgentPerformance) => ({ id: a.id, name: a.name, spend: a.spend, budget: a.budget, pct: Math.round(a.spend / a.budget * 100) })) },
          timestamp: current.timestamp,
          acknowledged: false,
        };
      }
      return null;
    },
  },
  {
    id: 'budget_exceeded',
    name: 'Budget Exceeded',
    severity: 'critical',
    enabled: true,
    check: (current) => {
      const exceeded = current.agents.list.filter(
        (a: AgentPerformance) => a.budget > 0 && a.spend > a.budget
      );
      if (exceeded.length > 0) {
        return {
          id: `anomaly-budget_exceeded-${Date.now()}`,
          type: 'budget_exceeded',
          severity: 'critical',
          message: `${exceeded.length} agent(s) exceeded budget: ${exceeded.map((a: AgentPerformance) => `${a.name} $${a.spend}/$${a.budget}`).join(', ')}`,
          data: { agents: exceeded.map((a: AgentPerformance) => ({ id: a.id, name: a.name, spend: a.spend, budget: a.budget })) },
          timestamp: current.timestamp,
          acknowledged: false,
        };
      }
      return null;
    },
  },
  {
    id: 'brute_force',
    name: 'Suspicious Login Activity',
    severity: 'critical',
    enabled: true,
    check: (current) => {
      if (current.security.failedLogins > 100) {
        return {
          id: `anomaly-brute_force-${Date.now()}`,
          type: 'brute_force',
          severity: 'critical',
          message: `${current.security.failedLogins} failed login attempts detected`,
          data: { count: current.security.failedLogins },
          timestamp: current.timestamp,
          acknowledged: false,
        };
      }
      return null;
    },
  },
  {
    id: 'model_accuracy_drop',
    name: 'Model Accuracy Drop',
    severity: 'warning',
    enabled: true,
    check: (current) => {
      if (current.modelQuality.accuracy > 0 && current.modelQuality.accuracy < 80) {
        return {
          id: `anomaly-accuracy_drop-${Date.now()}`,
          type: 'model_accuracy_drop',
          severity: 'warning',
          message: `Model accuracy ${current.modelQuality.accuracy}% below 80% threshold`,
          data: { accuracy: current.modelQuality.accuracy },
          timestamp: current.timestamp,
          acknowledged: false,
        };
      }
      return null;
    },
  },
  {
    id: 'approval_stale',
    name: 'Stale Approvals',
    severity: 'warning',
    enabled: true,
    check: (current) => {
      const stale = current.approvals.pending.filter((a: PendingApproval) => a.ageHours > 4);
      if (stale.length > 0) {
        return {
          id: `anomaly-approval_stale-${Date.now()}`,
          type: 'approval_stale',
          severity: 'warning',
          message: `${stale.length} approval(s) pending over 4 hours: ${stale.map((a: PendingApproval) => `"${a.action?.slice(0, 40)}" (${Math.round(a.ageHours)}h)`).join(', ')}`,
          data: { count: stale.length, oldest: Math.max(...stale.map((a: PendingApproval) => a.ageHours)) },
          timestamp: current.timestamp,
          acknowledged: false,
        };
      }
      return null;
    },
  },
  {
    id: 'agents_degraded',
    name: 'Degraded Agents',
    severity: 'warning',
    enabled: true,
    check: (current) => {
      const degraded = current.agents.list.filter((a: AgentPerformance) => a.status === 'degraded' || a.status === 'error');
      if (degraded.length > 0) {
        return {
          id: `anomaly-agents_offline-${Date.now()}`,
          type: 'agents_degraded',
          severity: 'warning',
          message: `${degraded.length} agent(s) degraded/errored: ${degraded.map((a: AgentPerformance) => a.name).join(', ')}`,
          data: { agents: degraded.map((a: AgentPerformance) => ({ id: a.id, name: a.name, status: a.status })) },
          timestamp: current.timestamp,
          acknowledged: false,
        };
      }
      return null;
    },
  },
  {
    id: 'latency_spike',
    name: 'Latency Spike',
    severity: 'info',
    enabled: true,
    check: (current) => {
      if (current.health.p95Latency > 1000) {
        return {
          id: `anomaly-latency-${Date.now()}`,
          type: 'latency_spike',
          severity: 'info',
          message: `P95 latency ${current.health.p95Latency}ms above 1s threshold`,
          data: { p95Latency: current.health.p95Latency },
          timestamp: current.timestamp,
          acknowledged: false,
        };
      }
      return null;
    },
  },
];

export function detectAnomalies(current: DashboardSummary, history: DashboardSummary[]): Anomaly[] {
  const results: Anomaly[] = [];
  for (const rule of ANOMALY_RULES) {
    if (!rule.enabled) continue;
    try {
      const anomaly = rule.check(current, history);
      if (anomaly) {
        results.push(anomaly);
      }
    } catch {
      // single rule failure doesn't break all detection
    }
  }
  return results;
}
