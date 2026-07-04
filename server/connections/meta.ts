import type { ConnectionResult } from './types';
import { getConnection } from './store';

const TIMEOUT_MS = 10000;

export async function readMeta(): Promise<ConnectionResult> {
  const config = getConnection('meta');
  if (!config) return { type: 'meta', status: 'disabled', error: 'Not configured', data: {} };
  const cfg = config as any;
  const start = Date.now();
  try {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const fields = 'account_id,account_name,spend,impressions,clicks,conversions,ctr,cpc,roas';
    const adAccount = cfg.adAccountId ? `act_${cfg.adAccountId}` : 'act_<id>';
    const url = `https://graph.facebook.com/v18.0/${adAccount}/insights?fields=${fields}&date_preset=last_30d&access_token=${cfg.accessToken}`;
    const res = await fetch(url, { headers: { 'User-Agent': 'BusinessOS/1.0' }, signal: controller.signal });
    clearTimeout(id);
    const latencyMs = Date.now() - start;
    if (!res.ok) {
      return { type: 'meta', status: 'error', error: `HTTP ${res.status}`, latencyMs, data: {} };
    }
    const body = await res.json();
    const summary = body.data?.[0] || {};
    return {
      type: 'meta', status: 'connected', lastSync: new Date().toISOString(), latencyMs,
      data: {
        spend: parseFloat(summary.spend ?? '0'),
        impressions: parseInt(summary.impressions ?? '0'),
        clicks: parseInt(summary.clicks ?? '0'),
        conversions: parseInt(summary.conversions ?? '0'),
        roas: parseFloat(summary.roas ?? '0'),
        ctr: parseFloat(summary.ctr ?? '0'),
        cpc: parseFloat(summary.cpc ?? '0'),
        activeCampaigns: 0,
        dailyBudget: 0,
      },
    };
  } catch (e: any) {
    const latencyMs = Date.now() - start;
    const msg = e?.name === 'AbortError' ? 'Request timed out' : (e?.message || 'Unknown error');
    return { type: 'meta', status: 'error', error: msg, latencyMs, data: {} };
  }
}
