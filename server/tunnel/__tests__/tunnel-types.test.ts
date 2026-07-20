import { describe, test, expect } from 'bun:test';
import {
  TunnelConfigSchema,
  TunnelRecordSchema,
  TunnelStatsSchema,
  DEFAULT_TUNNEL_CONFIG,
  type TunnelConfig,
  type TunnelRecord,
} from '../tunnel-types';

describe('TunnelConfigSchema', () => {
  test('validates a minimal config', () => {
    const result = TunnelConfigSchema.safeParse({ agentId: 'agent-1' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.agentId).toBe('agent-1');
      expect(result.data.port).toBe(DEFAULT_TUNNEL_CONFIG.port);
      expect(result.data.host).toBe(DEFAULT_TUNNEL_CONFIG.host);
      expect(result.data.mode).toBe(DEFAULT_TUNNEL_CONFIG.mode);
    }
  });

  test('accepts explicit port in range', () => {
    const result = TunnelConfigSchema.safeParse({ agentId: 'agent-1', port: 8080 });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.port).toBe(8080);
    }
  });

  test('rejects port below 1024', () => {
    const result = TunnelConfigSchema.safeParse({ agentId: 'agent-1', port: 80 });
    expect(result.success).toBe(false);
  });

  test('rejects port above 65535', () => {
    const result = TunnelConfigSchema.safeParse({ agentId: 'agent-1', port: 70000 });
    expect(result.success).toBe(false);
  });

  test('rejects empty agentId', () => {
    const result = TunnelConfigSchema.safeParse({ agentId: '' });
    expect(result.success).toBe(false);
  });

  test('accepts optional keyPath', () => {
    const result = TunnelConfigSchema.safeParse({ agentId: 'agent-1', keyPath: '/home/user/.ssh/id_rsa' });
    expect(result.success).toBe(true);
  });

  test('accepts mode: remote', () => {
    const result = TunnelConfigSchema.safeParse({ agentId: 'agent-1', mode: 'remote' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.mode).toBe('remote');
    }
  });

  test('rejects invalid mode', () => {
    const result = TunnelConfigSchema.safeParse({ agentId: 'agent-1', mode: 'invalid' });
    expect(result.success).toBe(false);
  });
});

describe('TunnelRecordSchema', () => {
  const baseConfig = { agentId: 'agent-1' };

  test('creates a valid tunnel record', () => {
    const result = TunnelRecordSchema.safeParse({
      ...baseConfig,
      status: 'running',
      pid: 12345,
      startedAt: new Date().toISOString(),
      reconnectAttempts: 0,
    });
    expect(result.success).toBe(true);
  });

  test('record extends config fields', () => {
    const result = TunnelRecordSchema.safeParse({
      agentId: 'agent-1',
      port: 3000,
      status: 'starting',
      startedAt: new Date().toISOString(),
      reconnectAttempts: 0,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.port).toBe(3000);
      expect(result.data.status).toBe('starting');
    }
  });

  test('allows optional pid and errorMessage', () => {
    const result = TunnelRecordSchema.safeParse({
      agentId: 'agent-1',
      status: 'error',
      startedAt: new Date().toISOString(),
      reconnectAttempts: 2,
      errorMessage: 'Connection refused',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.errorMessage).toBe('Connection refused');
      expect(result.data.pid).toBeUndefined();
    }
  });

  test('requires startedAt', () => {
    const result = TunnelRecordSchema.safeParse({ agentId: 'agent-1', status: 'running', reconnectAttempts: 0 });
    expect(result.success).toBe(false);
  });

  test('requires reconnectAttempts', () => {
    const result = TunnelRecordSchema.safeParse({ agentId: 'agent-1', status: 'running', startedAt: new Date().toISOString() });
    expect(result.success).toBe(false);
  });
});

describe('DEFAULT_TUNNEL_CONFIG', () => {
  test('has default port 3001', () => {
    expect(DEFAULT_TUNNEL_CONFIG.port).toBe(3001);
  });

  test('has local mode', () => {
    expect(DEFAULT_TUNNEL_CONFIG.mode).toBe('local');
  });

  test('has localhost host', () => {
    expect(DEFAULT_TUNNEL_CONFIG.host).toBe('127.0.0.1');
  });

  test('produces a valid config', () => {
    const merged = { ...DEFAULT_TUNNEL_CONFIG, agentId: 'test' };
    const result = TunnelConfigSchema.safeParse(merged);
    expect(result.success).toBe(true);
  });
});
