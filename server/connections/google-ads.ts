import type { ConnectionResult } from './types';
import { getConnection } from './store';

const TIMEOUT_MS = 10000;

export async function readGoogleAds(): Promise<ConnectionResult> {
  const config = getConnection('google-ads');
  if (!config) return { type: 'google-ads', status: 'disabled', error: 'Not configured', data: {} };
  const cfg = config as any;
  const start = Date.now();
  try {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const res = await fetch('https://googleads.googleapis.com/v16/customers:listAccessibleCustomers', {
      headers: {
        'Authorization': `Bearer ${cfg.developerToken}`,
        'developer-token': cfg.developerToken,
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
    });
    clearTimeout(id);
    const latencyMs = Date.now() - start;
    if (!res.ok) {
      return { type: 'google-ads', status: 'error', error: `HTTP ${res.status}`, latencyMs, data: {} };
    }
    return {
      type: 'google-ads', status: 'connected', lastSync: new Date().toISOString(), latencyMs,
      data: { spend: 0, impressions: 0, clicks: 0, conversions: 0, roas: 0, ctr: 0, cpc: 0 },
    };
  } catch (e: any) {
    const latencyMs = Date.now() - start;
    const msg = e?.name === 'AbortError' ? 'Request timed out' : (e?.message || 'Unknown error');
    return { type: 'google-ads', status: 'error', error: msg, latencyMs, data: {} };
  }
}
