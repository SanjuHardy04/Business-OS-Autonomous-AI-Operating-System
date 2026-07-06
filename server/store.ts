import type { Agent, Log, Approval } from './types';
import { getDb, isConfigured, type Db } from './db';
import { ALL_AGENTS } from './seed-data';
import { hasAnyKeys } from './keystore';

async function withDb<T>(fn: (db: Db, tools: { eq: <T>(a: any, b: any) => any; inArray: (a: any, b: any) => any; schema: any }) => Promise<T>): Promise<T | null> {
  if (!isConfigured()) return null;
  const db = await getDb();
  if (!db) return null;
  const { eq, inArray } = await import('drizzle-orm');
  const schema = await import('./db/schema');
  return fn(db, { eq, inArray, schema });
}

let memoryAgents: Agent[] = ALL_AGENTS.map(a => ({ ...a }));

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

function applyOfflineStatus(agent: Agent): Agent {
  if (!hasAnyKeys()) {
    return { ...agent, status: 'offline', progress: 0, lastActionTime: '' };
  }
  return agent;
}

export function isDemoMode(): boolean {
  if (process.env.DEMO_MODE === 'true' || process.env.DEMO_MODE === '1') return true;
  return !hasAnyKeys();
}

export async function wakeAgentsIfConfigured(): Promise<number> {
  if (!hasAnyKeys()) return 0;

  const dbConn = await getDb();
  if (dbConn && isConfigured()) {
    const schema = await import('./db/schema');
    const rows = await dbConn.select().from(schema.agents);
    let woken = 0;
    for (const row of rows) {
      const agent = rowToAgent(row);
      if (agent.status === 'offline') {
        await updateAgent(agent.id, {
          status: 'active',
          lastAction: 'Activated',
          lastActionTime: new Date().toLocaleTimeString(),
        });
        woken++;
      }
    }
    return woken;
  }

  let woken = 0;
  for (const agent of memoryAgents) {
    if (agent.status !== 'offline') continue;
    const idx = memoryAgents.findIndex(a => a.id === agent.id);
    if (idx === -1) continue;
    memoryAgents[idx] = {
      ...memoryAgents[idx],
      status: 'active',
      lastAction: 'Activated',
      lastActionTime: new Date().toLocaleTimeString(),
    };
    woken++;
  }
  return woken;
}

export async function getAgents(): Promise<Agent[]> {
  const result = await withDb(async (db, { schema }) => {
    const query = await db.select().from(schema.agents);
    return query.map(rowToAgent).map(applyOfflineStatus);
  });
  if (result) return result;
  return memoryAgents.map(applyOfflineStatus);
}

export async function getAgent(id: string): Promise<Agent | undefined> {
  const result = await withDb(async (db, { eq, schema }) => {
    const query = await db.select().from(schema.agents).where(eq(schema.agents.id, id)).limit(1);
    return query[0] ? applyOfflineStatus(rowToAgent(query[0])) : undefined;
  });
  if (result !== null) return result;
  const agent = memoryAgents.find(a => a.id === id);
  if (!agent) return undefined;
  return applyOfflineStatus(agent);
}

export async function addAgent(agent: Agent): Promise<Agent> {
  const inserted = await withDb(async (db, { schema }) => {
    await db.insert(schema.agents).values(agentToRow(agent));
    return agent;
  });
  if (inserted) return inserted;
  memoryAgents.unshift(agent);
  return agent;
}

export async function updateAgent(id: string, updates: Partial<Agent>): Promise<Agent | undefined> {
  const updated = await withDb(async (db, { eq, schema }) => {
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

    await db.update(schema.agents).set(rowUpdates).where(eq(schema.agents.id, id));
    return getAgent(id);
  });
  if (updated !== null) return updated;
  const idx = memoryAgents.findIndex(a => a.id === id);
  if (idx === -1) return undefined;
  memoryAgents[idx] = { ...memoryAgents[idx], ...updates };
  return memoryAgents[idx];
}

export async function deleteAgent(id: string): Promise<boolean> {
  const deleted = await withDb(async (db, { eq, schema }) => {
    await db.delete(schema.agents).where(eq(schema.agents.id, id));
    return true;
  });
  if (deleted) return true;
  const len = memoryAgents.length;
  memoryAgents = memoryAgents.filter(a => a.id !== id);
  return memoryAgents.length < len;
}

export async function getApprovals(): Promise<Approval[]> {
  const result = await withDb(async (db, { schema }) => {
    return await db.select().from(schema.approvals) as unknown as Approval[];
  });
  if (result) return result;
  return memoryApprovals as unknown as Approval[];
}

export async function getApproval(id: string): Promise<Approval | undefined> {
  const result = await withDb(async (db, { eq, schema }) => {
    const query = await db.select().from(schema.approvals).where(eq(schema.approvals.id, id)).limit(1);
    return query[0] as unknown as Approval | undefined;
  });
  if (result !== null) return result;
  return memoryApprovals.find(a => a.id === id);
}

export async function removeApproval(id: string): Promise<boolean> {
  const removed = await withDb(async (db, { eq, schema }) => {
    await db.delete(schema.approvals).where(eq(schema.approvals.id, id));
    return true;
  });
  if (removed) return true;
  const len = memoryApprovals.length;
  memoryApprovals = memoryApprovals.filter(a => a.id !== id);
  return memoryApprovals.length < len;
}

export async function getLogs(type?: string): Promise<Log[]> {
  const result = await withDb(async (db, { inArray, schema }) => {
    const filterMap: Record<string, string[]> = {
      ERROR: ['error', 'warning'],
      APPROVAL: ['approval'],
      SECURITY: ['security'],
      COST: ['cost'],
      WARNING: ['warning'],
      INFO: ['info'],
    };
    const types = (type && type !== 'ALL') ? filterMap[type] || [type.toLowerCase()] : undefined;

    let rows;
    if (types) {
      rows = await db.select().from(schema.logs)
        .where(inArray(schema.logs.type, types))
        .orderBy(schema.logs.createdAt).limit(200);
    } else {
      rows = await db.select().from(schema.logs).orderBy(schema.logs.createdAt).limit(200);
    }
    return rows.map(rowToLog);
  });
  if (result) return result;
  if (!type || type === 'ALL') return memoryLogs;
  const filterMap: Record<string, string[]> = {
    ERROR: ['error', 'warning'], APPROVAL: ['approval'], SECURITY: ['security'],
    COST: ['cost'], WARNING: ['warning'], INFO: ['info'],
  };
  const types = filterMap[type] || [type.toLowerCase()];
  return memoryLogs.filter(l => types.includes(l.type));
}

export async function addLog(log: Log): Promise<Log> {
  const inserted = await withDb(async (db, { schema }) => {
    await db.insert(schema.logs).values({
      timestamp: log.timestamp,
      department: log.department,
      message: log.message,
      type: log.type,
      color: log.color,
    });
    return log;
  });
  if (inserted) return inserted;
  memoryLogs.unshift(log);
  if (memoryLogs.length > 200) memoryLogs = memoryLogs.slice(0, 200);
  return log;
}

function rowToAgent(row: any): Agent {
  return {
    id: row.id,
    name: row.name,
    role: row.role || '',
    model: row.model,
    backupModel: row.backup_model,
    autonomyLevel: row.autonomy_level as 1 | 2 | 3,
    tier: row.tier || 'worker',
    departmentId: row.department_id,
    departmentHeadId: row.department_head_id,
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
    tier: agent.tier || 'worker',
    department_id: agent.departmentId,
    department_head_id: agent.departmentHeadId,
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
