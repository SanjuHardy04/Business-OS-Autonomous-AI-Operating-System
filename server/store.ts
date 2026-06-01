import { eq, inArray, sql } from 'drizzle-orm';
import type { Agent, Log, Approval } from './types';
import { db, supabase, isConfigured, schema } from './db';

const SUPABASE_ENABLED = isConfigured && !!db;

// ─── In-Memory Fallback Store ───────────────────────────────────────

let memoryAgents: Agent[] = [
  {
    id: 'customer-support-ai', name: 'Customer Support',
    role: 'Handles incoming support tickets, triages urgency, and drafts responses.',
    model: 'Claude Sonnet 4', backupModel: 'GPT-4o', autonomyLevel: 2,
    status: 'active', currentTask: 'Triaging support queue (47 tickets)', progress: 62,
    metrics: [{ label: 'Tickets Solved', value: 142 }, { label: 'Avg Response', value: '2.4s' }, { label: 'Satisfaction', value: '94%' }],
    costToday: 4.82, dailyBudget: 25, lastAction: 'Resolved tier-2 billing dispute', lastActionTime: '2m ago',
    logs: [{ timestamp: '14:28:03', message: 'Ticket #2847 escalated to tier-2', type: 'info' }, { timestamp: '14:22:15', message: 'Auto-resolved password reset request', type: 'info' }],
    icon: '🎧', accentColor: 'teal', useSystemKey: true,
  },
  {
    id: 'voice-assistant-ai', name: 'Voice Assistant',
    role: 'Real-time call transcription, sentiment analysis, and live agent handoff.',
    model: 'Claude Haiku 4.5', backupModel: 'Gemini 2.0 Flash', autonomyLevel: 3,
    status: 'active', currentTask: 'Transcribing live calls (3 active)', progress: -1,
    metrics: [{ label: 'Calls Today', value: 38 }, { label: 'Avg Duration', value: '4.2m' }, { label: 'Sentiment', value: '+0.74' }],
    costToday: 2.14, dailyBudget: 18, lastAction: 'Flagged negative sentiment on call #882', lastActionTime: '30s ago',
    logs: [{ timestamp: '14:30:12', message: 'Call #882 sentiment dropped to 0.31', type: 'warning' }, { timestamp: '14:25:44', message: 'Handoff requested for call #880', type: 'info' }],
    icon: '🎙️', accentColor: 'violet', useSystemKey: true,
  },
  {
    id: 'email-assistant-ai', name: 'Email Assistant',
    role: 'Drafts, categorizes, and schedules email responses with human approval.',
    model: 'Claude Sonnet 4', backupModel: 'GPT-4o', autonomyLevel: 2,
    status: 'active', currentTask: 'Processing inbound email queue', progress: 78,
    metrics: [{ label: 'Emails Today', value: 89 }, { label: 'Auto-replied', value: 61 }, { label: 'Drafts Pending', value: 7 }],
    costToday: 3.41, dailyBudget: 20, lastAction: 'Drafted response to vendor inquiry', lastActionTime: '5m ago',
    logs: [{ timestamp: '14:15:30', message: 'Categorized 12 emails: 8 support, 3 billing, 1 spam', type: 'info' }, { timestamp: '14:10:05', message: 'Draft #203 pending approval for budget request', type: 'approval' }],
    icon: '📧', accentColor: 'emerald', useSystemKey: true,
  },
  {
    id: 'analytics-reporter-ai', name: 'Analytics Reporter',
    role: 'Generates daily/weekly performance reports and anomaly detection.',
    model: 'GPT-4o', backupModel: 'Claude Sonnet 4', autonomyLevel: 1,
    status: 'degraded', currentTask: 'Compiling weekly support metrics', progress: 34,
    metrics: [{ label: 'Reports Generated', value: 12 }, { label: 'Anomalies Found', value: 3 }],
    costToday: 1.87, dailyBudget: 15, lastAction: 'Data pipeline latency detected — report delayed', lastActionTime: '12m ago',
    logs: [{ timestamp: '14:18:22', message: 'Data connector timeout — retrying', type: 'error' }, { timestamp: '14:12:00', message: 'Weekly report generation started', type: 'info' }],
    icon: '📊', accentColor: 'amber', useSystemKey: true,
  },
  {
    id: 'quality-monitor-ai', name: 'Quality Monitor',
    role: 'Scores conversation quality, detects compliance issues, and coaches agents.',
    model: 'Claude Opus 4', backupModel: 'Claude Sonnet 4', autonomyLevel: 3,
    status: 'paused', currentTask: 'Paused — review cycle', progress: 0,
    metrics: [{ label: 'Reviews Today', value: 24 }, { label: 'Avg Score', value: '87%' }, { label: 'Compliance', value: '99.2%' }],
    costToday: 6.20, dailyBudget: 30, lastAction: 'Paused — compliance audit in progress', lastActionTime: '45m ago',
    logs: [{ timestamp: '14:00:00', message: 'Agent paused for compliance audit', type: 'warning' }, { timestamp: '13:45:12', message: 'Flagged transcript #441 for policy review', type: 'security' }],
    icon: '✅', accentColor: 'rose', useSystemKey: true,
  },
  {
    id: 'translation-ai', name: 'Translation AI',
    role: 'Real-time translation between 12 languages for support conversations.',
    model: 'Gemini 2.0 Flash', backupModel: 'Claude Haiku 4.5', autonomyLevel: 3,
    status: 'active', currentTask: 'Translating Spanish → English (queue: 14)', progress: 88,
    metrics: [{ label: 'Translations', value: '312/mo' }, { label: 'Accuracy', value: '97.3%' }],
    costToday: 0.92, dailyBudget: 12, lastAction: 'Completed batch translation (ES → EN)', lastActionTime: '1m ago',
    logs: [{ timestamp: '14:29:45', message: 'Batch translation completed: 23 segments', type: 'info' }, { timestamp: '14:20:10', message: 'New language pack loaded: Japanese', type: 'info' }],
    icon: '🌐', accentColor: 'teal', useSystemKey: true,
  },
];

