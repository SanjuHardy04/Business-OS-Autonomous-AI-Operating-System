import type { ConnectionResult } from './types';
import { getConnection } from './store';

const TIMEOUT_MS = 10000;

export async function readVercel(): Promise<ConnectionResult> {
  const config = getConnection('vercel');
  if (!config) return { type: 'vercel', status: 'disabled', error: 'Not configured', data: {} };
  const cfg = config as any;
  const start = Date.now();
  const base = 'https://api.vercel.com';
  const headers = {
    'Authorization': `Bearer ${cfg.token}`,
    'Content-Type': 'application/json',
  };
  const teamParam = cfg.teamId ? `?teamId=${cfg.teamId}` : '';
  try {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const [deploymentsRes, projectsRes] = await Promise.all([
      fetch(`${base}/v6/deployments${teamParam ? '&' : '?'}limit=1`, { headers, signal: controller.signal }),
      fetch(`${base}/v9/projects${teamParam}`, { headers, signal: controller.signal }),
    ]);
    clearTimeout(id);
    const latencyMs = Date.now() - start;
    const deployments = deploymentsRes.ok ? await deploymentsRes.json() : { deployments: [] };
    const projects = projectsRes.ok ? await projectsRes.json() : { projects: [] };
    const lastDeploy = deployments.deployments?.[0];
    return {
      type: 'vercel', status: 'connected', lastSync: new Date().toISOString(), latencyMs,
      data: {
        activeDeployments: (projects.projects ?? []).length,
        lastDeployDate: lastDeploy?.createdAt ? new Date(lastDeploy.createdAt).toISOString() : undefined,
        lastDeployStatus: lastDeploy?.readyState ?? 'unknown',
        cpuUsage: 0, ramUsage: 0, errorRate: 0, p95Latency: 0,
        bandwidthUsage: 0,
        monthlyCost: 0,
      },
    };
  } catch (e: any) {
    const latencyMs = Date.now() - start;
    const msg = e?.name === 'AbortError' ? 'Request timed out' : (e?.message || 'Unknown error');
    return { type: 'vercel', status: 'error', error: msg, latencyMs, data: {} };
  }
}
