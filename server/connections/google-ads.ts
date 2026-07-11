import type { ConnectionResult } from './types';
import { GoogleAdsConfigSchema } from './types';
import { getConnection } from './store';

const GOOGLE_ADS_API_URL = 'https://googleads.googleapis.com';
const TIMEOUT_MS = 10000;

export async function readGoogleAds(): Promise<ConnectionResult> {
  const config = getConnection('google-ads');
  if (!config) return { type: 'google-ads', status: 'disabled', error: 'Not configured', data: {} };
  const cfg = GoogleAdsConfigSchema.parse(config);
  const start = Date.now();
  try {
    if (!cfg.accessToken) {
      return { type: 'google-ads', status: 'error', error: 'Missing OAuth2 access token (developer token alone is not sufficient for the Google Ads API)', data: {} };
    }
    const headers: Record<string, string> = {
      'Authorization': `Bearer ${cfg.accessToken}`,
      'developer-token': cfg.developerToken,
      'Content-Type': 'application/json',
    };
    if (cfg.loginCustomerId) headers['login-customer-id'] = cfg.loginCustomerId;
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const res = await fetch(`${GOOGLE_ADS_API_URL}/v16/customers:listAccessibleCustomers`, {
      method: 'GET',
      headers,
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
