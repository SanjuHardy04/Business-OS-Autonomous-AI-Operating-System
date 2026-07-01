const BASE = '/api';

function getOrgHeader(): Record<string, string> {
  const orgId = localStorage.getItem('active-org-id');
  return orgId ? { 'X-Organization-Id': orgId } : {};
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...getOrgHeader(), ...options?.headers },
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
};