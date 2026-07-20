import { TunnelConfigSchema, TunnelRecordSchema, type TunnelConfigInput, type TunnelRecord, type TunnelStats } from './tunnel-types';

const store = new Map<string, TunnelRecord>();

export function createTunnel(config: TunnelConfigInput): TunnelRecord {
  const parsed = TunnelConfigSchema.parse(config);
  const now = new Date().toISOString();
  const record: TunnelRecord = TunnelRecordSchema.parse({
    ...parsed,
    status: 'starting',
    startedAt: now,
    reconnectAttempts: 0,
  });
  store.set(parsed.agentId, record);
  return record;
}

export function updateTunnelStatus(
  agentId: string,
  status: TunnelRecord['status'],
  updates?: Partial<Pick<TunnelRecord, 'pid' | 'errorMessage' | 'reconnectAttempts'>>,
): TunnelRecord | undefined {
  const existing = store.get(agentId);
  if (!existing) return undefined;
  const updated: TunnelRecord = {
    ...existing,
    status,
    ...(updates ?? {}),
  };
  store.set(agentId, updated);
  return updated;
}

export function getTunnel(agentId: string): TunnelRecord | undefined {
  return store.get(agentId);
}

export function listTunnels(): TunnelRecord[] {
  return [...store.values()];
}

export function deleteTunnel(agentId: string): boolean {
  return store.delete(agentId);
}

export function getTunnelCount(): number {
  return store.size;
}

export function getStats(): TunnelStats {
  const records = [...store.values()];
  return {
    totalTunnels: records.length,
    activeTunnels: records.filter(r => r.status === 'running' || r.status === 'starting' || r.status === 'reconnecting').length,
    erroredTunnels: records.filter(r => r.status === 'error').length,
    sshAvailable: true,
  };
}

export function resetStore(): void {
  store.clear();
}

export const tunnelStore = {
  createTunnel,
  updateTunnelStatus,
  getTunnel,
  listTunnels,
  deleteTunnel,
  getTunnelCount,
  getStats,
  resetStore,
};
