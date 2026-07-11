import type { ConnectionResult } from './types';
import { ResendConfigSchema } from './types';
import { getConnection } from './store';

const RESEND_API_URL = 'https://api.resend.com/audiences';
const TIMEOUT_MS = 10000;

export async function readResend(): Promise<ConnectionResult> {
  const config = getConnection('resend');
  if (!config) return { type: 'resend', status: 'disabled', error: 'Not configured', data: {} };
  const cfg = ResendConfigSchema.parse(config);
  const start = Date.now();
  try {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const res = await fetch(RESEND_API_URL, {
      headers: {
        'Authorization': `Bearer ${cfg.apiKey}`,
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
    });
    clearTimeout(id);
    const latencyMs = Date.now() - start;
    if (!res.ok) {
      return { type: 'resend', status: 'error', error: `HTTP ${res.status}`, latencyMs, data: {} };
    }
    return {
      type: 'resend', status: 'connected', lastSync: new Date().toISOString(), latencyMs,
      data: { emailsSent: 0, openRate: 0, clickRate: 0, bounceRate: 0, spamRate: 0, activeCampaigns: 0, monthlyCost: 0 },
    };
  } catch (e: any) {
    const latencyMs = Date.now() - start;
    const msg = e?.name === 'AbortError' ? 'Request timed out' : (e?.message || 'Unknown error');
    return { type: 'resend', status: 'error', error: msg, latencyMs, data: {} };
  }
}
