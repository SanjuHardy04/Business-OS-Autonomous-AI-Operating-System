import 'dotenv/config';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { agents, logs, approvals } from './schema';

const SEED_AGENTS = [
  {
    id: 'customer-support-ai',
    name: 'Customer Support',
    role: 'Handles incoming support tickets, triages urgency, and drafts responses.',
    model: 'Claude Sonnet 4',
    backupModel: 'GPT-4o',
    autonomyLevel: 2,
    status: 'active',
    currentTask: 'Triaging support queue (47 tickets)',
    progress: 62,
    metrics: [{ label: 'Tickets Solved', value: 142 }, { label: 'Avg Response', value: '2.4s' }, { label: 'Satisfaction', value: '94%' }],
    costToday: 4.82,
    dailyBudget: 25,
    lastAction: 'Resolved tier-2 billing dispute',
    lastActionTime: '2m ago',
    logs: [
      { timestamp: '14:28:03', message: 'Ticket #2847 escalated to tier-2', type: 'info' },
      { timestamp: '14:22:15', message: 'Auto-resolved password reset request', type: 'info' },
    ],
    icon: '🎧',
    accentColor: 'teal',
    useSystemKey: true,
  },
  {
    id: 'voice-assistant-ai',
    name: 'Voice Assistant',
    role: 'Real-time call transcription, sentiment analysis, and live agent handoff.',
    model: 'Claude Haiku 4.5',
    backupModel: 'Gemini 2.0 Flash',
    autonomyLevel: 3,
    status: 'active',
    currentTask: 'Transcribing live calls (3 active)',
    progress: -1,
    metrics: [{ label: 'Calls Today', value: 38 }, { label: 'Avg Duration', value: '4.2m' }, { label: 'Sentiment', value: '+0.74' }],
    costToday: 2.14,
    dailyBudget: 18,
    lastAction: 'Flagged negative sentiment on call #882',
    lastActionTime: '30s ago',
    logs: [
      { timestamp: '14:30:12', message: 'Call #882 sentiment dropped to 0.31', type: 'warning' },
      { timestamp: '14:25:44', message: 'Handoff requested for call #880', type: 'info' },
    ],
    icon: '🎙️',
    accentColor: 'violet',
    useSystemKey: true,
  },
  {
    id: 'email-assistant-ai',
    name: 'Email Assistant',
    role: 'Drafts, categorizes, and schedules email responses with human approval.',
    model: 'Claude Sonnet 4',
    backupModel: 'GPT-4o',
    autonomyLevel: 2,
    status: 'active',
    currentTask: 'Processing inbound email queue',
    progress: 78,
    metrics: [{ label: 'Emails Today', value: 89 }, { label: 'Auto-replied', value: 61 }, { label: 'Drafts Pending', value: 7 }],
    costToday: 3.41,
    dailyBudget: 20,
    lastAction: 'Drafted response to vendor inquiry',
    lastActionTime: '5m ago',
    logs: [
      { timestamp: '14:15:30', message: 'Categorized 12 emails: 8 support, 3 billing, 1 spam', type: 'info' },
      { timestamp: '14:10:05', message: 'Draft #203 pending approval for budget request', type: 'approval' },
    ],
    icon: '📧',
    accentColor: 'emerald',
    useSystemKey: true,
  },
  {
    id: 'analytics-reporter-ai',
    name: 'Analytics Reporter',
    role: 'Generates daily/weekly performance reports and anomaly detection.',
    model: 'GPT-4o',
    backupModel: 'Claude Sonnet 4',
    autonomyLevel: 1,
    status: 'degraded',
    currentTask: 'Compiling weekly support metrics',
    progress: 34,
    metrics: [{ label: 'Reports Generated', value: 12 }, { label: 'Anomalies Found', value: 3 }],
    costToday: 1.87,
    dailyBudget: 15,
    lastAction: 'Data pipeline latency detected — report delayed',
    lastActionTime: '12m ago',
    logs: [
      { timestamp: '14:18:22', message: 'Data connector timeout — retrying', type: 'error' },
      { timestamp: '14:12:00', message: 'Weekly report generation started', type: 'info' },
    ],
    icon: '📊',
    accentColor: 'amber',
    useSystemKey: true,
  },
  {
    id: 'quality-monitor-ai',
    name: 'Quality Monitor',
    role: 'Scores conversation quality, detects compliance issues, and coaches agents.',
    model: 'Claude Opus 4',
    backupModel: 'Claude Sonnet 4',
    autonomyLevel: 3,
    status: 'paused',
    currentTask: 'Paused — review cycle',
    progress: 0,
    metrics: [{ label: 'Reviews Today', value: 24 }, { label: 'Avg Score', value: '87%' }, { label: 'Compliance', value: '99.2%' }],
    costToday: 6.20,
    dailyBudget: 30,
    lastAction: 'Paused — compliance audit in progress',
    lastActionTime: '45m ago',
    logs: [
      { timestamp: '14:00:00', message: 'Agent paused for compliance audit', type: 'warning' },
      { timestamp: '13:45:12', message: 'Flagged transcript #441 for policy review', type: 'security' },
    ],
    icon: '✅',
    accentColor: 'rose',
    useSystemKey: true,
  },
  {
    id: 'translation-ai',
    name: 'Translation AI',
    role: 'Real-time translation between 12 languages for support conversations.',
    model: 'Gemini 2.0 Flash',
    backupModel: 'Claude Haiku 4.5',
    autonomyLevel: 3,
    status: 'active',
    currentTask: 'Translating Spanish → English (queue: 14)',
    progress: 88,
    metrics: [{ label: 'Translations', value: '312/mo' }, { label: 'Accuracy', value: '97.3%' }],
    costToday: 0.92,
    dailyBudget: 12,
    lastAction: 'Completed batch translation (ES → EN)',
    lastActionTime: '1m ago',
    logs: [
      { timestamp: '14:29:45', message: 'Batch translation completed: 23 segments', type: 'info' },
      { timestamp: '14:20:10', message: 'New language pack loaded: Japanese', type: 'info' },
    ],
    icon: '🌐',
    accentColor: 'teal',
    useSystemKey: true,
  },
];

