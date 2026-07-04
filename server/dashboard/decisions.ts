import type { DashboardSummary, TopDecision, AgentPerformance, PendingApproval, Anomaly } from './types';

function estimateAnomalyImpact(anomaly: Anomaly): number {
  if (anomaly.type === 'ai_spend_spike') {
    const data = anomaly.data as Record<string, unknown>;
    return ((data.current as number) - (data.avg7d as number)) || 0;
  }
  if (anomaly.type === 'budget_exceeded') {
    const agents = anomaly.data?.agents as Array<{ spend: number; budget: number }> | undefined;
    if (!agents) return 0;
    return agents.reduce((sum, a) => sum + (a.spend - a.budget), 0);
  }
  if (anomaly.type === 'revenue_drop') {
    const data = anomaly.data as Record<string, unknown>;
    return Math.round(((data.yesterday as number) - (data.current as number)) * 30);
  }
  return 0;
}

function getAnomalyRecommendation(anomaly: Anomaly): string {
  switch (anomaly.type) {
    case 'ai_spend_spike':
      return 'Check which agent and model caused the spike. Likely a low-tier task using an expensive model. Switch to cheaper alternative or set budget caps.';
    case 'budget_exceeded':
      return 'Agent spent over assigned budget. Review agent configuration and reduce model tier or increase budget if justified.';
    case 'budget_overrun':
      return 'Agent approaching budget limit. Pre-approve increase or pause agent before overspend.';
    case 'revenue_drop':
      return 'Revenue significantly dropped vs yesterday. Check for churn, billing issues, or marketing campaign failures.';
    case 'hallucination_spike':
      return 'Model hallucination rate above threshold. Consider model downgrade or add verification step.';
    case 'brute_force':
      return 'Multiple failed logins detected. Review access logs, rotate API keys, enable IP whitelisting.';
    case 'model_accuracy_drop':
      return 'Model accuracy below 80%. Trigger model evaluation to identify regression.';
    case 'approval_stale':
      return 'Pending approvals over 4 hours old. Review and act to prevent workflow delays.';
    case 'agents_degraded':
      return 'One or more agents degraded. Check agent logs for error patterns and restart if needed.';
    case 'latency_spike':
      return 'Response latency above 1s. Check model provider status and queue depth.';
    default:
      return 'Review anomaly details in Event Feed for further investigation.';
  }
}