let memoryApprovals: Approval[] = [
  { id: 'appr-001', department: 'Email Assistant', risk: 'LOW', action: 'Send bulk response to tier-1 billing inquiries', summary: 'Auto-draft replies to 23 pending billing tickets using approved templates.', costImpact: '$0.18', confidence: 97, details: 'All 23 tickets match known billing patterns. Templates pre-approved by finance.', risks: 'Low — all responses use verified templates. No financial impact.', alternatives: 'Manual review (~45 min) or queue for supervisor approval.', rollbackPlan: 'Recipients can reply "UNSURE" to trigger manual review.' },
  { id: 'appr-002', department: 'Customer Support', risk: 'HIGH', action: 'Escalate refund request over $500 threshold', summary: 'Customer #2847 requesting $750 refund for service outage. Exceeds auto-handle limit.', costImpact: '$750.00', confidence: 82, details: 'Customer reported 6-hour outage on May 28. SLA was 99.9%. Outage exceeded window by 3.2 hours.', risks: 'Setting precedent for outage refunds above policy limit. Customer has 14 months with no prior refunds.', alternatives: 'Offer $500 credit + 1 month free ($87). Total $587 vs requested $750.', rollbackPlan: 'Refund can be reversed within 48 hours if rejected by finance.' },
];

let memoryLogs: Log[] = [
  { timestamp: '14:31:02', department: 'Voice Assistant', message: 'Call #882 sentiment dropped to 0.31 — alert sent', type: 'warning', color: 'amber' },
  { timestamp: '14:30:45', department: 'Translation AI', message: 'Batch translation completed: 23 segments', type: 'info', color: 'teal' },
  { timestamp: '14:29:12', department: 'Customer Support', message: 'Ticket #2847 escalated to tier-2', type: 'info', color: 'teal' },
  { timestamp: '14:28:00', department: 'System', message: 'Weekly report generation initiated', type: 'info', color: 'teal' },
  { timestamp: '14:25:33', department: 'Analytics Reporter', message: 'Data connector timeout on retry 3/3', type: 'error', color: 'rose' },
  { timestamp: '14:22:15', department: 'Email Assistant', message: 'Draft #203 pending approval for budget request', type: 'approval', color: 'teal' },
  { timestamp: '14:20:44', department: 'System', message: 'Cache invalidation completed for analytics', type: 'info', color: 'teal' },
  { timestamp: '14:18:10', department: 'Quality Monitor', message: 'Compliance audit checkpoint passed', type: 'security', color: 'violet' },
  { timestamp: '14:15:30', department: 'Email Assistant', message: 'Categorized 12 emails: 8 support, 3 billing, 1 spam', type: 'info', color: 'teal' },
  { timestamp: '14:12:00', department: 'Analytics Reporter', message: 'Weekly report generation started', type: 'info', color: 'teal' },
  { timestamp: '14:10:05', department: 'Email Assistant', message: 'Draft #203 pending approval for budget request', type: 'approval', color: 'teal' },
  { timestamp: '14:08:22', department: 'Voice Assistant', message: 'Handoff requested for call #880', type: 'info', color: 'teal' },
  { timestamp: '14:05:00', department: 'System', message: 'Daily backup completed — 1.2 GB', type: 'info', color: 'teal' },
  { timestamp: '14:02:44', department: 'Quality Monitor', message: 'Flagged transcript #441 for policy review', type: 'security', color: 'violet' },
  { timestamp: '14:00:00', department: 'Quality Monitor', message: 'Agent paused — compliance audit in progress', type: 'warning', color: 'amber' },
];

