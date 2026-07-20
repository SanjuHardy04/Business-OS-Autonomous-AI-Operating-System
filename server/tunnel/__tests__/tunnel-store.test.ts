import { describe, test, expect, beforeEach } from 'bun:test';
import {
  tunnelStore,
  createTunnel,
  updateTunnelStatus,
  getTunnel,
  listTunnels,
  deleteTunnel,
  getTunnelCount,
  getStats,
  resetStore,
} from '../tunnel-store';

describe('TunnelStore', () => {
  beforeEach(() => {
    resetStore();
  });

  const baseConfig = { agentId: 'agent-1', port: 3000 };

  test('createTunnel stores a new record', () => {
    const record = createTunnel(baseConfig);
    expect(record.agentId).toBe('agent-1');
    expect(record.port).toBe(3000);
    expect(record.status).toBe('starting');
    expect(record.reconnectAttempts).toBe(0);
    expect(record.startedAt).toBeDefined();
  });

  test('createTunnel returns record retrievable by getTunnel', () => {
    createTunnel(baseConfig);
    const retrieved = getTunnel('agent-1');
    expect(retrieved).toBeDefined();
    expect(retrieved!.agentId).toBe('agent-1');
  });

  test('createTunnel overwrites existing tunnel for same agentId', () => {
    createTunnel({ agentId: 'agent-1', port: 3000 });
    const second = createTunnel({ agentId: 'agent-1', port: 4000 });
    expect(second.port).toBe(4000);
    const all = listTunnels();
    expect(all).toHaveLength(1);
  });

  test('updateTunnelStatus transitions status', () => {
    const record = createTunnel(baseConfig);
    const updated = updateTunnelStatus('agent-1', 'running', { pid: 12345 });
    expect(updated).toBeDefined();
    expect(updated!.status).toBe('running');
    expect(updated!.pid).toBe(12345);
  });

  test('updateTunnelStatus returns undefined for non-existent tunnel', () => {
    const result = updateTunnelStatus('no-such-agent', 'running');
    expect(result).toBeUndefined();
  });

  test('listTunnels returns all records', () => {
    createTunnel({ agentId: 'a', port: 3000 });
    createTunnel({ agentId: 'b', port: 3001 });
    createTunnel({ agentId: 'c', port: 3002 });
    const all = listTunnels();
    expect(all).toHaveLength(3);
  });

  test('listTunnels returns empty array when no tunnels', () => {
    expect(listTunnels()).toEqual([]);
  });

  test('deleteTunnel removes a record', () => {
    createTunnel(baseConfig);
    const deleted = deleteTunnel('agent-1');
    expect(deleted).toBe(true);
    expect(getTunnel('agent-1')).toBeUndefined();
  });

  test('deleteTunnel returns false for non-existent agent', () => {
    expect(deleteTunnel('no-such-agent')).toBe(false);
  });

  test('getTunnel returns undefined for non-existent agent', () => {
    expect(getTunnel('no-such-agent')).toBeUndefined();
  });

  test('getTunnelCount returns correct count', () => {
    expect(getTunnelCount()).toBe(0);
    createTunnel({ agentId: 'a', port: 3000 });
    expect(getTunnelCount()).toBe(1);
    createTunnel({ agentId: 'b', port: 3001 });
    expect(getTunnelCount()).toBe(2);
  });

  test('getStats returns correct statistics', () => {
    createTunnel({ agentId: 'a', port: 3000 });
    updateTunnelStatus('a', 'running', { pid: 111 });
    createTunnel({ agentId: 'b', port: 3001 });
    updateTunnelStatus('b', 'error', { errorMessage: 'fail' });
    const stats = getStats();
    expect(stats.totalTunnels).toBe(2);
    expect(stats.activeTunnels).toBe(1);
    expect(stats.erroredTunnels).toBe(1);
  });

  test('resetStore clears all records', () => {
    createTunnel(baseConfig);
    resetStore();
    expect(getTunnelCount()).toBe(0);
  });
});
