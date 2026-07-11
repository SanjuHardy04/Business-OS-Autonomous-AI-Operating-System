import { DAY_MS } from '../constants';
import type { ConnectionResult } from './types';
import { SearchConsoleConfigSchema } from './types';
import { getConnection } from './store';

const SEARCH_CONSOLE_API_URL = 'https://searchconsole.googleapis.com';

const TIMEOUT_MS = 10000;

export async function readSearchConsole(): Promise<ConnectionResult> {
  const config = getConnection('search-console');
  if (!config) return { type: 'search-console', status: 'disabled', error: 'Not configured', data: {} };
  const cfg = SearchConsoleConfigSchema.parse(config);
  const start = Date.now();
  try {
    if (!cfg.accessToken) {
      return { type: 'search-console', status: 'error', error: 'Missing OAuth2 access token (Search Console API requires OAuth2, not an API key)', data: {} };
    }
    const siteUrl = cfg.siteUrl;
    if (!siteUrl) {
      return { type: 'search-console', status: 'error', error: 'Missing siteUrl (e.g. sc-domain:example.com or https://example.com)', data: {} };
    }
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const res = await fetch(`${SEARCH_CONSOLE_API_URL}/v1/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${cfg.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        startDate: new Date(Date.now() - 30 * DAY_MS).toISOString().slice(0, 10),
        endDate: new Date().toISOString().slice(0, 10),
        dimensions: ['query'],
        rowLimit: 10,
      }),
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