// ─── Public Store API ───────────────────────────────────────────────

export async function getAgents(): Promise<Agent[]> {
  if (SUPABASE_ENABLED) {
    const result = await db!.select().from(schema.agents);
    return result.map(rowToAgent);
  }
  return memoryAgents;
}

export async function getAgent(id: string): Promise<Agent | undefined> {
  if (SUPABASE_ENABLED) {
    const result = await db!.select().from(schema.agents).where(eq(schema.agents.id, id)).limit(1);
    return result[0] ? rowToAgent(result[0]) : undefined;
  }
  return memoryAgents.find(a => a.id === id);
}

export async function addAgent(agent: Agent): Promise<Agent> {
  if (SUPABASE_ENABLED) {
    await db!.insert(schema.agents).values(agentToRow(agent));
    return agent;
  }
  memoryAgents.unshift(agent);
  return agent;
}

export async function updateAgent(id: string, updates: Partial<Agent>): Promise<Agent | undefined> {
  if (SUPABASE_ENABLED) {
    const rowUpdates: Record<string, any> = {};
    if (updates.name !== undefined) rowUpdates.name = updates.name;
    if (updates.role !== undefined) rowUpdates.role = updates.role;
    if (updates.model !== undefined) rowUpdates.model = updates.model;
    if (updates.backupModel !== undefined) rowUpdates.backup_model = updates.backupModel;
    if (updates.autonomyLevel !== undefined) rowUpdates.autonomy_level = updates.autonomyLevel;
    if (updates.status !== undefined) rowUpdates.status = updates.status;
    if (updates.currentTask !== undefined) rowUpdates.current_task = updates.currentTask;
    if (updates.progress !== undefined) rowUpdates.progress = updates.progress;
    if (updates.metrics !== undefined) rowUpdates.metrics = JSON.stringify(updates.metrics);
    if (updates.costToday !== undefined) rowUpdates.cost_today = updates.costToday;
    if (updates.dailyBudget !== undefined) rowUpdates.daily_budget = updates.dailyBudget;
    if (updates.lastAction !== undefined) rowUpdates.last_action = updates.lastAction;
    if (updates.lastActionTime !== undefined) rowUpdates.last_action_time = updates.lastActionTime;
    if (updates.logs !== undefined) rowUpdates.logs = JSON.stringify(updates.logs);
    if (updates.icon !== undefined) rowUpdates.icon = updates.icon;
    if (updates.accentColor !== undefined) rowUpdates.accent_color = updates.accentColor;
    if (updates.useSystemKey !== undefined) rowUpdates.use_system_key = updates.useSystemKey;
    if (updates.apiKey !== undefined) rowUpdates.api_key = updates.apiKey;
    rowUpdates.updated_at = new Date();

    await db!.update(schema.agents).set(rowUpdates).where(eq(schema.agents.id, id));
    return getAgent(id);
  }
  const idx = memoryAgents.findIndex(a => a.id === id);
  if (idx === -1) return undefined;
  memoryAgents[idx] = { ...memoryAgents[idx], ...updates };
  return memoryAgents[idx];
}

export async function deleteAgent(id: string): Promise<boolean> {
  if (SUPABASE_ENABLED) {
    const result = await db!.delete(schema.agents).where(eq(schema.agents.id, id));
    return true;
  }
  const len = memoryAgents.length;
  memoryAgents = memoryAgents.filter(a => a.id !== id);
  return memoryAgents.length < len;
}

