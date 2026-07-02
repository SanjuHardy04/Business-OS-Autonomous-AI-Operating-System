const BASE = '/api';

function getFounderKey(): string | undefined {
  return import.meta.env.VITE_FOUNDER_KEY;
}

function getOrgHeader(): Record<string, string> {
  const orgId = localStorage.getItem('active-org-id');
  return orgId ? { 'X-Organization-Id': orgId } : {};
}

function getAuthHeaders(): Record<string, string> {
  const key = getFounderKey();
  return key ? { 'X-Founder-Key': key } : {};
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const body = options?.body ? JSON.parse(options.body as string) : undefined;
  const res = await fetch(`${BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
      ...getOrgHeader(),
      ...options?.headers,
    },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || `Request failed: ${res.status}`);
  }
  return res.json();
}

export const api = {
  agents: {
    list: () => request<import('../../server/types').Agent[]>('/agents'),
    get: (id: string) => request<import('../../server/types').Agent>(`/agents/${id}`),
    create: (data: Partial<import('../../server/types').Agent>) =>
      request<import('../../server/types').Agent>('/agents', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: Partial<import('../../server/types').Agent>) =>
      request<import('../../server/types').Agent>(`/agents/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    delete: (id: string) => request<{ success: boolean }>(`/agents/${id}`, { method: 'DELETE' }),
    pause: (id: string) => request<import('../../server/types').Agent>(`/agents/${id}/pause`, { method: 'POST' }),
    kill: (id: string) => request<import('../../server/types').Agent>(`/agents/${id}/kill`, { method: 'POST' }),
  },
  approvals: {
    list: () => request<import('../../server/types').Approval[]>('/approvals'),
    approve: (id: string) => request<{ success: boolean }>(`/approvals/${id}/approve`, { method: 'POST' }),
    reject: (id: string) => request<{ success: boolean }>(`/approvals/${id}/reject`, { method: 'POST' }),
  },
  logs: {
    list: (type?: string) => request<import('../../server/types').Log[]>(`/logs?type=${type || 'ALL'}`),
  },
  analytics: {
    health: () => request<any>('/analytics/health'),
    costs: () => request<any>('/analytics/costs'),
    revenue: () => request<any>('/analytics/revenue'),
    benchmarks: () => request<any>('/analytics/benchmarks'),
  },
  orgs: {
    list: () => request<import('../../server/types').Organization[]>('/organizations'),
    get: (id: string) => request<import('../../server/types').Organization>(`/organizations/${id}`),
    create: (data: Partial<import('../../server/types').Organization>) =>
      request<import('../../server/types').Organization>('/organizations', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: Partial<import('../../server/types').Organization>) =>
      request<import('../../server/types').Organization>(`/organizations/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    delete: (id: string) => request<{ success: boolean }>(`/organizations/${id}`, { method: 'DELETE' }),
  },
  config: {
    status: () => request<{
      demoMode: boolean;
      anyKeysConfigured: boolean;
      activeProvider: string;
      activeProviderConfigured: boolean;
      configuredProviders: string[];
      activeAgents: number;
      offlineAgents: number;
      totalAgents: number;
      dataDir: string;
      dataSize: string;
      settings: Record<string, unknown>;
      defaults: Record<string, unknown>;
    }>('/config/status'),
    keys: () => request<{ status: { anthropic: boolean; openai: boolean; gemini: boolean }; hasAnyKeys: boolean }>('/config/keys'),
    saveKey: (provider: string, key: string) =>
      request<{ ok: boolean; demoMode: boolean; agentsActivated: number }>('/config/keys', {
        method: 'POST',
        body: JSON.stringify({ provider, key }),
      }),
    deleteKey: (provider: string) =>
      request<{ ok: boolean }>(`/config/keys/${provider}`, { method: 'DELETE' }),
    defaults: () => request<Record<string, unknown>>('/config/defaults'),
    saveDefaults: (data: Record<string, unknown>) =>
      request<{ ok: boolean; defaults: Record<string, unknown> }>('/config/defaults', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    settings: () => request<Record<string, unknown>>('/config/settings'),
    saveSettings: (data: Record<string, unknown>) =>
      request<{ ok: boolean; settings: Record<string, unknown> }>('/config/settings', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    health: () => request<{ status: string; checks: Record<string, { ok: boolean; detail: string }> }>('/config/health'),
    export: () => request<Record<string, unknown>>('/config/export', { method: 'POST' }),
    restartAgents: () => request<{ ok: boolean; restarted: number }>('/config/restart-agents', { method: 'POST' }),
    backupRun: () => request<{ ok: boolean; path?: string }>('/config/backup/run', { method: 'POST' }),
    backupList: () => request<{ backups: { name: string; size: string; date: string }[] }>('/config/backup/list'),
  },
};