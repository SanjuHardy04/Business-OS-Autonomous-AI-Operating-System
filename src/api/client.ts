const BASE = '/api';

function getFounderKey(): string | undefined {
  return import.meta.env.VITE_FOUNDER_KEY;
}

function getAuthHeaders(): Record<string, string> {
  const key = getFounderKey();
  return key ? { 'X-Founder-Key': key } : {};
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  let body: unknown;
  try {
    body = options?.body ? JSON.parse(options.body as string) : undefined;
  } catch {
    body = undefined;
  }
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeaders(),
        ...options?.headers,
      },
      signal: AbortSignal.timeout(15000),
      ...options,
    });
  } catch (e: any) {
    if (e?.name === 'TimeoutError' || e?.name === 'AbortError') {
      throw new Error('Request timed out — server may be unreachable');
    }
    if (e?.cause === 'ERR_NETWORK' || e?.message?.includes('fetch')) {
      throw new Error('Cannot reach server — check your connection');
    }
    throw new Error(e?.message || 'Network error');
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText, code: 'UNKNOWN' }));
    const msg = (err as any).error || `Request failed: ${res.status}`;
    const code = (err as any).code || 'UNKNOWN';
    if (code === 'UNKNOWN_TYPE') {
      throw new Error(msg);
    }
    if (code === 'STORE_ERROR') {
      throw new Error(msg);
    }
    if (code === 'BODY_TOO_LARGE') {
      throw new Error('Request too large — reduce input size');
    }
    if (res.status === 413) {
      throw new Error('Request too large — reduce input size');
    }
    if (res.status === 403) {
      throw new Error(err.error || 'Access denied from this IP');
    }
    if (res.status === 429) {
      throw new Error(err.error || 'Too many requests — please wait a moment');
    }
    if (res.status >= 500) {
      throw new Error(err.error || 'Server error — please try again later');
    }
    // 401, 404, and all other errors
    throw new Error(err.error || msg);
  }
  return res.json();
}