export async function getApprovals(): Promise<Approval[]> {
  if (SUPABASE_ENABLED) {
    const result = await db!.select().from(schema.approvals);
    return result;
  }
  return memoryApprovals;
}

export async function getApproval(id: string): Promise<Approval | undefined> {
  if (SUPABASE_ENABLED) {
    const result = await db!.select().from(schema.approvals).where(eq(schema.approvals.id, id)).limit(1);
    return result[0];
  }
  return memoryApprovals.find(a => a.id === id);
}

export async function removeApproval(id: string): Promise<boolean> {
  if (SUPABASE_ENABLED) {
    await db!.delete(schema.approvals).where(eq(schema.approvals.id, id));
    return true;
  }
  const len = memoryApprovals.length;
  memoryApprovals = memoryApprovals.filter(a => a.id !== id);
  return memoryApprovals.length < len;
}

export async function getLogs(type?: string): Promise<Log[]> {
  if (SUPABASE_ENABLED) {
    let result;
    if (!type || type === 'ALL') {
      result = await db!.select().from(schema.logs).orderBy(schema.logs.createdAt).limit(200);
    } else {
      const filterMap: Record<string, string[]> = {
        ERROR: ['error', 'warning'],
        APPROVAL: ['approval'],
        SECURITY: ['security'],
        COST: ['cost'],
        WARNING: ['warning'],
        INFO: ['info'],
      };
      const types = filterMap[type] || [type.toLowerCase()];
      result = await db!.select().from(schema.logs).where(inArray(schema.logs.type, types)).orderBy(schema.logs.createdAt).limit(200);
    }
    return result.map(rowToLog);
  }
  if (!type || type === 'ALL') return memoryLogs;
  const filterMap: Record<string, string[]> = {
    ERROR: ['error', 'warning'], APPROVAL: ['approval'], SECURITY: ['security'],
    COST: ['cost'], WARNING: ['warning'], INFO: ['info'],
  };
  const types = filterMap[type] || [type.toLowerCase()];
  return memoryLogs.filter(l => types.includes(l.type));
}

export async function addLog(log: Log): Promise<Log> {
  if (SUPABASE_ENABLED) {
    await db!.insert(schema.logs).values({
      timestamp: log.timestamp,
      department: log.department,
      message: log.message,
      type: log.type,
      color: log.color,
    });
    return log;
  }
  memoryLogs.unshift(log);
  if (memoryLogs.length > 200) memoryLogs = memoryLogs.slice(0, 200);
  return log;
}

// ─── Row ↔ Agent conversion ───────────────────────────────────────

function rowToAgent(row: any): Agent {
  return {
    id: row.id,
    name: row.name,
    role: row.role || '',
    model: row.model,
    backupModel: row.backup_model,
    autonomyLevel: row.autonomy_level as 1 | 2 | 3,
    status: row.status,
    currentTask: row.current_task || '',
    progress: row.progress,
    metrics: typeof row.metrics === 'string' ? JSON.parse(row.metrics) : row.metrics || [],
    costToday: row.cost_today || 0,
    dailyBudget: row.daily_budget || 25,
    lastAction: row.last_action || '',
    lastActionTime: row.last_action_time || '',
    logs: typeof row.logs === 'string' ? JSON.parse(row.logs) : row.logs || [],
    icon: row.icon || '🤖',
    accentColor: row.accent_color || 'teal',
    useSystemKey: row.use_system_key,
    apiKey: row.api_key,
  };
}

function agentToRow(agent: Agent): any {
  return {
    id: agent.id,
    name: agent.name,
    role: agent.role || '',
    model: agent.model,
    backup_model: agent.backupModel,
    autonomy_level: agent.autonomyLevel,
    status: agent.status,
    current_task: agent.currentTask || '',
    progress: agent.progress,
    metrics: JSON.stringify(agent.metrics || []),
    cost_today: agent.costToday || 0,
    daily_budget: agent.dailyBudget || 25,
    last_action: agent.lastAction || '',
    last_action_time: agent.lastActionTime || '',
    logs: JSON.stringify(agent.logs || []),
    icon: agent.icon || '🤖',
    accent_color: agent.accentColor || 'teal',
    use_system_key: agent.useSystemKey,
    api_key: agent.apiKey,
  };
}

function rowToLog(row: any): Log {
  return {
    timestamp: row.timestamp,
    department: row.department,
    message: row.message,
    type: row.type,
    color: row.color || 'teal',
  };
}
