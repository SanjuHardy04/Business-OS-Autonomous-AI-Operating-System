import type { ConnectionResult } from './types';
import { ZendeskConfigSchema } from './types';
import { getConnection } from './store';

const TIMEOUT_MS = 10000;

export async function readZendesk(): Promise<ConnectionResult> {
  const config = getConnection('zendesk');
  if (!config) return { type: 'zendesk', status: 'disabled', error: 'Not configured', data: {} };
  const cfg = ZendeskConfigSchema.parse(config);
  const start = Date.now();
  const base = `https://${cfg.subdomain}.zendesk.com`;
  const auth = Buffer.from(`${cfg.email || ''}/token:${cfg.apiToken}`).toString('base64');
  const headers = {
    'Authorization': `Basic ${auth}`,
    'Content-Type': 'application/json',
  };
  try {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const [ticketsRes, satisfactionRes] = await Promise.all([
      fetch(`${base}/api/v2/tickets.json?page=1&per_page=1`, { headers, signal: controller.signal }),
      fetch(`${base}/api/v2/satisfaction_ratings.json?page=1&per_page=1`, { headers, signal: controller.signal }),
    ]);
    clearTimeout(id);
    const latencyMs = Date.now() - start;
    const tickets = ticketsRes.ok ? await ticketsRes.json() : { tickets: [], count: 0 };
    const satisfaction = satisfactionRes.ok ? await satisfactionRes.json() : { satisfaction_ratings: [] };
    const ratings = satisfaction.satisfaction_ratings ?? [];
    const avgScore = ratings.length > 0
      ? ratings.reduce((s: number, r: any) => s + (r.score === 'good' ? 5 : r.score === 'ok' ? 3 : 1), 0) / ratings.length
      : 0;
    return {
      type: 'zendesk', status: 'connected', lastSync: new Date().toISOString(), latencyMs,
      data: {
        newTickets: tickets.count ?? 0,
        openTickets: tickets.count ?? 0,
        solvedTickets: 0,
        avgResponseTime: 0,
        avgSatisfactionScore: Math.round(avgScore * 10) / 10,
        unassignedTickets: 0,
      },
    };
  } catch (e: any) {
    const latencyMs = Date.now() - start;
    const msg = e?.name === 'AbortError' ? 'Request timed out' : (e?.message || 'Unknown error');
    return { type: 'zendesk', status: 'error', error: msg, latencyMs, data: {} };
  }
}