export function generateTopDecisions(summary: DashboardSummary): TopDecision[] {
  const decisions: TopDecision[] = [];

  // 1. Budget exceeded (critical - money leaking)
  for (const agent of summary.agents.list.filter((a: AgentPerformance) => a.budget > 0 && a.spend > a.budget)) {
    decisions.push({
      id: `budget-${agent.id}`,
      title: `Agent "${agent.name}" exceeded budget: $${agent.spend}/$${agent.budget}`,
      risk: 'critical',
      impact: agent.spend - agent.budget,
      deadline: 'now',
      aiRecommendation: `Agent "${agent.name}" (${agent.model}) spent $${agent.spend} against $${agent.budget} budget. $${agent.spend - agent.budget} over limit.`,
      action: { label: 'Fix in Governance', route: '/governance', params: { agent: agent.id } },
      context: { agentId: agent.id, spend: agent.spend, budget: agent.budget, model: agent.model },
    });
  }

  // 2. Stale approvals (high - blocking work)
  const staleHigh = summary.approvals.pending.filter(
    (a: PendingApproval) => a.ageHours > 4 && a.risk === 'HIGH'
  );
  for (const appr of staleHigh.slice(0, 2)) {
    decisions.push({
      id: `approval-${appr.id}`,
      title: `High-risk approval pending ${Math.round(appr.ageHours)}h: "${appr.action?.slice(0, 60)}"`,
      risk: 'critical',
      impact: appr.costImpact || 0,
      deadline: appr.ageHours > 24 ? 'now' : 'today',
      aiRecommendation: `This approval has been pending for ${Math.round(appr.ageHours)} hours. Confidence: ${appr.confidence}%. Impact: $${appr.costImpact}.`,
      action: { label: 'Review Approval', route: '/approvals', params: { id: appr.id } },
      context: { approvalId: appr.id, ageHours: appr.ageHours, department: appr.department },
    });
  }

  // 3. Stale medium-risk approvals
  const staleOther = summary.approvals.pending.filter(
    (a: PendingApproval) => a.ageHours > 8 && a.risk !== 'HIGH'
  );
  for (const appr of staleOther.slice(0, 1)) {
    decisions.push({
      id: `approval-${appr.id}`,
      title: `Approval pending ${Math.round(appr.ageHours)}h: "${appr.action?.slice(0, 60)}"`,
      risk: 'medium',
      impact: appr.costImpact || 0,
      deadline: 'today',
      aiRecommendation: `Pending ${Math.round(appr.ageHours)} hours. Confidence: ${appr.confidence}%.`,
      action: { label: 'Review Approval', route: '/approvals', params: { id: appr.id } },
      context: { approvalId: appr.id, ageHours: appr.ageHours, department: appr.department },
    });
  }

  // 4. Degraded/errored agents
  const degraded = summary.agents.list.filter(
    (a: AgentPerformance) => a.status === 'error' || a.status === 'degraded'
  );
  for (const agent of degraded) {
    decisions.push({
      id: `agent-${agent.id}`,
      title: `Agent "${agent.name}" is ${agent.status}`,
      risk: agent.status === 'error' ? 'high' : 'medium',
      impact: agent.estimatedValuePerHour ?? 0,
      deadline: 'today',
      aiRecommendation: agent.status === 'error'
        ? `Agent "${agent.name}" has errors. Check agent logs for failure pattern and restart.`
        : `Agent "${agent.name}" is degraded. Performance may be impacted. Review logs.`,
      action: { label: 'View Agent', route: '/all-departments', params: { id: agent.id } },
      context: { agentId: agent.id, status: agent.status },
    });
  }

  // 5. Unacknowledged critical anomalies
  for (const anomaly of summary.anomalies.filter((a: Anomaly) => !a.acknowledged && a.severity === 'critical')) {
    decisions.push({
      id: `anomaly-${anomaly.type}`,
      title: `⚠️ ${anomaly.message}`,
      risk: 'critical',
      impact: estimateAnomalyImpact(anomaly),
      deadline: '1h',
      aiRecommendation: getAnomalyRecommendation(anomaly),
      action: { label: 'Investigate', route: '/dashboard', params: { anomaly: anomaly.id } },
      context: { anomalyType: anomaly.type, data: anomaly.data },
    });
  }

  // 6. Killed agents
  const killed = summary.agents.list.filter((a: AgentPerformance) => a.status === 'killed');
  for (const agent of killed) {
    decisions.push({
      id: `agent-killed-${agent.id}`,
      title: `Agent "${agent.name}" was killed`,
      risk: 'medium',
      impact: agent.estimatedValuePerHour ?? 0,
      deadline: 'today',
      aiRecommendation: `Agent "${agent.name}" was killed. If intentional, no action needed. Otherwise revive in All Agents view.`,
      action: { label: 'View Agent', route: '/all-departments', params: { id: agent.id } },
      context: { agentId: agent.id, status: agent.status },
    });
  }

  // 7. Unacknowledged warning anomalies
  for (const anomaly of summary.anomalies.filter((a: Anomaly) => !a.acknowledged && a.severity === 'warning')) {
    decisions.push({
      id: `anomaly-warn-${anomaly.type}`,
      title: anomaly.message,
      risk: 'medium',
      impact: estimateAnomalyImpact(anomaly),
      deadline: 'today',
      aiRecommendation: getAnomalyRecommendation(anomaly),
      action: { label: 'Acknowledge', route: '/dashboard', params: { anomaly: anomaly.id } },
      context: { anomalyType: anomaly.type, data: anomaly.data },
    });
  }

  // Sort by risk → impact → deadline
  const riskRank: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1 };
  const deadlineRank: Record<string, number> = { now: 4, '1h': 3, '4h': 2, today: 1, 'this-week': 0 };

  return decisions
    .sort((a, b) => {
      const riskDiff = (riskRank[b.risk] ?? 0) - (riskRank[a.risk] ?? 0);
      if (riskDiff !== 0) return riskDiff;
      const impactDiff = b.impact - a.impact;
      if (impactDiff !== 0) return impactDiff;
      return (deadlineRank[b.deadline] ?? 0) - (deadlineRank[a.deadline] ?? 0);
    })
    .slice(0, 3);
}