const SEED_APPROVALS = [
  {
    id: 'appr-001',
    department: 'Email Assistant',
    risk: 'LOW',
    action: 'Send bulk response to tier-1 billing inquiries',
    summary: 'Auto-draft replies to 23 pending billing tickets using approved templates.',
    costImpact: '$0.18',
    confidence: 97,
    details: 'All 23 tickets match known billing patterns. Templates pre-approved by finance.',
    risks: 'Low — all responses use verified templates. No financial impact.',
    alternatives: 'Manual review (~45 min) or queue for supervisor approval.',
    rollbackPlan: 'Recipients can reply "UNSURE" to trigger manual review.',
  },
  {
    id: 'appr-002',
    department: 'Customer Support',
    risk: 'HIGH',
    action: 'Escalate refund request over $500 threshold',
    summary: 'Customer #2847 requesting $750 refund for service outage. Exceeds auto-handle limit.',
    costImpact: '$750.00',
    confidence: 82,
    details: 'Customer reported 6-hour outage on May 28. SLA was 99.9%. Outage exceeded window by 3.2 hours.',
    risks: 'Setting precedent for outage refunds above policy limit. Customer has 14 months with no prior refunds.',
    alternatives: 'Offer $500 credit + 1 month free ($87). Total $587 vs requested $750.',
    rollbackPlan: 'Refund can be reversed within 48 hours if rejected by finance.',
  },
];

const SEED_LOGS = [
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

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.log('No DATABASE_URL set — skipping seed.');
    process.exit(0);
  }

  const client = postgres(url, { max: 1 });
  const db = drizzle(client);

  console.log('Seeding database...');

  for (const agent of SEED_AGENTS) {
    await db.insert(agents).values(agent).onConflictDoNothing({ target: agents.id });
  }
  console.log(`  Seeded ${SEED_AGENTS.length} agents`);

  for (const log of SEED_LOGS) {
    await db.insert(logs).values(log).onConflictDoNothing({ target: logs.id });
  }
  console.log(`  Seeded ${SEED_LOGS.length} logs`);

  for (const approval of SEED_APPROVALS) {
    await db.insert(approvals).values(approval).onConflictDoNothing({ target: approvals.id });
  }
  console.log(`  Seeded ${SEED_APPROVALS.length} approvals`);

  console.log('Seed complete.');
  await client.end();
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
