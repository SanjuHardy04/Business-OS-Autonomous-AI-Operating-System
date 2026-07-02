import type { Sop } from '../types';

function sop(
  id: string,
  name: string,
  departmentId: string,
  description: string,
  triggerType: Sop['trigger']['type'],
  triggerValue: string,
  priority: number,
  steps: Sop['steps'],
  tags?: string[]
): Sop {
  return {
    id,
    name,
    departmentId,
    description,
    trigger: { type: triggerType, value: triggerValue },
    priority,
    steps,
    tags: tags ?? [],
    enabled: true,
    version: 1,
    createdAt: '2026-07-01T00:00:00.000Z',
    updatedAt: '2026-07-01T00:00:00.000Z',
  };
}

export const SEED_SOPS: Sop[] = [
  // ─── EXECUTIVE & FINANCIAL OPERATIONS ─────────────────────
  sop('sop-payroll', 'Run Payroll', 'exec-ops',
    'Process bi-weekly payroll for all employees. Calculate hours, deductions, taxes, and issue payments.',
    'schedule', '0 9 * * 5', 1,
    [
      { order: 1, action: 'Collect timesheet data from all departments', agentId: '', tools: [], retryCount: 1, timeout: 120 },
      { order: 2, action: 'Calculate gross pay for each employee (hours × rate)', agentId: '', tools: [], retryCount: 1, timeout: 60 },
      { order: 3, action: 'Apply deductions (taxes, benefits, insurance)', agentId: '', tools: [], retryCount: 1, timeout: 60 },
      { order: 4, action: 'Verify total payroll against budget', agentId: '', tools: [], retryCount: 1, timeout: 30 },
      { order: 5, action: 'If total > 110% of budget → flag for founder approval', agentId: '', tools: [], condition: 'total > budget * 1.1', retryCount: 0, timeout: 10, expectedOutput: 'Approval request sent' },
      { order: 6, action: 'Issue payments via payment processor', agentId: '', tools: [], retryCount: 2, timeout: 300 },
      { order: 7, action: 'Send payroll summary to founder', agentId: '', tools: [], retryCount: 1, timeout: 30, expectedOutput: 'Summary email sent' },
    ], ['payroll', 'finance', 'critical']),

  sop('sop-expense-review', 'Review Unusual Expenses', 'exec-ops',
    'Scan all department expenses for anomalies, overspend, or policy violations.',
    'schedule', '0 8 * * 1', 2,
    [
      { order: 1, action: 'Pull all expenses from last 7 days', agentId: '', tools: [], retryCount: 1, timeout: 60 },
      { order: 2, action: 'Flag expenses exceeding department daily budget', agentId: '', tools: [], retryCount: 1, timeout: 30 },
      { order: 3, action: 'Flag duplicate payments or suspicious patterns', agentId: '', tools: [], retryCount: 1, timeout: 30 },
      { order: 4, action: 'Cross-reference flagged items with department budgets', agentId: '', tools: [], retryCount: 1, timeout: 30 },
      { order: 5, action: 'Generate expense report with flags and recommendations', agentId: '', tools: [], retryCount: 1, timeout: 60, expectedOutput: 'Report generated' },
      { order: 6, action: 'If any expense > $1000 → request founder review', agentId: '', tools: [], condition: 'expense.amount > 1000', retryCount: 0, timeout: 10 },
    ], ['expenses', 'finance', 'compliance']),

  sop('sop-cash-alert', 'Cash Reserve Alert', 'exec-ops',
    'Monitor cash reserves and alert founder if below threshold.',
    'threshold', 'cash_reserve < 10000', 1,
    [
      { order: 1, action: 'Check current bank balance and cash reserves', agentId: '', tools: [], retryCount: 1, timeout: 30 },
      { order: 2, action: 'Calculate runway at current burn rate', agentId: '', tools: [], retryCount: 1, timeout: 30 },
      { order: 3, action: 'If runway < 30 days → urgent alert with recommendations', agentId: '', tools: [], condition: 'runway < 30', retryCount: 0, timeout: 10 },
      { order: 4, action: 'Send cash position summary to founder with forecast', agentId: '', tools: [], retryCount: 1, timeout: 30, expectedOutput: 'Alert sent' },
    ], ['cash', 'finance', 'critical']),

  sop('sop-board-report', 'Generate Board Report', 'exec-ops',
    'Compile monthly board report with financials, KPIs, growth metrics, and department summaries.',
    'schedule', '0 10 1 * *', 3,
    [
      { order: 1, action: 'Collect monthly financial summary (revenue, costs, profit)', agentId: '', tools: [], retryCount: 1, timeout: 60 },
      { order: 2, action: 'Collect department KPI data from all 5 departments', agentId: '', tools: [], retryCount: 1, timeout: 60 },
      { order: 3, action: 'Compile growth metrics (MRR, churn, CAC, LTV)', agentId: '', tools: [], retryCount: 1, timeout: 60 },
      { order: 4, action: 'Generate summary of wins, risks, and recommendations', agentId: '', tools: [], retryCount: 1, timeout: 60 },
      { order: 5, action: 'Format into board presentation', agentId: '', tools: [], retryCount: 1, timeout: 120, expectedOutput: 'Board report PDF' },
    ], ['board', 'report', 'monthly']),

  // ─── SECURITY, RISK & COMPLIANCE ──────────────────────────
  sop('sop-key-rotation', 'Rotate API Keys', 'sec-risk',
    'Rotate all API keys and secrets on scheduled basis to maintain security hygiene.',
    'schedule', '0 6 1 * *', 2,
    [
      { order: 1, action: 'List all active API keys and secrets across systems', agentId: '', tools: [], retryCount: 1, timeout: 60 },
      { order: 2, action: 'Generate new keys for each service', agentId: '', tools: [], retryCount: 1, timeout: 120 },
      { order: 3, action: 'Update services with new keys (one at a time)', agentId: '', tools: [], retryCount: 2, timeout: 300 },
      { order: 4, action: 'Verify each service works with new key', agentId: '', tools: [], retryCount: 1, timeout: 60 },
      { order: 5, action: 'Revoke old keys after verification', agentId: '', tools: [], retryCount: 1, timeout: 60 },
      { order: 6, action: 'Log key rotation summary to audit trail', agentId: '', tools: [], retryCount: 1, timeout: 30, expectedOutput: 'Audit log updated' },
    ], ['security', 'keys', 'rotation']),

  sop('sop-incident-response', 'Security Incident Response', 'sec-risk',
    'Respond to detected security incidents: contain, investigate, remediate, document.',
    'event', 'security_incident_detected', 1,
    [
      { order: 1, action: 'Isolate affected systems immediately', agentId: '', tools: [], retryCount: 0, timeout: 120 },
      { order: 2, action: 'Assess incident severity (low/medium/high/critical)', agentId: '', tools: [], retryCount: 0, timeout: 60 },
      { order: 3, action: 'If critical → notify founder immediately via all channels', agentId: '', tools: [], condition: 'severity === "critical"', retryCount: 2, timeout: 30 },
      { order: 4, action: 'Collect forensic data (logs, access records, timestamps)', agentId: '', tools: [], retryCount: 1, timeout: 300 },
      { order: 5, action: 'Identify root cause and entry vector', agentId: '', tools: [], retryCount: 1, timeout: 300 },
      { order: 6, action: 'Apply remediation (patch, revoke, block)', agentId: '', tools: [], retryCount: 2, timeout: 300 },
      { order: 7, action: 'Document incident and create prevention SOP', agentId: '', tools: [], retryCount: 1, timeout: 120, expectedOutput: 'Incident report filed' },
    ], ['security', 'incident', 'critical']),

  sop('sop-audit-log', 'Review Audit Logs', 'sec-risk',
    'Weekly review of audit logs for unusual access patterns, policy violations, or anomalies.',
    'schedule', '0 7 * * 1', 3,
    [
      { order: 1, action: 'Pull audit logs from past 7 days', agentId: '', tools: [], retryCount: 1, timeout: 60 },
      { order: 2, action: 'Flag failed login attempts (>5 from same IP)', agentId: '', tools: [], retryCount: 1, timeout: 30 },
      { order: 3, action: 'Flag access outside business hours', agentId: '', tools: [], retryCount: 1, timeout: 30 },
      { order: 4, action: 'Flag unauthorized data export attempts', agentId: '', tools: [], retryCount: 1, timeout: 30 },
      { order: 5, action: 'Generate audit summary with recommendations', agentId: '', tools: [], retryCount: 1, timeout: 60, expectedOutput: 'Audit summary generated' },
    ], ['security', 'audit', 'compliance']),

  // ─── ENGINEERING ──────────────────────────────────────────
  sop('sop-deploy', 'Deploy to Production', 'engineering',
    'Build, test, and deploy application to production with rollback capability.',
    'manual', '', 1,
    [
      { order: 1, action: 'Run full test suite (unit + integration + e2e)', agentId: '', tools: [], retryCount: 1, timeout: 600 },
      { order: 2, action: 'If tests fail → abort deployment and notify team', agentId: '', tools: [], condition: 'tests.failed > 0', retryCount: 0, timeout: 10 },
      { order: 3, action: 'Build production artifacts', agentId: '', tools: [], retryCount: 1, timeout: 300 },
      { order: 4, action: 'Deploy to staging for smoke tests', agentId: '', tools: [], retryCount: 1, timeout: 300 },
      { order: 5, action: 'Run smoke tests on staging', agentId: '', tools: [], retryCount: 1, timeout: 120 },
      { order: 6, action: 'Deploy to production (canary: 10% → 50% → 100%)', agentId: '', tools: [], retryCount: 2, timeout: 600 },
      { order: 7, action: 'Monitor error rates for 15 minutes post-deploy', agentId: '', tools: [], retryCount: 1, timeout: 900 },
      { order: 8, action: 'If error rate > 5% → rollback to previous version', agentId: '', tools: [], condition: 'error_rate > 5', retryCount: 0, timeout: 120, expectedOutput: 'Rollback complete' },
      { order: 9, action: 'Log deployment summary with version and changes', agentId: '', tools: [], retryCount: 1, timeout: 30 },
    ], ['deploy', 'production', 'engineering']),

  sop('sop-bug-triage', 'Bug Triage', 'engineering',
    'Review, categorize, and assign priority to incoming bug reports.',
    'event', 'bug_reported', 2,
    [
      { order: 1, action: 'Collect all unprocessed bug reports', agentId: '', tools: [], retryCount: 1, timeout: 30 },
      { order: 2, action: 'Categorize by severity (critical/high/medium/low)', agentId: '', tools: [], retryCount: 1, timeout: 60 },
      { order: 3, action: 'If critical → tag as P0 and notify on-call engineer', agentId: '', tools: [], condition: 'severity === "critical"', retryCount: 0, timeout: 10 },
      { order: 4, action: 'Assign each bug to appropriate team/agent', agentId: '', tools: [], retryCount: 1, timeout: 30 },
      { order: 5, action: 'Log triage summary', agentId: '', tools: [], retryCount: 1, timeout: 30, expectedOutput: 'Triage complete' },
    ], ['bugs', 'engineering', 'triage']),

  sop('sop-code-review', 'Automated Code Review', 'engineering',
    'Review pull requests for code quality, security issues, and style compliance.',
    'event', 'pull_request_opened', 3,
    [
      { order: 1, action: 'Check PR for test coverage (>80% required)', agentId: '', tools: [], retryCount: 1, timeout: 60 },
      { order: 2, action: 'Scan for security vulnerabilities (SAST scan)', agentId: '', tools: [], retryCount: 1, timeout: 120 },
      { order: 3, action: 'Check code style against project standards', agentId: '', tools: [], retryCount: 1, timeout: 30 },
      { order: 4, action: 'If any blocker found → comment on PR and request changes', agentId: '', tools: [], condition: 'blockers.length > 0', retryCount: 0, timeout: 10 },
      { order: 5, action: 'If all checks pass → approve PR', agentId: '', tools: [], retryCount: 1, timeout: 30, expectedOutput: 'PR approved' },
    ], ['code-review', 'engineering', 'quality']),

  sop('sop-outage', 'Handle Service Outage', 'engineering',
    'Respond to service outages: diagnose, restore, communicate, prevent recurrence.',
    'event', 'service_outage', 1,
    [
      { order: 1, action: 'Verify outage and determine scope (which services affected)', agentId: '', tools: [], retryCount: 0, timeout: 30 },
      { order: 2, action: 'Notify founder with initial assessment', agentId: '', tools: [], retryCount: 0, timeout: 10 },
      { order: 3, action: 'Check recent deployments and changes (last 24h)', agentId: '', tools: [], retryCount: 1, timeout: 30 },
      { order: 4, action: 'Attempt automated recovery (restart service, failover, rollback)', agentId: '', tools: [], retryCount: 2, timeout: 120 },
      { order: 5, action: 'If recovery fails → escalate to founder with data', agentId: '', tools: [], condition: 'recovered === false', retryCount: 0, timeout: 10 },
      { order: 6, action: 'Document outage: timeline, root cause, fix, prevention', agentId: '', tools: [], retryCount: 1, timeout: 120, expectedOutput: 'Outage report filed' },
    ], ['outage', 'engineering', 'critical']),

  // ─── MARKETING ────────────────────────────────────────────
  sop('sop-social-post', 'Schedule Social Media Post', 'marketing',
    'Create, review, and schedule social media content across platforms.',
    'schedule', '0 9 * * *', 3,
    [
      { order: 1, action: 'Check content calendar for today\'s posts', agentId: '', tools: [], retryCount: 1, timeout: 30 },
      { order: 2, action: 'Draft post copy following brand voice guidelines', agentId: '', tools: [], retryCount: 1, timeout: 60 },
      { order: 3, action: 'Select or generate accompanying visuals', agentId: '', tools: [], retryCount: 1, timeout: 60 },
      { order: 4, action: 'If post contains promotion > 50% → request founder review', agentId: '', tools: [], condition: 'is_promotional', retryCount: 0, timeout: 10 },
      { order: 5, action: 'Schedule post across all active platforms', agentId: '', tools: [], retryCount: 1, timeout: 60, expectedOutput: 'Post scheduled' },
    ], ['social', 'marketing', 'content']),

  sop('sop-campaign-review', 'Review Marketing Campaign Performance', 'marketing',
    'Analyze campaign metrics, ROI, and provide optimization recommendations.',
    'schedule', '0 8 * * 1', 2,
    [
      { order: 1, action: 'Pull performance data from all active campaigns', agentId: '', tools: [], retryCount: 1, timeout: 60 },
      { order: 2, action: 'Calculate ROI per campaign (revenue / spend)', agentId: '', tools: [], retryCount: 1, timeout: 30 },
      { order: 3, action: 'Flag campaigns with ROI < 2x', agentId: '', tools: [], retryCount: 1, timeout: 30 },
      { order: 4, action: 'Compare performance against last period', agentId: '', tools: [], retryCount: 1, timeout: 30 },
      { order: 5, action: 'Generate optimization recommendations for underperformers', agentId: '', tools: [], retryCount: 1, timeout: 60, expectedOutput: 'Campaign report generated' },
    ], ['campaign', 'marketing', 'analytics']),

  sop('sop-newsletter', 'Generate & Send Newsletter', 'marketing',
    'Compile weekly newsletter with latest content, updates, and insights.',
    'schedule', '0 10 * * 4', 3,
    [
      { order: 1, action: 'Collect latest blog posts, updates, and announcements', agentId: '', tools: [], retryCount: 1, timeout: 60 },
      { order: 2, action: 'Draft newsletter with subject line and sections', agentId: '', tools: [], retryCount: 1, timeout: 60 },
      { order: 3, action: 'Apply brand template and format for email', agentId: '', tools: [], retryCount: 1, timeout: 30 },
      { order: 4, action: 'Send test to founder for approval', agentId: '', tools: [], retryCount: 1, timeout: 30 },
      { order: 5, action: 'Schedule send to full subscriber list', agentId: '', tools: [], retryCount: 1, timeout: 60, expectedOutput: 'Newsletter sent' },
    ], ['newsletter', 'marketing', 'email']),

  // ─── SALES ─────────────────────────────────────────────────
  sop('sop-lead-qualify', 'Qualify Inbound Lead', 'sales',
    'Evaluate inbound leads for fit, score them, and route to appropriate pipeline.',
    'event', 'new_lead', 1,
    [
      { order: 1, action: 'Collect lead info from source (form, chat, referral)', agentId: '', tools: [], retryCount: 1, timeout: 30 },
      { order: 2, action: 'Score lead: budget, authority, need, timeline (BANT)', agentId: '', tools: [], retryCount: 1, timeout: 60 },
      { order: 3, action: 'If score < 30 → add to nurture sequence', agentId: '', tools: [], condition: 'score < 30', retryCount: 0, timeout: 10 },
      { order: 4, action: 'If score 30-70 → route to sales agent for follow-up', agentId: '', tools: [], condition: 'score >= 30 && score < 70', retryCount: 0, timeout: 10 },
      { order: 5, action: 'If score >= 70 → notify founder with lead summary', agentId: '', tools: [], condition: 'score >= 70', retryCount: 0, timeout: 10, expectedOutput: 'Lead qualified and routed' },
    ], ['sales', 'leads', 'qualification']),

  sop('sop-refund', 'Process Customer Refund', 'sales',
    'Handle customer refund requests following policy guidelines.',
    'event', 'refund_requested', 2,
    [
      { order: 1, action: 'Verify customer identity and order details', agentId: '', tools: [], retryCount: 1, timeout: 30 },
      { order: 2, action: 'Check refund policy: within 30-day window?', agentId: '', tools: [], retryCount: 1, timeout: 30 },
      { order: 3, action: 'If outside policy → explain policy and offer store credit', agentId: '', tools: [], condition: 'outside_window', retryCount: 0, timeout: 10 },
      { order: 4, action: 'If refund amount > $500 → request founder approval', agentId: '', tools: [], condition: 'amount > 500', retryCount: 0, timeout: 10 },
      { order: 5, action: 'Process refund through payment processor', agentId: '', tools: [], retryCount: 2, timeout: 120 },
      { order: 6, action: 'Send confirmation email to customer', agentId: '', tools: [], retryCount: 1, timeout: 30 },
      { order: 7, action: 'If same customer refunded 3+ times → flag for review', agentId: '', tools: [], condition: 'customer_refund_count >= 3', retryCount: 0, timeout: 10, expectedOutput: 'Refund processed' },
    ], ['sales', 'support', 'refund']),

  sop('sop-angry-customer', 'Handle Angry Customer', 'sales',
    'De-escalate and resolve situations with angry or frustrated customers.',
    'event', 'angry_customer', 1,
    [
      { order: 1, action: 'Acknowledge customer frustration empathetically', agentId: '', tools: [], retryCount: 0, timeout: 30 },
      { order: 2, action: 'Identify the root cause of frustration', agentId: '', tools: [], retryCount: 1, timeout: 30 },
      { order: 3, action: 'Offer 3 possible solutions or compensations', agentId: '', tools: [], retryCount: 1, timeout: 60 },
      { order: 4, action: 'If customer remains unsatisfied → offer human transfer', agentId: '', tools: [], condition: 'still_unsatisfied', retryCount: 0, timeout: 10 },
      { order: 5, action: 'Log interaction as escalation-risk', agentId: '', tools: [], retryCount: 1, timeout: 30 },
      { order: 6, action: 'If escalation-risk count > 3 this week → alert founder', agentId: '', tools: [], condition: 'weekly_escalations > 3', retryCount: 0, timeout: 10, expectedOutput: 'Issue resolved or escalated' },
    ], ['sales', 'support', 'escalation']),

  sop('sop-follow-up', 'Lead Follow-Up Sequence', 'sales',
    'Automated follow-up for leads that have gone cold or not responded.',
    'schedule', '0 10 * * *', 3,
    [
      { order: 1, action: 'Identify leads with no response for 7 days', agentId: '', tools: [], retryCount: 1, timeout: 30 },
      { order: 2, action: 'Draft personalized follow-up message', agentId: '', tools: [], retryCount: 1, timeout: 60 },
      { order: 3, action: 'If follow-up count > 3 → move lead to cold storage', agentId: '', tools: [], condition: 'followup_count > 3', retryCount: 0, timeout: 10 },
      { order: 4, action: 'Send follow-up and log activity', agentId: '', tools: [], retryCount: 1, timeout: 30, expectedOutput: 'Follow-up sent' },
    ], ['sales', 'leads', 'follow-up']),
];
