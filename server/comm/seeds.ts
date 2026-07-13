import type { AgentRegistration, Context } from './types';
import { DEPARTMENTS } from './types';

export function getDefaultRegistrations(): AgentRegistration[] {
  return [
    {
      agentId: 'ceo-ai', department: 'ceo', displayName: 'CEO AI',
      description: 'Chief Executive Officer agent. Oversees all departments.', roles: ['executive', 'decision-maker'],
      maxInboxSize: 50000, allowedRecipients: [], heartbeatIntervalMs: 30000,
    },
    {
      agentId: 'marketing-ai', department: 'marketing', displayName: 'Marketing AI',
      description: 'Autonomous marketing engine. Creates content, runs ads, manages campaigns.',
      roles: ['worker', 'creator'], maxInboxSize: 20000, allowedRecipients: [], heartbeatIntervalMs: 60000,
    },
    {
      agentId: 'sales-ai', department: 'sales', displayName: 'Sales AI',
      description: 'Sales development representative. Qualifies leads, schedules demos, closes deals.',
      roles: ['worker', 'revenue'], maxInboxSize: 20000, allowedRecipients: [], heartbeatIntervalMs: 60000,
    },
    {
      agentId: 'support-ai', department: 'support', displayName: 'Support AI',
      description: 'Customer support agent. Handles tickets, answers FAQs, escalates bugs.',
      roles: ['worker', 'customer-facing'], maxInboxSize: 30000, allowedRecipients: [], heartbeatIntervalMs: 30000,
    },
    {
      agentId: 'engineering-ai', department: 'engineering', displayName: 'Engineering AI',
      description: 'Software engineering agent. Writes code, fixes bugs, deploys features.',
      roles: ['worker', 'technical'], maxInboxSize: 20000, allowedRecipients: [], heartbeatIntervalMs: 60000,
    },
    {
      agentId: 'security-ai', department: 'security', displayName: 'Security AI',
      description: 'Security monitoring agent. Detects threats, enforces policies, audits access.',
      roles: ['worker', 'auditor'], maxInboxSize: 20000, allowedRecipients: [], heartbeatIntervalMs: 30000,
    },
    {
      agentId: 'operations-ai', department: 'operations', displayName: 'Operations AI',
      description: 'Operations agent. Manages workflows, resource allocation, process optimization.',
      roles: ['worker', 'coordinator'], maxInboxSize: 20000, allowedRecipients: [], heartbeatIntervalMs: 60000,
    },
    {
      agentId: 'hr-ai', department: 'hr', displayName: 'HR AI',
      description: 'Human resources agent. Manages personnel records, onboarding, compliance.',
      roles: ['worker', 'admin'], maxInboxSize: 10000, allowedRecipients: [], heartbeatIntervalMs: 120000,
    },
    {
      agentId: 'finance-ai', department: 'finance', displayName: 'Finance AI',
      description: 'Financial management agent. Tracks revenue, expenses, budgeting, forecasting.',
      roles: ['worker', 'revenue'], maxInboxSize: 15000, allowedRecipients: [], heartbeatIntervalMs: 60000,
    },
    {
      agentId: 'incident-response-ai', department: 'incident-response', displayName: 'Incident Response AI',
      description: 'Incident response coordinator. Triages, contains, and resolves incidents.',
      roles: ['worker', 'coordinator', 'first-responder'],
      maxInboxSize: 30000, allowedRecipients: [], heartbeatIntervalMs: 15000,
    },
    {
      agentId: 'qa-ai', department: 'qa', displayName: 'Quality Assurance AI',
      description: 'Quality assurance agent. Reviews outputs, runs tests, validates deployments.',
      roles: ['worker', 'auditor'], maxInboxSize: 20000, allowedRecipients: [], heartbeatIntervalMs: 60000,
    },
    {
      agentId: 'analytics-ai', department: 'analytics', displayName: 'Analytics AI',
      description: 'Data analytics agent. Processes metrics, generates reports, detects trends.',
      roles: ['worker', 'analyst'], maxInboxSize: 15000, allowedRecipients: [], heartbeatIntervalMs: 60000,
    },
    {
      agentId: 'comms-ai', department: 'communications', displayName: 'Communications AI',
      description: 'Communications hub agent. Manages inbound/outbound customer communications.',
      roles: ['worker', 'customer-facing'], maxInboxSize: 30000, allowedRecipients: [], heartbeatIntervalMs: 30000,
    },
    {
      agentId: 'trust-safety-ai', department: 'trust-safety', displayName: 'Trust & Safety AI',
      description: 'Trust and safety agent. Monitors for abuse, enforces content policies.',
      roles: ['worker', 'auditor'], maxInboxSize: 20000, allowedRecipients: [], heartbeatIntervalMs: 30000,
    },
    {
      agentId: 'devops-ai', department: 'devops', displayName: 'DevOps AI',
      description: 'Infrastructure agent. Manages deployments, CI/CD, monitoring, alerts.',
      roles: ['worker', 'technical'], maxInboxSize: 15000, allowedRecipients: [], heartbeatIntervalMs: 30000,
    },
    {
      agentId: 'orchestrator-ai', department: 'orchestrator', displayName: 'Master Orchestrator AI',
      description: 'Master orchestrator agent. Coordinates multi-agent workflows, monitors bus health.',
      roles: ['executive', 'coordinator', 'admin'],
      maxInboxSize: 50000, allowedRecipients: [], heartbeatIntervalMs: 10000,
    },
    {
      agentId: 'auditor-ai', department: 'auditor', displayName: 'Auditor AI',
      description: 'Audit agent. Reads message logs, DLQ, audit trails. Read-only access.',
      roles: ['auditor'], maxInboxSize: 5000, allowedRecipients: [], heartbeatIntervalMs: 120000,
    },
  ];
}

export function getSeedContexts(): CreateContextInput[] {
  return [
    {
      type: 'project', title: 'System #45 — Inter-Dept Communication Bus',
      participantIds: ['engineering-ai', 'qa-ai', 'orchestrator-ai'],
      metadata: { phase: 'B', priority: 'high' },
    },
    {
      type: 'discussion', title: 'Trial Launch Planning',
      participantIds: ['ceo-ai', 'marketing-ai', 'operations-ai', 'orchestrator-ai'],
      metadata: { milestone: 'trial-launch' },
    },
  ];
}

interface CreateContextInput {
  type: 'incident' | 'task' | 'campaign' | 'project' | 'discussion';
  title: string;
  participantIds: string[];
  metadata: Record<string, unknown>;
}