export const api = {
  prompts: {
    health: () => request<{
      ok: boolean; engine: string; cacheSize: number;
      promptFiles: number; cachedAssemblies: number;
      versionHistory: number; testResults: number;
    }>('/prompts/health'),
    assemble: (data: { agentId: string; actionType?: string; agentName?: string; agentRole?: string; agentDepartment?: string; agentTier?: number; agentModel?: string; agentAutonomy?: string }) =>
      request<{ id: string; content: string; totalTokens: number; layersUsed: string[]; degraded: boolean }>('/prompts/assemble', { method: 'POST', body: JSON.stringify(data) }),
    config: () => request<{ defaultBaseVersion: string; defaultSafetyVersion: string; enabled: boolean; maxAssemblyTokens: number; hardTokenCeiling: number; cacheMaxEntries: number; cacheTtlMs: number; degradedFallback: boolean }>('/prompts/config'),
    updateConfig: (data: Record<string, unknown>) =>
      request<Record<string, unknown>>('/prompts/config', { method: 'PUT', body: JSON.stringify(data) }),
    store: () => request<{ metadata: unknown[]; config: unknown; versionHistory: unknown[]; health: unknown }>('/prompts/store'),
    cache: () => request<{ entries: unknown[]; size: number; keys: string[] }>('/prompts/cache'),
    clearCache: () => request<{ ok: boolean; message: string }>('/prompts/cache/clear', { method: 'POST' }),
    warmCache: () => request<{ ok: boolean; warmed: number; message: string }>('/prompts/cache/warm', { method: 'POST' }),
    versions: () => request<{ history: unknown[]; total: number }>('/prompts/versions'),
    deploy: (data: { targetVersion: string; reason: string; strategy?: string; canaryPercent?: number }) =>
      request<{ success: boolean; errors: string[]; testScoreBefore: number | null; testScoreAfter: number | null }>('/prompts/deploy', { method: 'POST', body: JSON.stringify(data) }),
    rollback: (data: { version: string; promptIds?: string[] }) =>
      request<{ ok: boolean; rolledBackTo: string; promptCount: number }>('/prompts/rollback', { method: 'POST', body: JSON.stringify(data) }),
    testRun: () => request<{ aggregateScore: number; regressionDetected: boolean; totalPassed: number; totalFailed: number; failures: unknown[] }>('/prompts/test/run', { method: 'POST' }),
    testResults: (limit?: number) =>
      request<{ results: unknown[]; total: number }>(`/prompts/test/results${limit ? `?limit=${limit}` : ''}`),
    testSuites: () => request<{ suites: { id: string; name: string; testCount: number; tags: string[] }[]; total: number }>('/prompts/test/suites'),
    runEdgeCases: () => request<{ aggregateScore: number; failures: unknown[] }>('/prompts/test/run/edge-cases', { method: 'POST' }),
    runRegressionGate: () => request<{ aggregateScore: number; failures: unknown[] }>('/prompts/test/run/regression-gate', { method: 'POST' }),
    resetStore: () => request<{ ok: boolean; message: string }>('/prompts/store/reset', { method: 'POST' }),
    summary: () => request<{
      engine: string; cacheSize: number; promptFiles: number;
      cachedAssemblies: number; versionHistory: number; testResults: number;
      lastTestScore: number | null; lastTestTime: string | null;
      regressionDetected: boolean;
      config: { defaultBase: string; defaultSafety: string; enabled: boolean; maxTokens: number; hardCeiling: number };
    }>('/prompts/summary'),
    resolveContext: (agentId: string) =>
      request<{ context: Record<string, unknown> }>(`/prompts/resolve/${agentId}`),
  },
  sandbox: {
    list: (params?: { agentId?: string; status?: string }) => {
      const p = new URLSearchParams();
      if (params?.agentId) p.set('agentId', params.agentId);
      if (params?.status) p.set('status', params.status);
      return request<{ experiments: import('../../server/sandbox/types').Experiment[]; total: number }>(`/sandbox${p.toString() ? `?${p}` : ''}`);
    },
    get: (id: string) => request<import('../../server/sandbox/types').Experiment>(`/sandbox/${id}`),
    create: (data: import('../../server/sandbox/types').CreateExperiment) =>
      request<{ experiment: import('../../server/sandbox/types').Experiment }>('/sandbox', { method: 'POST', body: JSON.stringify(data) }),
    fullPipeline: (data: import('../../server/sandbox/types').CreateExperiment) =>
      request<{ experiment?: import('../../server/sandbox/types').Experiment; errors: string[]; warnings: string[] }>('/sandbox/full-pipeline', { method: 'POST', body: JSON.stringify(data) }),
    runSandbox: (id: string) =>
      request<{ experiment: import('../../server/sandbox/types').Experiment }>(`/sandbox/${id}/run-sandbox`, { method: 'POST' }),
    validateSafety: (id: string) =>
      request<{ experiment: import('../../server/sandbox/types').Experiment }>(`/sandbox/${id}/validate-safety`, { method: 'POST' }),
    validateCost: (id: string) =>
      request<{ experiment: import('../../server/sandbox/types').Experiment }>(`/sandbox/${id}/validate-cost`, { method: 'POST' }),
    approve: (id: string, approvedBy?: string) =>
      request<{ experiment: import('../../server/sandbox/types').Experiment }>(`/sandbox/${id}/approve`, { method: 'POST', body: JSON.stringify({ approvedBy }) }),
    reject: (id: string, reason: string) =>
      request<{ experiment: import('../../server/sandbox/types').Experiment }>(`/sandbox/${id}/reject`, { method: 'POST', body: JSON.stringify({ reason }) }),
    cancel: (id: string) =>
      request<{ experiment: import('../../server/sandbox/types').Experiment }>(`/sandbox/${id}/cancel`, { method: 'POST' }),
    summary: () => request<import('../../server/sandbox/types').SandboxSummary>('/sandbox/summary'),
    config: () => request<import('../../server/sandbox/types').SandboxConfig>('/sandbox/config'),
    updateConfig: (data: Partial<import('../../server/sandbox/types').SandboxConfig>) =>
      request<import('../../server/sandbox/types').SandboxConfig>('/sandbox/config', { method: 'PUT', body: JSON.stringify(data) }),
    agents: () => request<{ agents: import('../../server/sandbox/types').SandboxAgentState[]; total: number }>('/sandbox/agents'),
    getAgent: (agentId: string) => request<import('../../server/sandbox/types').SandboxAgentState>(`/sandbox/agents/${agentId}`),
    observations: (params?: { agentId?: string; limit?: number }) => {
      const p = new URLSearchParams();
      if (params?.agentId) p.set('agentId', params.agentId);
      if (params?.limit) p.set('limit', String(params.limit));
      return request<{ observations: import('../../server/sandbox/types').Observation[]; total: number }>(`/sandbox/observations${p.toString() ? `?${p}` : ''}`);
    },
    recordObservation: (data: import('../../server/sandbox/types').PublishObservation) =>
      request<{ observation: import('../../server/sandbox/types').Observation }>('/sandbox/observations', { method: 'POST', body: JSON.stringify(data) }),
    observationStats: () => request<{ total: number; byAgent: Record<string, number>; oldest: string; newest: string }>('/sandbox/observations/stats'),
    scheduledChecks: () => request<{ zombies: number; stale: number; audits: string[]; collisions: string[] }>('/sandbox/scheduled-checks', { method: 'POST' }),
    reset: () => request<{ status: string }>('/sandbox/reset', { method: 'POST' }),
    health: () => request<{ status: string; experiments: number; activeSimulations: number; agentsTracked: number }>('/sandbox/health'),
  },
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
    backupRun: () => request<{ ok: boolean; path?: string; size?: number; hash?: string }>('/config/backup/run', { method: 'POST' }),
    backupList: () => request<{ backups: { name: string; size: string; date: string; hash: string }[] }>('/config/backup/list'),
    backupVerify: (name: string) =>
      request<{ ok: boolean; error?: string; details?: Record<string, unknown> }>(`/config/backup/verify/${encodeURIComponent(name)}`, { method: 'POST' }),
    backupRestore: (name: string) =>
      request<{ ok: boolean; error?: string; path?: string }>(`/config/backup/restore/${encodeURIComponent(name)}`, { method: 'POST' }),
    backupCleanup: () => request<{ ok: boolean; deleted: number }>('/config/backup/cleanup', { method: 'POST' }),
    backupHealth: () => request<{
      healthy: boolean; totalBackups: number; lastBackup: string | null;
      totalSize: string; encrypted: boolean; offsiteConfigured: boolean;
      schedule: { enabled: boolean; intervalHours: number; retentionCount: number; lastRun: string | null; nextRun: string | null };
    }>('/config/backup/health'),
    backupSchedule: () => request<{ enabled: boolean; intervalHours: number; retentionCount: number; lastRun: string | null; nextRun: string | null }>('/config/backup/schedule'),
    backupSaveSchedule: (data: { enabled: boolean; intervalHours: number; retentionCount: number }) =>
      request<{ ok: boolean; schedule: { enabled: boolean; intervalHours: number; retentionCount: number; lastRun: string | null; nextRun: string | null } }>('/config/backup/schedule', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    backupStorage: () => request<{ provider: string; bucket: string; endpoint: string; configured: boolean }>('/config/backup/storage'),
    backupSaveStorage: (data: { provider: string; bucket: string; endpoint: string; accessKeyId: string; secretAccessKey: string }) =>
      request<{ ok: boolean; provider: string; bucket: string }>('/config/backup/storage', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    backupUploadOffsite: (name: string) =>
      request<{ ok: boolean; error?: string; provider?: string }>(`/config/backup/offsite/upload/${encodeURIComponent(name)}`, { method: 'POST' }),
    backupDownload: async (name: string) => {
      const res = await fetch(`${BASE}/config/backup/download/${encodeURIComponent(name)}`, {
        headers: { ...getAuthHeaders() },
      });
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
    },
    backupRestoreWithReplay: (name: string) =>
      request<{ ok: boolean; message: string; filesRestored: number; replayedEntries: number; errors: string[] }>(`/config/backup/restore-with-replay/${encodeURIComponent(name)}`, { method: 'POST' }),
    backupJournal: () => request<{ ok: boolean; totalEntries: number; oldestEntry: string | null; newestEntry: string | null }>('/config/backup/journal'),
  },
  sops: {
    list: (departmentId?: string) =>
      request<import('../../server/sop/types').Sop[]>(`/sops${departmentId ? `?departmentId=${departmentId}` : ''}`),
    get: (id: string) => request<import('../../server/sop/types').Sop>(`/sops/${id}`),
    create: (data: Record<string, unknown>) =>
      request<import('../../server/sop/types').Sop>('/sops', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: Record<string, unknown>) =>
      request<import('../../server/sop/types').Sop>(`/sops/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => request<{ success: boolean }>(`/sops/${id}`, { method: 'DELETE' }),
    run: (id: string) => request<import('../../server/sop/types').SopExecution>(`/sops/${id}/run`, { method: 'POST' }),
    runAll: () => request<{ executed: number; results: import('../../server/sop/types').SopExecution[] }>('/sops/run-all', { method: 'POST' }),
    executions: (sopId?: string) =>
      request<import('../../server/sop/types').SopExecution[]>(`/sops/executions${sopId ? `?sopId=${sopId}` : ''}`),
    getExecution: (id: string) => request<import('../../server/sop/types').SopExecution>(`/sops/executions/${id}`),
    reset: () => request<{ success: boolean }>('/sops/reset', { method: 'POST' }),
  },
  governance: {
    matrix: () => request<{
      matrix: Record<string, Record<string, string>>;
      defaults: Record<string, Record<string, string>>;
      roles: string[];
      actions: string[];
    }>('/governance/matrix'),
    setPermission: (role: string, action: string, level: string | null) =>
      request<{ success: boolean }>(`/governance/matrix/${role}/${action}`, {
        method: 'PUT', body: JSON.stringify({ level }),
      }),
    resetMatrix: () => request<{ success: boolean }>('/governance/matrix/reset', { method: 'POST' }),
    budgets: () => request<{ budgets: Record<string, unknown> }>('/governance/budgets'),
    getBudget: (agentId: string) => request<Record<string, unknown>>(`/governance/budgets/${agentId}`),
    setBudget: (agentId: string, data: Record<string, unknown>) =>
      request<Record<string, unknown>>(`/governance/budgets/${agentId}`, {
        method: 'PUT', body: JSON.stringify(data),
      }),
    resetBudgets: () => request<{ success: boolean }>('/governance/budgets/reset', { method: 'POST' }),
    audit: (action?: string, result?: string, limit?: number) => {
      const params = new URLSearchParams();
      if (action) params.set('action', action);
      if (result) params.set('result', result);
      if (limit) params.set('limit', String(limit));
      return request<{ entries: unknown[] }>(`/governance/audit?${params}`);
    },
    clearAudit: () => request<{ success: boolean }>('/governance/audit', { method: 'DELETE' }),
    enforce: (data: Record<string, unknown>) =>
      request<{ allowed: boolean; reason: string; escalated: boolean }>('/governance/enforce', {
        method: 'POST', body: JSON.stringify(data),
      }),
    health: () => request<Record<string, unknown>>('/governance/health'),
  },
  priority: {
    resolve: (data: Record<string, unknown>) =>
      request<Record<string, unknown>>('/priority/resolve', { method: 'POST', body: JSON.stringify(data) }),
    override: (data: Record<string, unknown>) =>
      request<Record<string, unknown>>('/priority/override', { method: 'POST', body: JSON.stringify(data) }),
    undo: (id: string) => request<{ success: boolean; reason: string }>(`/priority/undo/${id}`, { method: 'POST' }),
    list: (status?: string) => request<unknown[]>(`/priority${status ? `?status=${status}` : ''}`),
    get: (id: string) => request<Record<string, unknown>>(`/priority/${id}`),
    stats: () => request<Record<string, unknown>>('/priority/stats'),
    overrides: (limit?: number) => request<{ overrides: unknown[] }>(`/priority/overrides${limit ? `?limit=${limit}` : ''}`),
    levels: () => request<Record<string, unknown>>('/priority/levels'),
  },
  dashboard: {
    getSummary: () => request<import('../../server/dashboard/types').DashboardSummary>('/dashboard/summary'),
    getHistory: (limit?: number) =>
      request<{ history: import('../../server/dashboard/types').DashboardSummary[]; count: number }>(
        `/dashboard/history${limit ? `?limit=${limit}` : ''}`
      ),
  },
  connections: {
    list: () => request<{
      connections: { type: string; configured: boolean; status: string; error?: string; displayName?: string }[];
      meta: Record<string, unknown>;
      total: number;
    }>('/connections'),
    get: (type: string) => request<Record<string, unknown>>(`/connections/${type}`),
    save: (type: string, config: Record<string, unknown>) =>
      request<{ ok: boolean; status: string; error?: string }>(`/connections/${type}`, {
        method: 'POST', body: JSON.stringify(config),
      }),
    remove: (type: string) => request<{ ok: boolean }>(`/connections/${type}`, { method: 'DELETE' }),
    health: () => request<{
      total: number; configured: number; synced: number; errored: number;
      results: { type: string; configured: boolean; status: string }[];
      scheduler: { status: string; uptime: number; lastCycleMs: number | null; cycleCount: number };
    }>('/connections/health'),
    poll: () => request<{ ok: boolean; started: boolean }>('/connections/poll', { method: 'POST' }),
    getResult: (type: string) => request<Record<string, unknown>>(`/connections/results/${type}`),
    stats: () => request<Record<string, unknown>>('/connections/stats'),
    integrity: () => request<{ ok: boolean; checked: number; failed: string[]; errors: string[] }>('/connections/integrity'),
    oplog: () => request<{ ops: { ts: string; op: string; type: string; ok: boolean; error?: string }[] }>('/connections/oplog'),
    retry: (type: string) => request<{ ok: boolean; message: string; type: string; status?: string }>(`/connections/${type}/retry`, { method: 'POST' }),
  },
  policy: {
    list: (category?: string) => request<{ policies: import('../../server/policy/types').Policy[]; total: number }>(`/policy${category ? `?category=${category}` : ''}`),
    get: (id: string) => request<import('../../server/policy/types').Policy>(`/policy/${id}`),
    create: (data: import('../../server/policy/types').CreatePolicy) =>
      request<import('../../server/policy/types').Policy>('/policy', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: Partial<import('../../server/policy/types').Policy>) =>
      request<import('../../server/policy/types').Policy>(`/policy/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    toggle: (id: string, enabled: boolean) =>
      request<import('../../server/policy/types').Policy>(`/policy/${id}/toggle`, { method: 'POST', body: JSON.stringify({ enabled }) }),
    delete: (id: string) => request<{ success: boolean }>(`/policy/${id}`, { method: 'DELETE' }),
    evaluate: (data: import('../../server/policy/types').PolicyEvaluationRequest) =>
      request<import('../../server/policy/types').PolicyEvaluation>('/policy/evaluate', { method: 'POST', body: JSON.stringify(data) }),
    violations: (params?: { agentId?: string; policyId?: string; category?: string; severity?: string; limit?: number }) => {
      const p = new URLSearchParams();
      if (params?.agentId) p.set('agentId', params.agentId);
      if (params?.policyId) p.set('policyId', params.policyId);
      if (params?.category) p.set('category', params.category);
      if (params?.severity) p.set('severity', params.severity);
      if (params?.limit) p.set('limit', String(params.limit));
      return request<{ violations: import('../../server/policy/types').PolicyViolation[]; total: number }>(`/policy/violations?${p}`);
    },
    stats: () => request<Record<string, unknown>>('/policy/stats'),
    categories: () => request<{ categories: import('../../server/policy/types').PolicyCategoryInfo[] }>('/policy/categories'),
    seed: () => request<{ seeded: number; message: string }>('/policy/seed', { method: 'POST' }),
    reset: () => request<{ success: boolean; message: string }>('/policy/reset', { method: 'POST' }),
    clearViolations: () => request<{ success: boolean }>('/policy/violations', { method: 'DELETE' }),
    health: () => request<{ status: string; policyCount: number; enabledCount: number; violationCount: number }>('/policy/health'),
  },
  approvalSystem: {
    queue: (params?: { status?: string; level?: string; category?: string; risk?: string }) => {
      const p = new URLSearchParams();
      if (params?.status) p.set('status', params.status);
      if (params?.level) p.set('level', params.level);
      if (params?.category) p.set('category', params.category);
      if (params?.risk) p.set('risk', params.risk);
      return request<{ approvals: import('../../server/approval/types').ApprovalRequest[]; total: number; filtered: number; urgentCount: number }>(`/approval-system/queue?${p}`);
    },
    history: (limit?: number) =>
      request<{ history: import('../../server/approval/types').ApprovalRequest[] }>(`/approval-system/history${limit ? `?limit=${limit}` : ''}`),
    activity: (limit?: number) =>
      request<{ activity: import('../../server/approval/types').ApprovalRequest[] }>(`/approval-system/activity${limit ? `?limit=${limit}` : ''}`),
    get: (id: string) => request<import('../../server/approval/types').ApprovalRequest>(`/approval-system/${id}`),
    classify: (data: import('../../server/approval/types').ClassificationRequest) =>
      request<import('../../server/approval/engine').EngineResult>('/approval-system/classify', { method: 'POST', body: JSON.stringify(data) }),
    approve: (id: string, founderNote?: string) =>
      request<{ success: boolean; message: string; undoWindowMs: number }>(`/approval-system/${id}/approve`, { method: 'POST', body: JSON.stringify({ founderNote }) }),
    reject: (id: string, founderNote?: string) =>
      request<{ success: boolean; message: string; undoWindowMs: number }>(`/approval-system/${id}/reject`, { method: 'POST', body: JSON.stringify({ founderNote }) }),
    undo: (id: string) =>
      request<{ success: boolean; message: string }>(`/approval-system/${id}/undo`, { method: 'POST' }),
    cancel: (id: string) =>
      request<{ success: boolean }>(`/approval-system/${id}`, { method: 'DELETE' }),
    stats: () => request<Record<string, unknown>>('/approval-system/stats'),
    training: (limit?: number) =>
      request<{ examples: unknown[] }>(`/approval-system/training${limit ? `?limit=${limit}` : ''}`),
  },
  tasks: {
    list: (params?: {
      status?: string; priority?: string; source?: string; assignedTo?: string;
      projectId?: string; tag?: string; search?: string; overdue?: boolean;
      needsApproval?: boolean; includeDeleted?: boolean; sortBy?: string;
      sortOrder?: string; limit?: number; offset?: number;
    }) => {
      const p = new URLSearchParams();
      if (params?.status) p.set('status', params.status);
      if (params?.priority) p.set('priority', params.priority);
      if (params?.source) p.set('source', params.source);
      if (params?.assignedTo) p.set('assignedTo', params.assignedTo);
      if (params?.projectId) p.set('projectId', params.projectId);
      if (params?.tag) p.set('tag', params.tag);
      if (params?.search) p.set('search', params.search);
      if (params?.overdue) p.set('overdue', 'true');
      if (params?.needsApproval) p.set('needsApproval', 'true');
      if (params?.includeDeleted) p.set('includeDeleted', 'true');
      if (params?.sortBy) p.set('sortBy', params.sortBy);
      if (params?.sortOrder) p.set('sortOrder', params.sortOrder);
      if (params?.limit) p.set('limit', String(params.limit));
      if (params?.offset) p.set('offset', String(params.offset));
      return request<{ tasks: import('../../server/tasks/types').Task[]; total: number }>(`/tasks${p.toString() ? `?${p}` : ''}`);
    },
    get: (id: string) => request<import('../../server/tasks/types').Task>(`/tasks/${id}`),
    create: (data: import('../../server/tasks/types').CreateTask) =>
      request<import('../../server/tasks/types').Task>('/tasks', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: import('../../server/tasks/types').UpdateTask) =>
      request<import('../../server/tasks/types').Task>(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    delete: (id: string) => request<{ success: boolean }>(`/tasks/${id}`, { method: 'DELETE' }),
    stats: () => request<import('../../server/tasks/types').TaskStats>('/tasks/stats'),
    approve: (taskIds: string[]) =>
      request<{ approved: number; tasks: import('../../server/tasks/types').Task[] }>('/tasks/approve', { method: 'POST', body: JSON.stringify({ taskIds }) }),
    assign: (id: string, assignee: string) =>
      request<import('../../server/tasks/types').Task>(`/tasks/assign/${id}`, { method: 'POST', body: JSON.stringify({ assignee }) }),
    reorder: (id: string, priority: string) =>
      request<import('../../server/tasks/types').Task>(`/tasks/reorder/${id}`, { method: 'POST', body: JSON.stringify({ priority }) }),
    generate: (source: string, context: string, instructions?: string) =>
      request<{ count: number; tasks: import('../../server/tasks/types').Task[] }>('/tasks/generate', { method: 'POST', body: JSON.stringify({ source, context, instructions }) }),
    archive: () => request<{ archived: number }>('/tasks/archive', { method: 'POST' }),
    prune: () => request<{ pruned: number }>('/tasks/prune', { method: 'POST' }),
  },
  events: {
    publish: (data: Record<string, unknown>) =>
      request<Record<string, unknown>>('/events/publish', { method: 'POST', body: JSON.stringify(data) }),
    list: (params?: { type?: string; source?: string; limit?: number }) => {
      const p = new URLSearchParams();
      if (params?.type) p.set('type', params.type);
      if (params?.source) p.set('source', params.source);
      if (params?.limit) p.set('limit', String(params.limit));
      return request<{ events: unknown[] }>(`/events/events?${p}`);
    },
    get: (id: string) => request<Record<string, unknown>>(`/events/events/${id}`),
    subscriptions: () => request<{ subscriptions: unknown[] }>('/events/subscriptions'),
    subscribe: (pattern: string, label: string) =>
      request<{ id: string }>('/events/subscribe', { method: 'POST', body: JSON.stringify({ pattern, label }) }),
    unsubscribe: (id: string) =>
      request<{ success: boolean }>(`/events/subscribe/${id}`, { method: 'DELETE' }),
    dlq: (limit?: number) =>
      request<{ entries: unknown[]; count: number }>(`/events/dlq${limit ? `?limit=${limit}` : ''}`),
    retryDlq: (id: string) =>
      request<{ success: boolean }>(`/events/dlq/retry/${id}`, { method: 'POST' }),
    clearDlq: () => request<{ success: boolean }>('/events/dlq/clear', { method: 'POST' }),
    replay: () => request<{ replayed: number; failed: number }>('/events/replay', { method: 'POST' }),
    stats: () => request<Record<string, unknown>>('/events/stats'),
    health: () => request<Record<string, unknown>>('/events/health'),
  },
  growth: {
    state: () => request<import('../../server/growth/types').GrowthState>('/growth'),
    nextAction: () => request<{ action: string }>('/growth/next-action'),
    updateConfig: (config: import('../../server/growth/types').GrowthConfig) =>
      request<import('../../server/growth/types').GrowthState>('/growth/config', { method: 'PUT', body: JSON.stringify(config) }),
    snapshot: (data: { arr: number; mrr: number; growthRate: number; retention: number; grossMargin: number; concentration: number }) =>
      request<import('../../server/growth/types').ValuationSnapshot>('/growth/snapshot', { method: 'POST', body: JSON.stringify(data) }),
    addStrategy: (data: import('../../server/growth/types').GrowthStrategy) =>
      request<import('../../server/growth/types').GrowthState>('/growth/strategies', { method: 'POST', body: JSON.stringify(data) }),
    updateStrategy: (id: string, data: Partial<import('../../server/growth/types').GrowthStrategy>) =>
      request<import('../../server/growth/types').GrowthState>(`/growth/strategies/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    updateMilestone: (id: string, data: Partial<import('../../server/growth/types').Milestone>) =>
      request<import('../../server/growth/types').GrowthState>(`/growth/milestones/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  },
  psyche: {
    state: () => request<import('../../server/psyche/types').PsycheState>('/psyche'),
    updateConfig: (config: import('../../server/psyche/types').PsycheConfig) =>
      request<import('../../server/psyche/types').PsycheState>('/psyche/config', { method: 'PUT', body: JSON.stringify(config) }),
    brief: (data: { productName: string; targetAudience: string; goal: string; channel: string }) =>
      request<import('../../server/psyche/types').ContentBrief>('/psyche/brief', { method: 'POST', body: JSON.stringify(data) }),
    hooks: (data: { productName?: string; painPoint?: string; channel: string; count?: number }) =>
      request<{ hooks: import('../../server/psyche/types').Hook[]; count: number }>('/psyche/hooks', { method: 'POST', body: JSON.stringify(data) }),
  },
  influencer: {
    state: () => request<import('../../server/influencer/types').InfluencerState>('/influencer'),
    updateConfig: (config: import('../../server/influencer/types').InfluencerConfig) =>
      request<import('../../server/influencer/types').InfluencerState>('/influencer/config', { method: 'PUT', body: JSON.stringify(config) }),
    addInfluencer: (profile: import('../../server/influencer/types').InfluencerProfile) =>
      request<import('../../server/influencer/types').InfluencerState>('/influencer/influencers', { method: 'POST', body: JSON.stringify(profile) }),
    updateInfluencer: (id: string, updates: Partial<import('../../server/influencer/types').InfluencerProfile>) =>
      request<import('../../server/influencer/types').InfluencerState>(`/influencer/influencers/${id}`, { method: 'PUT', body: JSON.stringify(updates) }),
    generate: (data: import('../../server/influencer/types').VideoGenerationRequest) =>
      request<import('../../server/influencer/types').VideoGenerationResult>('/influencer/generate', { method: 'POST', body: JSON.stringify(data) }),
  },
  trust: {
    list: () => request<{ profiles: import('../../server/trust/types').TrustProfile[]; total: number }>('/trust'),
    get: (agentId: string) => request<import('../../server/trust/types').TrustProfile>(`/trust/${agentId}`),
    level: (agentId: string) => request<{ agentId: string; level: string; label: string }>(`/trust/${agentId}/level`),
    stats: () => request<{ totalProfiles: number; byLevel: Record<string, number>; promoted24h: number; demoted24h: number; frozenCount: number }>('/trust/stats'),
    events: (params?: { agentId?: string; limit?: number }) => {
      const p = new URLSearchParams();
      if (params?.agentId) p.set('agentId', params.agentId);
      if (params?.limit) p.set('limit', String(params.limit));
      return request<{ events: import('../../server/trust/types').LevelChangeEvent[] }>(`/trust/events?${p}`);
    },
    promote: (agentId: string) =>
      request<{ success: boolean; from: string; to: string | null; reason: string }>(`/trust/${agentId}/promote`, { method: 'POST' }),
    demote: (agentId: string) =>
      request<{ success: boolean; from: string; to: string | null; reason: string }>(`/trust/${agentId}/demote`, { method: 'POST' }),
    config: (agentId: string, data: { maxLevel?: string | null; minLevel?: string | null; frozen?: boolean }) =>
      request<import('../../server/trust/types').TrustProfile>(`/trust/${agentId}/config`, { method: 'PUT', body: JSON.stringify(data) }),
    checkPromotion: (agentId: string) =>
      request<{ promoted: boolean; from: string; to: string | null; reason: string }>(`/trust/${agentId}/check-promotion`, { method: 'POST' }),
    runChecks: () => request<{ checked: number; promoted: number; demoted: number }>('/trust/run-checks', { method: 'POST' }),
    seed: () => request<{ seeded: number; message: string }>('/trust/seed', { method: 'POST' }),
    recordAction: (data: { agentId: string; actionType: string; approved?: boolean; details?: string }) =>
      request<{ success: boolean }>(`/trust/${data.agentId}/record-action`, { method: 'POST', body: JSON.stringify(data) }),
    health: () => request<{ status: string; profileCount: number }>('/trust/health'),
  },
  accountability: {
    list: () => request<{ profiles: import('../../server/accountability/types').AccountabilityProfile[]; total: number }>('/accountability'),
    get: (agentId: string) => request<{ profile: import('../../server/accountability/types').AccountabilityProfile | null; snapshot: import('../../server/accountability/types').ScoreSnapshot | null }>(`/accountability/${agentId}`),
    summary: () => request<{
      total: number;
      averageScore: number;
      byThreshold: Record<string, number>;
      eliteCount: number;
      lockedCount: number;
      warningCount: number;
      topAgents: { agentId: string; agentName: string; score: number }[];
      bottomAgents: { agentId: string; agentName: string; score: number }[];
    }>('/accountability/summary'),
    history: (agentId: string, limit?: number) =>
      request<{ agentId: string; agentName: string; history: import('../../server/accountability/types').ScoreSnapshot[]; total: number }>(
        `/accountability/${agentId}/history${limit ? `?limit=${limit}` : ''}`
      ),
    config: () => request<Record<string, unknown>>('/accountability/config'),
    updateConfig: (data: Record<string, unknown>) =>
      request<Record<string, unknown>>('/accountability/config', { method: 'PUT', body: JSON.stringify(data) }),
    recordEvent: (data: { agentId: string; eventType: string; value?: number; severity?: string; details?: string }) =>
      request<{ success: boolean; snapshot: import('../../server/accountability/types').ScoreSnapshot | null }>('/accountability/record-event', { method: 'POST', body: JSON.stringify(data) }),
    calculate: (agentId: string) =>
      request<{ success: boolean; snapshot: import('../../server/accountability/types').ScoreSnapshot | null }>(`/accountability/calculate/${agentId}`, { method: 'POST' }),
    calculateAll: () => request<{ calculated: number; errors: number }>('/accountability/calculate-all', { method: 'POST' }),
    seed: () => request<{ seeded: number; message: string }>('/accountability/seed', { method: 'POST' }),
    schedulerStart: () => request<{ success: boolean; message: string }>('/accountability/scheduler/start', { method: 'POST' }),
    schedulerStop: () => request<{ success: boolean; message: string }>('/accountability/scheduler/stop', { method: 'POST' }),
    schedulerRunNow: () => request<{ calculated: number; errors: number }>('/accountability/scheduler/run-now', { method: 'POST' }),
    health: () => request<{ status: string; profileCount: number; schedulerRunning: boolean }>('/accountability/health'),
    warnings: () => request<{
      totalActive: number;
      byType: Record<string, number>;
      bySeverity: Record<string, number>;
      warnings: import('../../server/accountability/types').ScenarioWarning[];
      frozenCount: number;
      zombieCount: number;
    }>('/accountability/warnings'),
    agentWarnings: (agentId: string) =>
      request<{ agentId: string; agentName: string; warnings: import('../../server/accountability/types').ScenarioWarning[] }>(`/accountability/warnings/${agentId}`),
    collisions: () => request<{ collisions: import('../../server/accountability/types').ScenarioWarning[]; total: number }>('/accountability/collisions'),
    freezeStatus: () => request<{ frozen: { agentId: string; agentName: string; frozen: boolean }[]; total: number; paused: boolean }>('/accountability/freeze'),
    freezeAgent: (agentId: string) =>
      request<{ success: boolean; agentId: string; frozen: boolean }>(`/accountability/freeze/${agentId}`, { method: 'POST' }),
    unfreezeAgent: (agentId: string) =>
      request<{ success: boolean; agentId: string; frozen: boolean }>(`/accountability/unfreeze/${agentId}`, { method: 'POST' }),
    schedulerPause: () => request<{ success: boolean; paused: boolean }>('/accountability/scheduler/pause', { method: 'POST' }),
    schedulerUnpause: () => request<{ success: boolean; paused: boolean }>('/accountability/scheduler/unpause', { method: 'POST' }),
  },
  cost: {
    routes: () => request<Record<string, string[]>>('/ai-cost/routes'),
    setRoutes: (data: { taskType?: string; models?: string[]; model?: string }) =>
      request<{ status: string }>('/ai-cost/routes', { method: 'POST', body: JSON.stringify(data) }),
    resetRoutes: () => request<{ status: string }>('/ai-cost/routes/reset', { method: 'POST' }),
    providers: () => request<{ name: string; baseUrl: string; pricing?: { input: number; output: number } }[]>('/ai-cost/providers'),
    addProvider: (data: { name: string; baseUrl: string; apiKey: string; pricing?: { input: number; output: number }; modelPrefix?: string }) =>
      request<{ status: string }>('/ai-cost/providers', { method: 'POST', body: JSON.stringify(data) }),
    removeProvider: (name: string) =>
      request<{ status: string }>(`/ai-cost/providers/${name}`, { method: 'DELETE' }),
    testProvider: (data: { name: string; baseUrl: string; apiKey: string; model?: string }) =>
      request<{ success: boolean; response?: string; error?: string }>('/ai-cost/providers/test', { method: 'POST', body: JSON.stringify(data) }),
    agentModels: () => request<Record<string, string>>('/ai-cost/agent-models'),
    setAgentModel: (agentId: string, model: string | null) =>
      request<{ agentId: string; model: string | null }>(`/ai-cost/agent-models/${agentId}`, { method: 'POST', body: JSON.stringify({ model }) }),
    resetAgentModel: (agentId: string) =>
      request<{ agentId: string; status: string }>(`/ai-cost/agent-models/${agentId}`, { method: 'DELETE' }),
  },
  hallucination: {
    health: () => request<{ ok: boolean; enabled: boolean; totalChecks: number; avgConfidence: number; blockedCount: number; passedCount: number; flaggedCount: number; lastChecked: string; feedbackEntries: number; status: string }>('/hallucination/health'),
    list: (params?: { limit?: number; offset?: number }) => {
      const p = new URLSearchParams();
      if (params?.limit) p.set('limit', String(params.limit));
      if (params?.offset) p.set('offset', String(params.offset));
      return request<{ results: import('../../server/hallucination/types').HallucinationResult[]; total: number }>(`/hallucination${p.toString() ? `?${p}` : ''}`);
    },
    summary: () => request<{
      totalChecks: number; avgConfidence: number; totalPassed: number; totalPassedWithWarning: number;
      totalFlagged: number; totalBlocked: number; blockRate: number; warningRate: number; avgDurationMs: number;
      byRiskLevel: Record<string, number>; byAgent: Record<string, { checks: number; blocked: number; avgConfidence: number }>;
      lastChecked: string; autoTuneEnabled: boolean; thresholds: Record<string, number>; enabled: boolean;
    }>('/hallucination/summary'),
    stats: () => request<import('../../server/hallucination/types').HallucinationStats>('/hallucination/stats'),
    config: () => request<Record<string, unknown>>('/hallucination/config'),
    updateConfig: (data: Record<string, unknown>) =>
      request<Record<string, unknown>>('/hallucination/config', { method: 'PUT', body: JSON.stringify(data) }),
    check: (data: { agentId: string; prompt: string; output: string; system?: string; policyCompliance?: number; knowledgeResults?: { sourceId: string; excerpt: string; similarity: number }[]; verifierResults?: { verifierModel: string; supported: boolean; score: number; issues: string[] }[] }) =>
      request<import('../../server/hallucination/types').HallucinationResult>('/hallucination/check', { method: 'POST', body: JSON.stringify(data) }),
    agents: () => request<{ agents: { agentId: string; checks: number; blocked: number; avgConfidence: number; summary: unknown }[]; total: number }>('/hallucination/agents'),
    getAgent: (agentId: string) => request<unknown>(`/hallucination/agents/${agentId}`),
    getAgentResults: (agentId: string, limit?: number) =>
      request<{ agentId: string; results: import('../../server/hallucination/types').HallucinationResult[]; total: number }>(`/hallucination/agents/${agentId}/results${limit ? `?limit=${limit}` : ''}`),
    feedback: (params?: { window?: number }) => {
      const p = new URLSearchParams();
      if (params?.window) p.set('window', String(params.window));
      return request<{ feedback: import('../../server/hallucination/types').FeedbackEntry[]; total: number }>(`/hallucination/feedback${p.toString() ? `?${p}` : ''}`);
    },
    recordFeedback: (data: { resultId: string; systemAction: string; founderAction: string; founderNote?: string }) =>
      request<import('../../server/hallucination/types').FeedbackEntry>('/hallucination/feedback', { method: 'POST', body: JSON.stringify(data) }),
    autoTune: () => request<{ applied: boolean; adjustments: string[] }>('/hallucination/auto-tune', { method: 'POST' }),
    reset: () => request<{ success: boolean }>('/hallucination/reset', { method: 'POST' }),
    labels: () => request<{ intents: Record<string, string>; riskLevels: Record<string, string>; actions: Record<string, string> }>('/hallucination/labels'),
  },
  modelLab: {
    health: () => request<{
      ok: boolean; enabled: boolean; promptsCount: number; scoresCount: number;
      recommendationsPending: number; driftCount: number; lastRun: string | null; runHistory: number;
      running: boolean;
    }>('/lab/health'),
    config: () => request<import('../../server/ai/lab/types').LabConfig>('/lab/config'),
    updateConfig: (data: Partial<import('../../server/ai/lab/types').LabConfig>) =>
      request<import('../../server/ai/lab/types').LabConfig>('/lab/config', { method: 'PUT', body: JSON.stringify(data) }),
    scores: (params?: { model?: string; taskType?: string; limit?: number }) => {
      const p = new URLSearchParams();
      if (params?.model) p.set('model', params.model);
      if (params?.taskType) p.set('taskType', params.taskType);
      if (params?.limit) p.set('limit', String(params.limit));
      return request<{ scores: import('../../server/ai/lab/types').ModelScore[]; total: number }>(`/lab/scores${p.toString() ? `?${p}` : ''}`);
    },
    latestScores: () => request<{ scores: import('../../server/ai/lab/types').ModelScore[]; total: number }>('/lab/scores/latest'),
    leaderboard: (params?: { taskType?: string; limit?: number }) => {
      const p = new URLSearchParams();
      if (params?.taskType) p.set('taskType', params.taskType);
      if (params?.limit) p.set('limit', String(params.limit));
      return request<{ leaderboard: import('../../server/ai/lab/types').ModelScore[]; total: number }>(`/lab/leaderboard${p.toString() ? `?${p}` : ''}`);
    },
    recommendations: (status?: string) =>
      request<{ recommendations: import('../../server/ai/lab/types').Recommendation[]; total: number }>(`/lab/recommendations${status ? `?status=${status}` : ''}`),
    pendingRecs: () => request<{ recommendations: import('../../server/ai/lab/types').Recommendation[]; total: number }>('/lab/recommendations/pending'),
    approveRec: (id: string) =>
      request<import('../../server/ai/lab/types').Recommendation>(`/lab/recommendations/${id}/approve`, { method: 'POST' }),
    rejectRec: (id: string) =>
      request<import('../../server/ai/lab/types').Recommendation>(`/lab/recommendations/${id}/reject`, { method: 'POST' }),
    generateRecs: () => request<{ generated: number; recommendations: import('../../server/ai/lab/types').Recommendation[] }>('/lab/recommendations/generate', { method: 'POST' }),
    drift: (limit?: number) =>
      request<{ reports: import('../../server/ai/lab/types').DriftReport[]; total: number }>(`/lab/drift${limit ? `?limit=${limit}` : ''}`),
    recentDrift: (hours?: number) =>
      request<{ reports: import('../../server/ai/lab/types').DriftReport[]; total: number }>(`/lab/drift/recent${hours ? `?hours=${hours}` : ''}`),
    prompts: (taskType?: string) =>
      request<{ prompts: import('../../server/ai/lab/types').BenchmarkPrompt[]; total: number }>(`/lab/prompts${taskType ? `?taskType=${taskType}` : ''}`),
    seedPrompts: () => request<{ seeded: number; message: string }>('/lab/prompts/seed', { method: 'POST' }),
    freshPrompts: () => request<{ prompts: import('../../server/ai/lab/types').BenchmarkPrompt[]; total: number }>('/lab/prompts/fresh'),
    runs: (limit?: number) =>
      request<{ runs: import('../../server/ai/lab/types').BenchmarkRun[]; total: number }>(`/lab/runs${limit ? `?limit=${limit}` : ''}`),
    runBenchmark: () => request<import('../../server/ai/lab/types').BenchmarkRun>('/lab/run', { method: 'POST' }),
    runAsync: () => request<{ message: string; running: boolean }>('/lab/run/async', { method: 'POST' }),
    status: () => request<{ running: boolean; lastRun: number; msSinceLastRun: number }>('/lab/status'),
    weights: () => request<Record<string, number>>('/lab/weights'),
    summary: () => request<{
      promptsCount: number; scoresCount: number; modelsTracked: number;
      recommendationsPending: number; drift24hCount: number; driftCritical24h: number;
      byTaskType: Record<string, { total: number; avgScore: number; topModel: string; topScore: number }>;
      lastRun: import('../../server/ai/lab/types').BenchmarkRun | null;
      running: boolean; enabled: boolean;
    }>('/lab/summary'),
  },
  knowledge: {
    list: () => request<{ entries: import('../../server/knowledge/types').KnowledgeEntry[]; total: number }>('/knowledge'),
    get: (id: string) => request<import('../../server/knowledge/types').KnowledgeEntry>(`/knowledge/${id}`),
    stats: () => request<Record<string, unknown>>('/knowledge/stats'),
    config: () => request<Record<string, unknown>>('/knowledge/config'),
    updateConfig: (data: Record<string, unknown>) =>
      request<Record<string, unknown>>('/knowledge/config', { method: 'PUT', body: JSON.stringify(data) }),
    categories: () => request<{ categories: Record<string, number>; labels: Record<string, string> }>('/knowledge/categories'),
    search: (data: { query: string; category?: string; tags?: string[]; minConfidence?: number; maxResults?: number; agentTrustLevel?: number }) =>
      request<{ results: import('../../server/knowledge/types').KnowledgeResult[]; totalResults: number; searchMethod: string; queryTimeMs: number }>('/knowledge/search', { method: 'POST', body: JSON.stringify(data) }),
    write: (data: { title: string; content: string; category: string; sourceAgent: string; sourceAgentTrustLevel: number; sourceAgentScore: number; tags: string[]; accessLevel: string }) =>
      request<{ accepted: boolean; entry?: import('../../server/knowledge/types').KnowledgeEntry; reason?: string }>('/knowledge/write', { method: 'POST', body: JSON.stringify(data) }),
    recordGap: (topic: string, agentId?: string) =>
      request<{ success: boolean }>('/knowledge/record-gap', { method: 'POST', body: JSON.stringify({ topic, agentId }) }),
    seed: () => request<{ seeded: number; message: string }>('/knowledge/seed', { method: 'POST' }),
    decay: () => request<{ decayed: number; message: string }>('/knowledge/decay', { method: 'POST' }),
    health: () => request<Record<string, unknown>>('/knowledge/health'),
  },
  memory: {
    health: () => request<{
      status: string; issues: string[];
      working: { entries: number; oldest: string | null; sizeBytes: number };
      episodic: { entries: number; sizeBytes: number; oldest: string | null };
      semantic: { facts: number; conflicts: number };
      consolidationStatus: string;
      writesLastMinute: number;
    }>('/memory/health'),
    write: (data: {
      agentId: string; department: string; trigger: string; action: string; outcome: string;
      outcomeDescription?: string; customerId?: string; taskId?: string;
      trustLevel?: string; tokens?: number; hallucinationRisk?: number;
    }) => request<{ written: boolean; tier: string; episodeId?: string; sessionId?: string; message: string }>(
      '/memory/write', { method: 'POST', body: JSON.stringify(data) }
    ),
    query: (data: { agentId: string; query: string; limit?: number; department?: string; crossDept?: boolean }) =>
      request<import('../../server/memory/types').MemoryQueryResult>('/memory/query', { method: 'POST', body: JSON.stringify(data) }),
    stats: () => request<Record<string, unknown>>('/memory/stats'),
    episodes: (agentId: string, limit?: number) =>
      request<{ agentId: string; episodes: import('../../server/memory/types').EpisodicEntry[]; count: number }>(`/memory/episodic/${agentId}${limit ? `?limit=${limit}` : ''}`),
    searchFacts: (q: string, department?: string, limit?: number) => {
      const p = new URLSearchParams({ q });
      if (department) p.set('department', department);
      if (limit) p.set('limit', String(limit));
      return request<{ facts: import('../../server/memory/types').SemanticFact[]; count: number }>(`/memory/semantic/search?${p}`);
    },
    contestedFacts: () => request<{ facts: import('../../server/memory/types').SemanticFact[]; count: number }>('/memory/semantic/contested'),
    resolveContest: (winningFactId: string, losingFactId: string) =>
      request<{ success: boolean }>('/memory/semantic/resolve', { method: 'POST', body: JSON.stringify({ winningFactId, losingFactId }) }),
    consolidate: () => request<import('../../server/memory/types').ConsolidationStats>('/memory/consolidate', { method: 'POST' }),
    consolidationStatus: () => request<{ lastRun: string | null; status: string; consecutiveFailures: number }>('/memory/consolidation/status'),
  },
  observability: {
    health: () => request<{
      status: string; uptime: string;
      subsystems: Record<string, { status: string; latencyMs: number; reason?: string }>;
      totalLatencyMs: number; lastFullCheck: string;
      logs: { totalEntries: number; fileSizeBytes: number };
      alerts: { total: number; active: number; critical: number; warning: number; info: number };
      metrics: { totalRequests: number; totalErrors: number; overallErrorRate: number; subsystems: number };
    }>('/observability/health'),
    subsystemHealth: (name: string) =>
      request<{ subsystem: string; status: string; latencyMs: number; reason?: string }>(`/observability/health/${name}`),
    logs: (params?: { level?: string; module?: string; limit?: number; offset?: number }) => {
      const p = new URLSearchParams();
      if (params?.level) p.set('level', params.level);
      if (params?.module) p.set('module', params.module);
      if (params?.limit) p.set('limit', String(params.limit));
      if (params?.offset) p.set('offset', String(params.offset));
      return request<{ logs: any[]; count: number; totalAvailable: number; level: string; module: string | null }>(`/observability/logs${p.toString() ? `?${p}` : ''}`);
    },
    costs: (agentId?: string, limit?: number) => {
      const p = new URLSearchParams();
      if (agentId) p.set('agentId', agentId);
      if (limit) p.set('limit', String(limit));
      return request<{ costs: any[]; count: number; agentId: string | null }>(`/observability/costs${p.toString() ? `?${p}` : ''}`);
    },
    recordCost: (data: { decisionId: string; agentId: string; model: string; tokensIn: number; tokensOut: number; cost: number; traceId?: string }) =>
      request<{ success: boolean; cost: number }>('/observability/costs', { method: 'POST', body: JSON.stringify(data) }),
    metrics: (subsystem?: string) => {
      const p = subsystem ? `?subsystem=${subsystem}` : '';
      return request<{ metrics: Record<string, unknown>; aggregated: { totalRequests: number; totalErrors: number; overallErrorRate: number; subsystems: number }; subsystemCount: number }>(`/observability/metrics${p}`);
    },
    alerts: (params?: { severity?: string; all?: boolean }) => {
      const p = new URLSearchParams();
      if (params?.severity) p.set('severity', params.severity);
      if (params?.all) p.set('all', 'true');
      return request<{ alerts: any[]; count: number; stats: { total: number; active: number; critical: number; warning: number; info: number }; includeAcknowledged: boolean }>(`/observability/alerts${p.toString() ? `?${p}` : ''}`);
    },
    acknowledgeAlert: (id: string) =>
      request<{ success: boolean; alertId: string }>(`/observability/alerts/${id}/acknowledge`, { method: 'POST' }),
    trace: (traceId: string) =>
      request<any>(`/observability/traces/${traceId}`),
    traces: (params?: { status?: string; serviceName?: string; minDurationMs?: number; limit?: number; offset?: number }) => {
      const p = new URLSearchParams();
      if (params?.status) p.set('status', params.status);
      if (params?.serviceName) p.set('serviceName', params.serviceName);
      if (params?.minDurationMs) p.set('minDurationMs', String(params.minDurationMs));
      if (params?.limit) p.set('limit', String(params.limit));
      if (params?.offset) p.set('offset', String(params.offset));
      return request<{ traces: any[]; total: number }>(`/observability/traces${p.toString() ? `?${p}` : ''}`);
    },
    traceSpans: (params?: { traceId?: string; status?: string; kind?: string; name?: string; minDurationMs?: number; maxDurationMs?: number; limit?: number; offset?: number }) => {
      const p = new URLSearchParams();
      if (params?.traceId) p.set('traceId', params.traceId);
      if (params?.status) p.set('status', params.status);
      if (params?.kind) p.set('kind', params.kind);
      if (params?.name) p.set('name', params.name);
      if (params?.minDurationMs) p.set('minDurationMs', String(params.minDurationMs));
      if (params?.maxDurationMs) p.set('maxDurationMs', String(params.maxDurationMs));
      if (params?.limit) p.set('limit', String(params.limit));
      if (params?.offset) p.set('offset', String(params.offset));
      return request<{ spans: any[]; total: number }>(`/observability/traces/spans${p.toString() ? `?${p}` : ''}`);
    },
    traceConfig: () => request<{ config: any }>('/observability/traces/config'),
    updateTraceConfig: (data: any) =>
      request<{ config: any }>('/observability/traces/config', { method: 'POST', body: JSON.stringify(data) }),
    traceStatus: () => request<{ status: any }>('/observability/traces/status'),
    errorTypes: () => request<{ taxonomy: Record<string, { severity: string; description: string }> }>('/observability/errors/types'),
    classifyError: (data: { error: unknown; module: string; traceId?: string }) =>
      request<{ classified: { type: string; severity: string; message: string; data: Record<string, unknown> } }>('/observability/errors/classify', { method: 'POST', body: JSON.stringify(data) }),
  },
  contract: {
    health: () => request<import('../../server/contract/types').HealthStatus>('/contract/health'),
    list: () => request<{ apps: import('../../server/contract/types').AppRegistration[]; total: number }>('/contract'),
    get: (id: string) => request<import('../../server/contract/types').AppRegistration>(`/contract/${id}`),
    register: (data: import('../../server/contract/types').RegisterAppRequest) =>
      request<import('../../server/contract/types').AppRegistration>('/contract/register', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: Partial<import('../../server/contract/types').AppRegistration>) =>
      request<import('../../server/contract/types').AppRegistration>(`/contract/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) =>
      request<{ success: boolean }>(`/contract/${id}`, { method: 'DELETE' }),
    updateStatus: (id: string, status: import('../../server/contract/types').AppRegistration['status']) =>
      request<import('../../server/contract/types').AppRegistration>(`/contract/${id}/status`, { method: 'PUT', body: JSON.stringify({ status }) }),
    events: (params?: { appId?: string; limit?: number }) => {
      const p = new URLSearchParams();
      if (params?.appId) p.set('appId', params.appId);
      if (params?.limit) p.set('limit', String(params.limit));
      return request<{ events: import('../../server/contract/types').UniversalEvent[]; total: number }>(`/contract/events${p.toString() ? `?${p}` : ''}`);
    },
    getEvents: (appId: string, limit?: number) =>
      request<{ events: import('../../server/contract/types').UniversalEvent[]; total: number }>(`/contract/${appId}/events${limit ? `?limit=${limit}` : ''}`),
    commands: (params?: { appId?: string; limit?: number }) => {
      const p = new URLSearchParams();
      if (params?.appId) p.set('appId', params.appId);
      if (params?.limit) p.set('limit', String(params.limit));
      return request<{ commands: import('../../server/contract/types').Command[] }>(`/contract/commands${p.toString() ? `?${p}` : ''}`);
    },
    getCommands: (appId: string, limit?: number) =>
      request<{ commands: import('../../server/contract/types').Command[] }>(`/contract/${appId}/commands${limit ? `?limit=${limit}` : ''}`),
    dispatchCommand: (appId: string, command: string, params?: Record<string, unknown>) =>
      request<any>(`/contract/${appId}/command`, { method: 'POST', body: JSON.stringify({ command, params }) }),
    dlq: (resolved?: boolean) =>
      request<{ entries: import('../../server/contract/types').DlqEntry[] }>(`/contract/dlq${resolved ? '?resolved=true' : ''}`),
    resolveDlq: (id: string) =>
      request<{ success: boolean }>(`/contract/dlq/${id}/resolve`, { method: 'POST' }),
    retryDlq: (id: string) =>
      request<{ success: boolean; entry: import('../../server/contract/types').DlqEntry }>(`/contract/dlq/${id}/retry`, { method: 'POST' }),
    config: () => request<import('../../server/contract/types').AppContractConfig>('/contract/config'),
    updateConfig: (data: Partial<import('../../server/contract/types').AppContractConfig>) =>
      request<import('../../server/contract/types').AppContractConfig>('/contract/config', { method: 'PUT', body: JSON.stringify(data) }),
  },
  mcp: {
    config: () => request<import('../../server/mcp/types').McpConfig>('/mcp'),
    updateConfig: (data: Partial<import('../../server/mcp/types').McpConfig>) =>
      request<import('../../server/mcp/types').McpConfig>('/mcp', { method: 'PUT', body: JSON.stringify(data) }),
    servers: () => request<{ servers: import('../../server/mcp/types').McpRegisteredServer[]; total: number }>('/mcp/servers'),
    get: (id: string) => request<import('../../server/mcp/types').McpRegisteredServer>(`/mcp/servers/${id}`),
    add: (data: import('../../server/mcp/types').McpRegisteredServer) =>
      request<import('../../server/mcp/types').McpConfig>('/mcp/servers', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: Partial<import('../../server/mcp/types').McpRegisteredServer>) =>
      request<import('../../server/mcp/types').McpConfig>(`/mcp/servers/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id: string) =>
      request<import('../../server/mcp/types').McpConfig>(`/mcp/servers/${id}`, { method: 'DELETE' }),
    connect: (id: string) =>
      request<{ success: boolean; serverId: string; error?: string }>(`/mcp/servers/${id}/connect`, { method: 'POST' }),
    disconnect: (id: string) =>
      request<{ success: boolean; serverId: string }>(`/mcp/servers/${id}/disconnect`, { method: 'POST' }),
    call: (data: import('../../server/mcp/types').McpCallRequest) =>
      request<import('../../server/mcp/types').McpCallResult>('/mcp/call', { method: 'POST', body: JSON.stringify(data) }),
    permissions: () => request<import('../../server/mcp/types').McpPermissionsConfig>('/mcp/permissions'),
    updatePermissions: (data: Partial<import('../../server/mcp/types').McpPermissionsConfig>) =>
      request<import('../../server/mcp/types').McpPermissionsConfig>('/mcp/permissions', { method: 'PUT', body: JSON.stringify(data) }),
    agentPermission: (agentId: string) => request<import('../../server/mcp/types').AgentPermission>(`/mcp/permissions/${agentId}`),
    setAgentPermission: (agentId: string, data: Partial<import('../../server/mcp/types').AgentPermission>) =>
      request<import('../../server/mcp/types').AgentPermission>(`/mcp/permissions/${agentId}`, { method: 'PUT', body: JSON.stringify(data) }),
    deleteAgentPermission: (agentId: string) =>
      request<{ success: boolean }>(`/mcp/permissions/${agentId}`, { method: 'DELETE' }),
    tools: () => request<{ localTools: import('../../server/mcp/types').McpTool[]; connectedServers: string[] }>('/mcp/tools'),
    audit: (limit?: number) =>
      request<{ entries: import('../../server/mcp/types').McpAuditLog[]; total: number }>(`/mcp/audit${limit ? `?limit=${limit}` : ''}`),
    clearAudit: () => request<{ success: boolean }>('/mcp/audit', { method: 'DELETE' }),
    discover: () => request<{ success: boolean }>('/mcp/discover', { method: 'POST' }),
    health: () => request<{ config: import('../../server/mcp/types').McpConfig; permissions: Record<string, unknown>; registry: Record<string, unknown>; server: Record<string, unknown> }>('/mcp/health'),
  },
  killSwitch: {
    health: () => request<{
      ok: boolean; agentsTracked: number; activeCount: number;
      pausedCount: number; killedCount: number; lockdownActive: boolean;
      totalKills: number; totalCostSaved: number; lastKillAt: number | null;
      autoTriggerConfig: { costAnomalyThreshold: number; trustDropThreshold: number; behaviorAnomalyThreshold: number; sustainedDurationMs: number };
    }>('/kill-switch/health'),
    state: () => request<import('../../server/kill-switch/types').KillState>('/kill-switch/state'),
    getAgent: (agentId: string) => request<import('../../server/kill-switch/types').AgentKillState>(`/kill-switch/agent/${agentId}`),
    kill: (agentId: string, reason?: string) =>
      request<{ success: boolean; agentId: string; level: string; newStatus: string; cascadeTargets?: string[] }>(
        '/kill-switch/kill', { method: 'POST', body: JSON.stringify({ agentId, level: 'kill', triggeredBy: 'manual', reason: reason || 'Manual kill' }) }),
    pause: (agentId: string, reason?: string) =>
      request<{ success: boolean; agentId: string; level: string; newStatus: string; cascadeTargets?: string[] }>(
        '/kill-switch/pause', { method: 'POST', body: JSON.stringify({ agentId, level: 'pause', triggeredBy: 'manual', reason: reason || 'Manual pause' }) }),
    lockdown: (agentId: string, reason?: string) =>
      request<{ success: boolean; agentId: string; level: string; newStatus: string; cascadeTargets?: string[] }>(
        '/kill-switch/lockdown', { method: 'POST', body: JSON.stringify({ agentId, level: 'lockdown', triggeredBy: 'manual', reason: reason || 'Manual lockdown' }) }),
    revive: (agentId: string) =>
      request<{ success: boolean; agentId: string; newStatus: string }>(
        '/kill-switch/revive', { method: 'POST', body: JSON.stringify({ agentId }) }),
    reviveAll: () => request<{ success: boolean; agentsRevived: number }>('/kill-switch/revive-all', { method: 'POST' }),
    pauseAll: () => request<{ success: boolean; agentsPaused: number }>('/kill-switch/pause-all', { method: 'POST' }),
    killAll: () => request<{ success: boolean; agentsKilled: number }>('/kill-switch/kill-all', { method: 'POST' }),
    lockdownLift: () => request<{ success: boolean }>('/kill-switch/lockdown-lift', { method: 'POST' }),
    audit: (limit?: number, offset?: number) => {
      const p = new URLSearchParams();
      if (limit) p.set('limit', String(limit));
      if (offset) p.set('offset', String(offset));
      return request<{ entries: import('../../server/kill-switch/types').AuditEntry[]; total: number }>(`/kill-switch/audit${p.toString() ? `?${p}` : ''}`);
    },
    config: () => request<import('../../server/kill-switch/types').KillSwitchConfig>('/kill-switch/config'),
    updateConfig: (data: Partial<import('../../server/kill-switch/types').KillSwitchConfig>) =>
      request<import('../../server/kill-switch/types').KillSwitchConfig>('/kill-switch/config', { method: 'PUT', body: JSON.stringify(data) }),
    resetConfig: () => request<import('../../server/kill-switch/types').KillSwitchConfig>('/kill-switch/config/reset', { method: 'POST' }),
    cascadeRules: () => request<{ rules: import('../../server/kill-switch/types').CascadeRule[] }>('/kill-switch/cascade-rules'),
    addCascadeRule: (data: { triggerAgentId: string; targetAgentIds: string[]; level: string; maxHops?: number }) =>
      request<import('../../server/kill-switch/types').CascadeRule>('/kill-switch/cascade-rules', { method: 'POST', body: JSON.stringify(data) }),
    deleteCascadeRule: (id: string) =>
      request<{ success: boolean; ruleId: string }>(`/kill-switch/cascade-rules/${id}`, { method: 'DELETE' }),
    autoTriggerStatus: () => request<Record<string, unknown>>('/kill-switch/auto-trigger-status'),
  },
  deptInstructions: {
    health: () => request<any>('/department-instructions/health'),
    config: () => request<any>('/department-instructions/config'),
    updateConfig: (data: Record<string, unknown>) =>
      request<any>('/department-instructions/config', { method: 'PATCH', body: JSON.stringify(data) }),
    departments: () => request<{ ok: boolean; departments: string[] }>('/department-instructions/departments'),
    sections: () => request<{ ok: boolean; sections: any[] }>('/department-instructions/sections'),
    registry: () => request<{ ok: boolean; registry: any[] }>('/department-instructions/registry'),
    deployed: () => request<{ ok: boolean; count: number; instructions: any[] }>('/department-instructions/deployed'),
    undeplyed: () => request<{ ok: boolean; count: number; instructions: any[] }>('/department-instructions/undeplyed'),
    deployable: () => request<{ ok: boolean; count: number }>('/department-instructions/deployable'),
    stale: () => request<{ ok: boolean; instructions: any[] }>('/department-instructions/stale'),
    get: (dept: string) => request<{ ok: boolean; instruction: any }>(`/department-instructions/${dept}`),
    create: (data: any) =>
      request<{ ok: boolean; instruction: any }>('/department-instructions', { method: 'POST', body: JSON.stringify(data) }),
    update: (dept: string, data: any) =>
      request<{ ok: boolean; instruction: any }>(`/department-instructions/${dept}`, { method: 'PATCH', body: JSON.stringify(data) }),
    deploy: (dept: string) =>
      request<{ ok: boolean; instruction: any }>(`/department-instructions/${dept}/deploy`, { method: 'POST' }),
    rollback: (dept: string) =>
      request<{ ok: boolean; instruction: any }>(`/department-instructions/${dept}/rollback`, { method: 'POST' }),
    test: (dept: string, count?: number) =>
      request<{ ok: boolean; run: any; summary: string }>(`/department-instructions/${dept}/test`, { method: 'POST', body: JSON.stringify({ count: count ?? 5 }) }),
    readiness: (dept: string) =>
      request<{ ok: boolean; readiness: any }>(`/department-instructions/${dept}/readiness`),
    compiled: (dept: string) =>
      request<{ ok: boolean; compiled: any }>(`/department-instructions/compiled/${dept}`),
    compiledAll: () => request<{ ok: boolean; xml: string }>('/department-instructions/compiled/all'),
    crossContext: (dept: string, related?: string) => {
      const p = related ? `?related=${related}` : '';
      return request<{ ok: boolean; context: any }>(`/department-instructions/cross-context/${dept}${p}`);
    },
    seedDept: (dept: string) =>
      request<{ ok: boolean; instruction: any }>(`/department-instructions/seed/${dept}`, { method: 'POST' }),
    seedAll: () => request<{ ok: boolean; results: { success: number; failed: number } }>('/department-instructions/seed/all', { method: 'POST' }),
    stats: () => request<{ ok: boolean; stats: any }>('/department-instructions/summary/stats'),
  },
  orchestrator: {
    health: () => request<Record<string, unknown>>('/orchestrator/health'),
    list: () => request<{ flows: import('../../server/orchestrator/types').Flow[]; total: number }>('/orchestrator'),
    get: (id: string) => request<import('../../server/orchestrator/types').Flow>(`/orchestrator/${id}`),
    create: (data: import('../../server/orchestrator/types').Flow) =>
      request<{ flow: import('../../server/orchestrator/types').Flow; warnings: string[] }>('/orchestrator', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: Partial<import('../../server/orchestrator/types').Flow>) =>
      request<{ flow: import('../../server/orchestrator/types').Flow; warnings: string[] }>(`/orchestrator/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) =>
      request<{ success: boolean; flowId: string }>(`/orchestrator/${id}`, { method: 'DELETE' }),
    importYaml: (yaml: string, id?: string) =>
      request<{ flow: import('../../server/orchestrator/types').Flow }>('/orchestrator/import', { method: 'POST', body: JSON.stringify({ yaml, id }) }),
    exportYaml: (id: string) =>
      request<{ yaml: string }>(`/orchestrator/${id}/export`),
    validate: (data: import('../../server/orchestrator/types').Flow) =>
      request<{ valid: boolean; steps: number; layers: number; orderedSteps: string[]; warnings: string[] }>('/orchestrator/validate', { method: 'POST', body: JSON.stringify(data) }),
    execute: (id: string) =>
      request<import('../../server/orchestrator/types').FlowExecution>(`/orchestrator/${id}/execute`, { method: 'POST' }),
    getExecution: (runId: string) =>
      request<import('../../server/orchestrator/types').FlowExecution>(`/orchestrator/executions/${runId}`),
    listExecutions: (flowId?: string, limit?: number) => {
      const params = new URLSearchParams();
      if (flowId) params.set('flowId', flowId);
      if (limit) params.set('limit', String(limit));
      const qs = params.toString();
      return request<{ executions: import('../../server/orchestrator/types').FlowExecution[]; total: number; offset: number }>(
        `/orchestrator/executions${qs ? `?${qs}` : ''}`);
    },
    cancelExecution: (runId: string) =>
      request<{ success: boolean; runId: string }>(`/orchestrator/executions/${runId}/cancel`, { method: 'POST' }),
  },
  approvalDashboard: {
    getConfig: () => request<import('../../server/agents/advanced/approval-dashboard').DashboardConfig>('/approval-dashboard/config'),
    updateConfig: (data: Partial<import('../../server/agents/advanced/approval-dashboard').DashboardConfig>) =>
      request<import('../../server/agents/advanced/approval-dashboard').DashboardConfig>('/approval-dashboard/config', { method: 'PATCH', body: JSON.stringify(data) }),
    getFeed: (params?: { status?: string; source?: string; riskLevel?: string; limit?: number }) => {
      const qs = params ? '?' + new URLSearchParams(params as Record<string, string>).toString() : '';
      return request<{ items: import('../../server/agents/advanced/approval-dashboard').UnifiedApprovalItem[]; total: number }>(`/approval-dashboard/feed${qs}`);
    },
    approve: (itemId: string, source: string, decidedBy?: string) =>
      request<{ success: boolean }>('/approval-dashboard/approve', { method: 'POST', body: JSON.stringify({ itemId, source, decidedBy }) }),
    reject: (itemId: string, source: string, decidedBy?: string) =>
      request<{ success: boolean }>('/approval-dashboard/reject', { method: 'POST', body: JSON.stringify({ itemId, source, decidedBy }) }),
    getGuards: () => request<{ id: string; guard: unknown }[]>('/approval-dashboard/guards'),
    getStats: () => request<import('../../server/agents/advanced/approval-dashboard').DashboardStats>('/approval-dashboard/stats'),
    getHealth: () => request<import('../../server/agents/advanced/approval-dashboard').DashboardHealth>('/approval-dashboard/health'),
    getLlmReviews: (reviewed?: boolean) => {
      const qs = reviewed !== undefined ? `?reviewed=${reviewed}` : '';
      return request<import('../../server/agents/advanced/approval-dashboard').LlmResponseReview[]>(`/approval-dashboard/llm-reviews${qs}`);
    },
    createLlmReview: (data: { agentId: string; agentName?: string; prompt: string; response: string; toolCalls?: { toolName: string; args: Record<string, unknown> }[] }) =>
      request<import('../../server/agents/advanced/approval-dashboard').LlmResponseReview>('/approval-dashboard/llm-reviews', { method: 'POST', body: JSON.stringify(data) }),
    getPendingLlmReviews: () => request<import('../../server/agents/advanced/approval-dashboard').LlmResponseReview[]>('/approval-dashboard/llm-reviews/pending'),
    reviewLlmResponse: (id: string, approved: boolean, decidedBy?: string, note?: string) =>
      request<import('../../server/agents/advanced/approval-dashboard').LlmResponseReview>(`/approval-dashboard/llm-reviews/${id}/review`, { method: 'POST', body: JSON.stringify({ approved, decidedBy, note }) }),
    exportData: () => request<{ config: import('../../server/agents/advanced/approval-dashboard').DashboardConfig; llmReviews: import('../../server/agents/advanced/approval-dashboard').LlmResponseReview[] }>('/approval-dashboard/export'),
    importData: (data: { config?: import('../../server/agents/advanced/approval-dashboard').DashboardConfig; llmReviews?: import('../../server/agents/advanced/approval-dashboard').LlmResponseReview[] }) =>
      request<{ reviewsImported: number }>('/approval-dashboard/import', { method: 'POST', body: JSON.stringify(data) }),
  },
  agentHealth: {
    list: () => request<import('../../server/agents/advanced/health-score').HealthScoreResult[]>('/agent-health'),
    stats: () => request<import('../../server/agents/advanced/health-score').HealthStats>('/agent-health/stats'),
    alerts: (limit?: number) =>
      request<import('../../server/agents/advanced/health-score').HealthAlert[]>(`/agent-health/alerts${limit ? `?limit=${limit}` : ''}`),
    get: (agentId: string) =>
      request<import('../../server/agents/advanced/health-score').HealthScoreResult>(`/agent-health/${agentId}`),
  },
  arena: {
    list: (params?: { status?: string; mode?: string }) => {
      const p = new URLSearchParams();
      if (params?.status) p.set('status', params.status);
      if (params?.mode) p.set('mode', params.mode);
      return request<import('../../server/agents/advanced/arena').ArenaListResponse>(`/agent-arena${p.toString() ? `?${p}` : ''}`);
    },
    get: (id: string) => request<import('../../server/agents/advanced/arena').Arena>(`/agent-arena/${id}`),
    create: (data: import('../../server/agents/advanced/arena').CreateArenaRequest) =>
      request<import('../../server/agents/advanced/arena').Arena>('/agent-arena', { method: 'POST', body: JSON.stringify(data) }),
    delete: (id: string) => request<{ success: boolean }>(`/agent-arena/${id}`, { method: 'DELETE' }),
    start: (id: string) => request<{ success: boolean }>(`/agent-arena/${id}/start`, { method: 'POST' }),
    end: (id: string) => request<{ success: boolean }>(`/agent-arena/${id}/end`, { method: 'POST' }),
    reset: (id: string) => request<{ success: boolean }>(`/agent-arena/${id}/reset`, { method: 'POST' }),
    addParticipant: (arenaId: string, data: import('../../server/agents/advanced/arena').AddParticipantRequest) =>
      request<import('../../server/agents/advanced/arena').Participant>(`/agent-arena/${arenaId}/participants`, { method: 'POST', body: JSON.stringify(data) }),
    removeParticipant: (arenaId: string, participantId: string) =>
      request<{ success: boolean }>(`/agent-arena/${arenaId}/participants/${participantId}`, { method: 'DELETE' }),
    listMatches: (arenaId: string) =>
      request<import('../../server/agents/advanced/arena').MatchListResponse>(`/agent-arena/${arenaId}/matches`),
    getMatch: (arenaId: string, matchId: string) =>
      request<import('../../server/agents/advanced/arena').Match>(`/agent-arena/${arenaId}/matches/${matchId}`),
    addTranscript: (arenaId: string, matchId: string, data: { participantId: string; content: string; metadata?: Record<string, unknown> }) =>
      request<{ success: boolean }>(`/agent-arena/${arenaId}/matches/${matchId}/transcript`, { method: 'POST', body: JSON.stringify(data) }),
    judgeMatch: (arenaId: string, matchId: string, data: import('../../server/agents/advanced/arena').JudgeScoreRequest) =>
      request<{ success: boolean }>(`/agent-arena/${arenaId}/matches/${matchId}/judge`, { method: 'POST', body: JSON.stringify(data) }),
    leaderboard: (arenaId: string) =>
      request<import('../../server/agents/advanced/arena').LeaderboardResponse>(`/agent-arena/${arenaId}/leaderboard`),
    globalLeaderboard: () =>
      request<import('../../server/agents/advanced/arena').LeaderboardResponse>('/agent-arena/leaderboard/global'),
    agentStats: (agentId: string) =>
      request<import('../../server/agents/advanced/arena').LeaderboardEntry>(`/agent-arena/leaderboard/agent/${agentId}`),
    listScenarios: (mode?: string) => {
      const p = mode ? `?mode=${mode}` : '';
      return request<{ scenarios: import('../../server/agents/advanced/arena').Scenario[]; total: number }>(`/agent-arena/scenarios${p}`);
    },
    createScenario: (data: import('../../server/agents/advanced/arena').CreateScenarioRequest) =>
      request<import('../../server/agents/advanced/arena').Scenario>('/agent-arena/scenarios', { method: 'POST', body: JSON.stringify(data) }),
    getScenario: (id: string) =>
      request<import('../../server/agents/advanced/arena').Scenario>(`/agent-arena/scenarios/${id}`),
    deleteScenario: (id: string) =>
      request<{ success: boolean }>(`/agent-arena/scenarios/${id}`, { method: 'DELETE' }),
  },
  costAnalytics: {
    overview: () =>
      request<import('../../server/agents/infra/cost-analytics').OverviewSummary>('/cost-analytics'),
    breakdown: (params?: { startDate?: string; endDate?: string; period?: string }) => {
      const p = new URLSearchParams();
      if (params?.startDate) p.set('startDate', params.startDate);
      if (params?.endDate) p.set('endDate', params.endDate);
      if (params?.period) p.set('period', params.period);
      return request<import('../../server/agents/infra/cost-analytics').TrendPoint[]>(`/cost-analytics/breakdown${p.toString() ? `?${p}` : ''}`);
    },
    agentBreakdown: (limit?: number) =>
      request<import('../../server/agents/infra/cost-analytics').AgentBreakdownRow[]>(`/cost-analytics/agent-breakdown${limit ? `?limit=${limit}` : ''}`),
    modelBreakdown: (limit?: number) =>
      request<import('../../server/agents/infra/cost-analytics').ModelBreakdownRow[]>(`/cost-analytics/model-breakdown${limit ? `?limit=${limit}` : ''}`),
    trend: (days?: number) =>
      request<import('../../server/agents/infra/cost-analytics').TrendPoint[]>(`/cost-analytics/trend${days ? `?days=${days}` : ''}`),
    forecast: () =>
      request<import('../../server/agents/infra/cost-analytics').ForecastPoint[]>('/cost-analytics/forecast'),
    topAgents: (limit?: number) =>
      request<import('../../server/agents/infra/cost-analytics').TopAgentRow[]>(`/cost-analytics/top-agents${limit ? `?limit=${limit}` : ''}`),
    budgetAlerts: () =>
      request<import('../../server/agents/infra/cost-analytics').BudgetAlert[]>('/cost-analytics/budget-alerts'),
    exportData: (params?: { format?: string; startDate?: string; endDate?: string }) => {
      const p = new URLSearchParams();
      if (params?.format) p.set('format', params.format);
      if (params?.startDate) p.set('startDate', params.startDate);
      if (params?.endDate) p.set('endDate', params.endDate);
      return request<string>(`/cost-analytics/export${p.toString() ? `?${p}` : ''}`);
    },
    stats: () =>
      request<import('../../server/agents/infra/cost-analytics').EngineStats>('/cost-analytics/stats'),
    health: () =>
      request<{ status: string; uptimeHours: number; cacheSize: number }>('/cost-analytics/health'),
    },
    aiBuilder: {
      health: () =>
        request<{ status: string; uptimeHours: number; lastConfigUpdate: string | null; entityCounts: Record<string, number> }>('/nocobase-builder/health'),
      config: () =>
        request<{ maxApps: number; maxFieldsPerTable: number; maxCharts: number; maxForms: number; maxDashboards: number; maxWidgetsPerDashboard: number }>('/nocobase-builder/config'),
      stats: () =>
        request<{ totalApps: number; totalTables: number; totalFields: number; totalForms: number; totalCharts: number; totalDashboards: number; totalWidgets: number }>('/nocobase-builder'),
      createApp: (body: { name: string; description?: string }) =>
        request<any>('/nocobase-builder/apps', { method: 'POST', body: JSON.stringify(body) }),
      listApps: () =>
        request<any[]>('/nocobase-builder/apps'),
      getApp: (id: string) =>
        request<any>(`/nocobase-builder/apps/${id}`),
      updateApp: (id: string, body: any) =>
        request<any>(`/nocobase-builder/apps/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deleteApp: (id: string) =>
        request<{ success: boolean }>(`/nocobase-builder/apps/${id}`, { method: 'DELETE' }),
      createTable: (body: { name: string; appId: string; description?: string }) =>
        request<any>('/nocobase-builder/tables', { method: 'POST', body: JSON.stringify(body) }),
      listTables: (appId?: string) =>
        request<any[]>(`/nocobase-builder/tables${appId ? `?appId=${appId}` : ''}`),
      getTable: (id: string) =>
        request<any>(`/nocobase-builder/tables/${id}`),
      updateTable: (id: string, body: any) =>
        request<any>(`/nocobase-builder/tables/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deleteTable: (id: string) =>
        request<{ success: boolean }>(`/nocobase-builder/tables/${id}`, { method: 'DELETE' }),
      createField: (body: { name: string; type: string; tableId: string; required?: boolean; unique?: boolean; defaultValue?: any }) =>
        request<any>('/nocobase-builder/fields', { method: 'POST', body: JSON.stringify(body) }),
      listFields: (tableId: string) =>
        request<any[]>(`/nocobase-builder/fields?tableId=${tableId}`),
      getField: (id: string) =>
        request<any>(`/nocobase-builder/fields/${id}`),
      updateField: (id: string, body: any) =>
        request<any>(`/nocobase-builder/fields/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deleteField: (id: string) =>
        request<{ success: boolean }>(`/nocobase-builder/fields/${id}`, { method: 'DELETE' }),
      createForm: (body: { name: string; appId: string; description?: string; fields?: string[] }) =>
        request<any>('/nocobase-builder/forms', { method: 'POST', body: JSON.stringify(body) }),
      listForms: (appId?: string) =>
        request<any[]>(`/nocobase-builder/forms${appId ? `?appId=${appId}` : ''}`),
      getForm: (id: string) =>
        request<any>(`/nocobase-builder/forms/${id}`),
      updateForm: (id: string, body: any) =>
        request<any>(`/nocobase-builder/forms/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deleteForm: (id: string) =>
        request<{ success: boolean }>(`/nocobase-builder/forms/${id}`, { method: 'DELETE' }),
      createChart: (body: { name: string; appId: string; type: string; config: any; description?: string }) =>
        request<any>('/nocobase-builder/charts', { method: 'POST', body: JSON.stringify(body) }),
      listCharts: (appId?: string) =>
        request<any[]>(`/nocobase-builder/charts${appId ? `?appId=${appId}` : ''}`),
      getChart: (id: string) =>
        request<any>(`/nocobase-builder/charts/${id}`),
      updateChart: (id: string, body: any) =>
        request<any>(`/nocobase-builder/charts/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deleteChart: (id: string) =>
        request<{ success: boolean }>(`/nocobase-builder/charts/${id}`, { method: 'DELETE' }),
      createDashboard: (body: { name: string; appId: string; description?: string }) =>
        request<any>('/nocobase-builder/dashboards', { method: 'POST', body: JSON.stringify(body) }),
      listDashboards: (appId?: string) =>
        request<any[]>(`/nocobase-builder/dashboards${appId ? `?appId=${appId}` : ''}`),
      getDashboard: (id: string) =>
        request<any>(`/nocobase-builder/dashboards/${id}`),
      updateDashboard: (id: string, body: any) =>
        request<any>(`/nocobase-builder/dashboards/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deleteDashboard: (id: string) =>
        request<{ success: boolean }>(`/nocobase-builder/dashboards/${id}`, { method: 'DELETE' }),
      addWidget: (dashboardId: string, body: { chartId?: string; formId?: string; title?: string; width?: number; height?: number }) =>
        request<any>(`/nocobase-builder/dashboards/${dashboardId}/widgets`, { method: 'POST', body: JSON.stringify(body) }),
      updateWidget: (dashboardId: string, widgetId: string, body: any) =>
        request<any>(`/nocobase-builder/dashboards/${dashboardId}/widgets/${widgetId}`, { method: 'PUT', body: JSON.stringify(body) }),
      removeWidget: (dashboardId: string, widgetId: string) =>
        request<any>(`/nocobase-builder/dashboards/${dashboardId}/widgets/${widgetId}`, { method: 'DELETE' }),
      clear: () =>
        request<{ success: boolean }>('/nocobase-builder/clear', { method: 'POST' }),
      exportData: () =>
        request<any>('/nocobase-builder/export'),
      importData: (data: any) =>
        request<{ imported: number }>('/nocobase-builder/import', { method: 'POST', body: JSON.stringify(data) }),
    },
    gateway: {
      status: (runId: string) =>
        request<import('../../server/agents/infra/api-gateway').TaskRecord>(`/gateway/status/${runId}`),
      cancel: (runId: string) =>
        request<{ runId: string; status: string }>(`/gateway/runs/${runId}`, { method: 'DELETE' }),
      stats: () =>
        request<{ totalTasks: number; activeTasks: number; completedTasks: number; failedTasks: number; cancelledTasks: number }>('/gateway/stats'),
    },
    channels: {
      health: () => request<{ status: string; channels: number; enabledChannels: number; connectedChannels: number; totalMessages: number; deliveryRate: number }>('/multi-channel-gateway/health'),
      config: () => request<Record<string, unknown>>('/multi-channel-gateway/config'),
      updateConfig: (data: Record<string, unknown>) =>
        request<Record<string, unknown>>('/multi-channel-gateway/config', { method: 'PUT', body: JSON.stringify(data) }),
      stats: () => request<{ channels: number; enabledChannels: number; connectedChannels: number; totalMessages: number; sentMessages: number; failedMessages: number; messagesByChannel: Record<string, number>; channelsByPlatform: Record<string, number> }>('/multi-channel-gateway'),
      listAdapters: () => request<Array<{ id: string; platform: string }>>('/multi-channel-gateway/adapters'),
      connectAdapter: (adapterId: string, channelId: string) =>
        request<{ connected: boolean; error?: string }>(`/multi-channel-gateway/adapters/${adapterId}/connect`, { method: 'POST', body: JSON.stringify({ channelId }) }),
      listChannels: (platform?: string, enabled?: boolean) =>
        request<Array<{ id: string; name: string; platform: string; enabled: boolean; config: Record<string, unknown>; createdAt: string; updatedAt: string }>>(`/multi-channel-gateway/channels${platform ? `?platform=${platform}` : ''}`),
      getChannel: (id: string) =>
        request<{ id: string; name: string; platform: string; enabled: boolean; config: Record<string, unknown>; createdAt: string; updatedAt: string }>(`/multi-channel-gateway/channels/${id}`),
      createChannel: (data: { name: string; platform: string; config?: Record<string, unknown>; enabled?: boolean }) =>
        request<{ id: string; name: string; platform: string; enabled: boolean; config: Record<string, unknown>; createdAt: string; updatedAt: string }>('/multi-channel-gateway/channels', { method: 'POST', body: JSON.stringify(data) }),
      updateChannel: (id: string, data: { name?: string; enabled?: boolean; config?: Record<string, unknown> }) =>
        request<{ id: string; name: string; platform: string; enabled: boolean; config: Record<string, unknown>; createdAt: string; updatedAt: string }>(`/multi-channel-gateway/channels/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
      deleteChannel: (id: string) =>
        request<{ success: boolean }>(`/multi-channel-gateway/channels/${id}`, { method: 'DELETE' }),
      connectChannel: (channelId: string, adapterId?: string) =>
        request<{ connected: boolean; error?: string }>(`/multi-channel-gateway/channels/${channelId}/connect`, { method: 'POST', body: JSON.stringify({ adapterId }) }),
      disconnectChannel: (channelId: string) =>
        request<{ success: boolean }>(`/multi-channel-gateway/channels/${channelId}/disconnect`, { method: 'POST' }),
      channelStatus: (channelId: string) =>
        request<{ connected: boolean; messageCount: number; connectedSince?: string; lastError?: string; lastActivityAt?: string }>(`/multi-channel-gateway/channels/${channelId}/status`),
      listMessages: (channelId: string, since?: string, limit?: number, direction?: string) =>
        request<Array<Record<string, unknown>>>(`/multi-channel-gateway/channels/${channelId}/messages${since ? `?since=${since}` : ''}${limit ? `${since ? '&' : '?'}limit=${limit}` : ''}${direction ? `${since || limit ? '&' : '?'}direction=${direction}` : ''}`),
      sendMessage: (data: { channelId: string; content: string; contentType?: string; metadata?: Record<string, unknown> }) =>
        request<Record<string, unknown>>('/multi-channel-gateway/messages', { method: 'POST', body: JSON.stringify(data) }),
      ingestMessage: (channelId: string, content: string, metadata?: Record<string, unknown>) =>
        request<Record<string, unknown>>('/multi-channel-gateway/messages/ingest', { method: 'POST', body: JSON.stringify({ channelId, content, metadata }) }),
      getMessage: (id: string) =>
        request<Record<string, unknown>>(`/multi-channel-gateway/messages/${id}`),
      clear: () =>
        request<{ success: boolean }>('/multi-channel-gateway/clear', { method: 'POST' }),
      evictExpired: () =>
        request<{ evicted: number }>('/multi-channel-gateway/evict-expired', { method: 'POST' }),
      start: () => request<{ success: boolean }>('/multi-channel-gateway/start', { method: 'POST' }),
      stop: () => request<{ success: boolean }>('/multi-channel-gateway/stop', { method: 'POST' }),
      exportData: () => request<{ channels: unknown[]; messages: unknown[] }>('/multi-channel-gateway/export'),
      importData: (data: { channels?: unknown[]; messages?: unknown[] }) =>
        request<{ imported: number }>('/multi-channel-gateway/import', { method: 'POST', body: JSON.stringify(data) }),
    },
  reviewBoard: {
    listCards: (lane?: string) =>
      request<{ cards: import('../../server/agents/review/kanban').KanbanCard[]; total: number }>(`/review-board/cards${lane ? `?lane=${lane}` : ''}`),
    createCard: (data: { agentId: string; agentName?: string; title: string; description?: string; diffText?: string }) =>
      request<{ card: import('../../server/agents/review/kanban').KanbanCard }>('/review-board/cards', { method: 'POST', body: JSON.stringify(data) }),
    getCard: (id: string) =>
      request<{ card: import('../../server/agents/review/kanban').KanbanCard; comments: import('../../server/agents/review/kanban').KanbanComment[] }>(`/review-board/cards/${id}`),
    moveCard: (id: string, data: { lane: string; reviewedBy?: string; note?: string }) =>
      request<{ card: import('../../server/agents/review/kanban').KanbanCard }>(`/review-board/cards/${id}/move`, { method: 'PATCH', body: JSON.stringify(data) }),
    deleteCard: (id: string) =>
      request<{ success: boolean }>(`/review-board/cards/${id}`, { method: 'DELETE' }),
    addComment: (cardId: string, data: { author: string; text: string }) =>
      request<{ comment: import('../../server/agents/review/kanban').KanbanComment }>(`/review-board/cards/${cardId}/comments`, { method: 'POST', body: JSON.stringify(data) }),
    getComments: (cardId: string) =>
      request<{ comments: import('../../server/agents/review/kanban').KanbanComment[]; total: number }>(`/review-board/cards/${cardId}/comments`),
    getStats: () =>
      request<import('../../server/agents/review/kanban').KanbanStats>('/review-board/stats'),
  },
  workflowComposer: {
    list: () => request<{ workflows: import('../../server/agents/workflow-composer/workflow-types').WorkflowDefinition[]; total: number }>('/workflow-composer'),
    get: (id: string) => request<import('../../server/agents/workflow-composer/workflow-types').WorkflowDefinition>(`/workflow-composer/${id}`),
    create: (data: import('../../server/agents/workflow-composer/workflow-types').CreateWorkflowInput) =>
      request<import('../../server/agents/workflow-composer/workflow-types').WorkflowDefinition>('/workflow-composer', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: import('../../server/agents/workflow-composer/workflow-types').UpdateWorkflowInput) =>
      request<import('../../server/agents/workflow-composer/workflow-types').WorkflowDefinition>(`/workflow-composer/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => request<{ success: boolean }>(`/workflow-composer/${id}`, { method: 'DELETE' }),
    getNodes: () => request<{ nodes: import('../../server/agents/workflow-composer/workflow-types').AvailableNodeType[]; total: number }>('/workflow-composer/nodes'),
    execute: (id: string, context?: Record<string, unknown>) =>
      request<{ runId: string; execution: import('../../server/agents/pipelines/dag-engine').DAGExecution }>(`/workflow-composer/${id}/execute`, { method: 'POST', body: JSON.stringify({ context }) }),
    getExecutions: (id: string) =>
      request<{ executions: { runId: string; execution: import('../../server/agents/pipelines/dag-engine').DAGExecution }[]; total: number }>(`/workflow-composer/${id}/executions`),
  },
};