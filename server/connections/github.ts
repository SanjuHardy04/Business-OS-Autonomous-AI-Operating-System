import type { ConnectionResult } from './types';
import { GitHubConfigSchema } from './types';
import { getConnection } from './store';

const GITHUB_API_URL = 'https://api.github.com';
const TIMEOUT_MS = 10000;

export async function readGitHub(): Promise<ConnectionResult> {
  const config = getConnection('github');
  if (!config) return { type: 'github', status: 'disabled', error: 'Not configured', data: {} };
  const cfg = GitHubConfigSchema.parse(config);
  const start = Date.now();
  const headers = {
    'Authorization': `Bearer ${cfg.token}`,
    'Accept': 'application/vnd.github.v3+json',
    'User-Agent': 'BusinessOS/1.0',
  };
  try {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const res = await fetch(`${GITHUB_API_URL}/repos/${cfg.repo}`, { headers, signal: controller.signal });
    clearTimeout(id);
    const latencyMs = Date.now() - start;
    if (!res.ok) {
      return { type: 'github', status: 'error', error: `HTTP ${res.status}`, latencyMs, data: {} };
    }
    const repo = await res.json();
    const issuesCtrl = new AbortController();
    const issuesId = setTimeout(() => issuesCtrl.abort(), TIMEOUT_MS);
    const issuesRes = await fetch(`${GITHUB_API_URL}/repos/${cfg.repo}/issues?state=open&per_page=1`, { headers, signal: issuesCtrl.signal });
    clearTimeout(issuesId);
    const issuesHeader = issuesRes.headers.get('Link') || '';
    const match = issuesHeader.match(/page=(\d+)>; rel="last"/);
    const openIssues = match ? parseInt(match[1]) : 0;
    const alertsCtrl = new AbortController();
    const alertsId = setTimeout(() => alertsCtrl.abort(), TIMEOUT_MS);
    const alertsRes = await fetch(`${GITHUB_API_URL}/repos/${cfg.repo}/dependabot/alerts?state=open&per_page=1`, { headers, signal: alertsCtrl.signal });
    clearTimeout(alertsId);
    const vulnCount = alertsRes.ok ? (await alertsRes.json()).length || 0 : 0;
    const prCtrl = new AbortController();
    const prId = setTimeout(() => prCtrl.abort(), TIMEOUT_MS);
    const prRes = await fetch(`${GITHUB_API_URL}/repos/${cfg.repo}/pulls?state=open&per_page=1`, { headers, signal: prCtrl.signal });
    clearTimeout(prId);
    const prHeader = prRes.headers.get('Link') || '';
    const prMatch = prHeader.match(/page=(\d+)>; rel="last"/);
    const openPRs = prMatch ? parseInt(prMatch[1]) : (await prRes.json()).length || 0;
    return {
      type: 'github', status: 'connected', lastSync: new Date().toISOString(), latencyMs,
      data: {
        openIssues, openPRs, newIssuesToday: 0,
        stars: repo.stargazers_count ?? 0, forks: repo.forks_count ?? 0,
        lastCommitDate: repo.pushed_at ?? undefined,
        vulnerabilityAlerts: vulnCount,
      },
    };
  } catch (e: any) {
    const latencyMs = Date.now() - start;
    const msg = e?.name === 'AbortError' ? 'Request timed out' : (e?.message || 'Unknown error');
    return { type: 'github', status: 'error', error: msg, latencyMs, data: {} };
  }
}
