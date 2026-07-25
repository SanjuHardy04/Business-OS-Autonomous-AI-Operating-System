import type { CronTaskSpec } from './types';

export const DEFAULT_SCHEDULES: CronTaskSpec[] = [
  {
    name: 'morning-briefing',
    agentId: 'the-helper',
    cronExpression: '0 6 * * *',
    input: { type: 'briefing', scope: 'full' },
    metadata: { description: 'Daily morning briefing at 6 AM' },
  },
  {
    name: 'revenue-sync',
    agentId: 'the-analyst',
    cronExpression: '0 */4 * * *',
    input: { type: 'sync', source: 'stripe' },
    metadata: { description: 'Sync revenue data every 4 hours' },
  },
  {
    name: 'backup',
    agentId: 'the-helper',
    cronExpression: '*/15 * * * *',
    input: { type: 'backup', scope: 'full' },
    metadata: { description: 'Full system backup every 15 minutes' },
  },
  {
    name: 'health-check',
    agentId: 'the-analyst',
    cronExpression: '*/5 * * * *',
    input: { type: 'health-check', scope: 'all' },
    metadata: { description: 'System health check every 5 minutes' },
  },
  {
    name: 'seo-content',
    agentId: 'the-creator',
    cronExpression: '0 2 * * *',
    input: { type: 'seo', action: 'generate' },
    metadata: { description: 'SEO content generation at 2 AM daily' },
  },
  {
    name: 'customer-followup',
    agentId: 'the-helper',
    cronExpression: '0 10 * * 1-5',
    input: { type: 'followup', scope: 'overdue' },
    metadata: { description: 'Customer followup at 10 AM weekdays' },
  },
  {
    name: 'anomaly-scan',
    agentId: 'the-analyst',
    cronExpression: '* * * * *',
    input: { type: 'anomaly-scan', scope: 'all' },
    metadata: { description: 'Anomaly scan every minute' },
  },
  {
    name: 'cost-scan',
    agentId: 'the-analyst',
    cronExpression: '*/5 * * * *',
    input: { type: 'cost-scan', scope: 'all' },
    metadata: { description: 'Cost analysis scan every 5 minutes' },
  },
  {
    name: 'cleanup-stale-sessions',
    agentId: 'the-helper',
    cronExpression: '0 * * * *',
    input: { type: 'cleanup', target: 'stale-sessions' },
    metadata: { description: 'Clean up stale sessions hourly' },
  },
];

export function getDefaultSchedules(): CronTaskSpec[] {
  return DEFAULT_SCHEDULES.map(s => ({ ...s }));
}
