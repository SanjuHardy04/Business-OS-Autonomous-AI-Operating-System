import type { ConnectionConfig, ConnectionResult } from './types';
import { AuraConfigSchema } from './types';
import { getConnection } from './store';

const TIMEOUT_MS = 10000;

async function fetchWithTimeout(url: string, options: RequestInit, timeout: number): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    return res;
  } finally {
    clearTimeout(id);
  }
}

export async function readAuraDashboard(): Promise<ConnectionResult> {
  const config = getConnection('aura');
  if (!config) {
    return { type: 'aura', status: 'disabled', error: 'Not configured', data: {} };
  }
  const cfg = AuraConfigSchema.parse(config);
  const start = Date.now();
  try {
    const res = await fetchWithTimeout(`${cfg.baseUrl.replace(/\/$/, '')}/dashboard`, {
      headers: {
        'Authorization': `Bearer ${cfg.apiKey}`,
        'Content-Type': 'application/json',
        'User-Agent': 'BusinessOS/1.0',
      },
    }, TIMEOUT_MS);
    const latencyMs = Date.now() - start;
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return {
        type: 'aura', status: 'error', error: `HTTP ${res.status}: ${text.slice(0, 200)}`,
        latencyMs, data: {},
      };
    }
    const body = await res.json();
    return {
      type: 'aura', status: 'connected', lastSync: new Date().toISOString(),
      latencyMs, data: {
        mrr: body.mrr ?? body.monthlyRevenue ?? 0,
        arr: body.arr ?? (body.mrr ?? 0) * 12,
        growth: body.growth ?? body.momGrowth ?? 0,
        totalUsers: body.totalUsers ?? body.users ?? 0,
        payingUsers: body.payingUsers ?? body.subscribers ?? 0,
        freeUsers: body.freeUsers ?? body.freeTrial ?? 0,
        newSignups: body.newSignups ?? body.signups ?? 0,
        churnedThisMonth: body.churned ?? body.cancellations ?? 0,
        churnRate: body.churnRate ?? body.churn ?? 0,
        csat: body.csat ?? body.satisfaction ?? 0,
        nps: body.nps ?? 0,
        dailyActiveUsers: body.dau ?? body.dailyActiveUsers ?? 0,
        trialCount: body.trialCount ?? body.activeTrials ?? 0,
        trialConversionRate: body.trialConversionRate ?? body.conversion ?? 0,
        totalTickets: body.totalTickets ?? body.tickets ?? 0,
      },
    };
  } catch (e: any) {
    const latencyMs = Date.now() - start;
    const msg = e?.name === 'AbortError' ? 'Request timed out' : (e?.message || 'Unknown error');
    return { type: 'aura', status: 'error', error: msg, latencyMs, data: {} };
  }
}
