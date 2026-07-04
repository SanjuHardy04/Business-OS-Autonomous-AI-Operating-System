import type { ConnectionResult } from './types';
import { getConnection } from './store';

const TIMEOUT_MS = 10000;

export async function readSearchConsole(): Promise<ConnectionResult> {
  const config = getConnection('search-console');
  if (!config) return { type: 'search-console', status: 'disabled', error: 'Not configured', data: {} };
  const cfg = config as any;
  const start = Date.now();
  try {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const siteUrl = cfg.siteUrl || 'sc_domain:auto';
    const res = await fetch('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${cfg.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ inspectionUrl: siteUrl, siteUrl }),
      signal: controller.signal,
    });
    clearTimeout(id);
    const latencyMs = Date.now() - start;
    if (!res.ok) {
      return { type: 'search-console', status: 'error', error: `HTTP ${res.status}`, latencyMs, data: {} };
    }
    return {
      type: 'search-console', status: 'connected', lastSync: new Date().toISOString(), latencyMs,
      data: { totalClicks: 0, totalImpressions: 0, avgPosition: 0, clickThroughRate: 0, topKeywords: [] },
    };
  } catch (e: any) {
    const latencyMs = Date.now() - start;
    const msg = e?.name === 'AbortError' ? 'Request timed out' : (e?.message || 'Unknown error');
    return { type: 'search-console', status: 'error', error: msg, latencyMs, data: {} };
  }
}
