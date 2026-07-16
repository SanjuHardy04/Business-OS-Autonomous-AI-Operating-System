import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { HealthProbeStore, HealthProbeRunner, ProbeConfigSchema, type HealthProbeResult } from '../health-probes';
import type { AgentManifest } from '../manifest-types';

const sampleManifest: AgentManifest = {
  id: 'test-agent',
  name: 'Test Agent',
  role: 'A test agent.',
  model: 'claude-sonnet-4-20250514',
  autonomyLevel: 2,
  tier: 'worker',
  dailyBudget: 10,
  icon: 'robot',
  accentColor: 'blue',
  useSystemKey: true,
  runtime: {
    maxConcurrency: 1,
    timeout: 300000,
    healthProbe: { enabled: true, interval: 60000, timeout: 10000, smokeCommand: 'echo ok' },
  },
  memory: { provider: 'hybrid', shortTerm: 50, longTerm: true, semantic: true },
  trust: { level: 3, requireApproval: [] },
  mcp: { enabled: true, allowedServers: [], blockedTools: [] },
};

describe('ProbeConfigSchema', () => {
  it('parses default config', () => {
    const cfg = ProbeConfigSchema.parse({});
    expect(cfg.interval).toBe(60000);
    expect(cfg.timeout).toBe(10000);
    expect(cfg.healthyThreshold).toBe(1);
    expect(cfg.degradedThreshold).toBe(2);
    expect(cfg.consecutiveFailures).toBe(3);
  });

  it('parses custom config', () => {
    const cfg = ProbeConfigSchema.parse({ interval: 30000, timeout: 5000, healthyThreshold: 2 });
    expect(cfg.interval).toBe(30000);
    expect(cfg.timeout).toBe(5000);
    expect(cfg.healthyThreshold).toBe(2);
  });

  it('accepts smokeCommand and httpEndpoint', () => {
    const cfg = ProbeConfigSchema.parse({ smokeCommand: 'echo ok', httpEndpoint: 'http://localhost:3000/health' });
    expect(cfg.smokeCommand).toBe('echo ok');
    expect(cfg.httpEndpoint).toBe('http://localhost:3000/health');
  });
});

describe('HealthProbeStore', () => {
  let store: HealthProbeStore;

  beforeEach(() => {
    store = new HealthProbeStore();
  });

  it('returns unknown for missing agent', () => {
    expect(store.getStatus('ghost')).toBe('unknown');
  });

  it('records a result and returns status', () => {
    store.recordResult({
      agentId: 'agent-1',
      status: 'healthy',
      timestamp: Date.now(),
      latencyMs: 15,
    });
    expect(store.getStatus('agent-1')).toBe('healthy');
  });

  it('records unhealthy status', () => {
    store.recordResult({
      agentId: 'agent-1',
      status: 'unhealthy',
      timestamp: Date.now(),
      latencyMs: 5000,
      error: 'timeout',
    });
    expect(store.getStatus('agent-1')).toBe('unhealthy');
  });

  it('overwrites status with latest result', () => {
    store.recordResult({ agentId: 'a', status: 'unhealthy', timestamp: 1, latencyMs: 100 });
    expect(store.getStatus('a')).toBe('unhealthy');
    store.recordResult({ agentId: 'a', status: 'healthy', timestamp: 2, latencyMs: 10 });
    expect(store.getStatus('a')).toBe('healthy');
  });

  it('getHistory returns recent results', () => {
    for (let i = 0; i < 5; i++) {
      store.recordResult({ agentId: 'b', status: 'healthy', timestamp: i, latencyMs: 10 });
    }
    expect(store.getHistory('b', 3).length).toBe(3);
    expect(store.getHistory('b', 10).length).toBe(5);
  });

  it('getHistory returns empty for unknown agent', () => {
    expect(store.getHistory('nobody')).toEqual([]);
  });

  it('getLatestResult returns most recent', () => {
    store.recordResult({ agentId: 'c', status: 'healthy', timestamp: 100, latencyMs: 5 });
    store.recordResult({ agentId: 'c', status: 'degraded', timestamp: 200, latencyMs: 100 });
    const latest = store.getLatestResult('c');
    expect(latest).not.toBeNull();
    expect(latest!.status).toBe('degraded');
    expect(latest!.timestamp).toBe(200);
  });

  it('getLatestResult returns null for unknown', () => {
    expect(store.getLatestResult('nobody')).toBeNull();
  });

  it('getAllStatuses returns all known statuses', () => {
    store.recordResult({ agentId: 'a', status: 'healthy', timestamp: 1, latencyMs: 1 });
    store.recordResult({ agentId: 'b', status: 'unhealthy', timestamp: 2, latencyMs: 1 });
    store.recordResult({ agentId: 'c', status: 'degraded', timestamp: 3, latencyMs: 1 });
    const all = store.getAllStatuses();
    expect(all['a']).toBe('healthy');
    expect(all['b']).toBe('unhealthy');
    expect(all['c']).toBe('degraded');
  });

  it('clear removes agent data', () => {
    store.recordResult({ agentId: 'x', status: 'healthy', timestamp: 1, latencyMs: 1 });
    expect(store.getStatus('x')).toBe('healthy');
    store.clear('x');
    expect(store.getStatus('x')).toBe('unknown');
  });

  it('clearAll removes everything', () => {
    store.recordResult({ agentId: 'a', status: 'healthy', timestamp: 1, latencyMs: 1 });
    store.recordResult({ agentId: 'b', status: 'unhealthy', timestamp: 2, latencyMs: 1 });
    store.clearAll();
    expect(store.getStatus('a')).toBe('unknown');
    expect(store.getStatus('b')).toBe('unknown');
  });

  it('caps history at MAX_HISTORY', () => {
    for (let i = 0; i < 150; i++) {
      store.recordResult({ agentId: 'lots', status: 'healthy', timestamp: i, latencyMs: 1 });
    }
    expect(store.getHistory('lots', 200).length).toBe(100);
  });
});

describe('HealthProbeRunner', () => {
  let store: HealthProbeStore;
  let runner: HealthProbeRunner;

  beforeEach(() => {
    store = new HealthProbeStore();
    runner = new HealthProbeRunner(store);
  });

  afterEach(() => {
    runner.stopAll();
  });

  it('runSmokeCheck succeeds for valid command', async () => {
    const result = await runner.runSmokeCheck('echo ok', 5000);
    expect(result.ok).toBe(true);
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it('runSmokeCheck fails for invalid command', async () => {
    const result = await runner.runSmokeCheck('_nonexistent_command_xyz_', 5000);
    expect(result.ok).toBe(false);
  });

  it('runSmokeCheck respects timeout', async () => {
    const result = await runner.runSmokeCheck('ping -n 10 localhost', 100);
    expect(result.ok).toBe(false);
  });

  it('evaluateAgent runs smoke check from manifest', async () => {
    const result = await runner.evaluateAgent(sampleManifest);
    expect(result.agentId).toBe('test-agent');
    expect(result.status).toBe('healthy');
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it('evaluateAgent returns unhealthy for bad command', async () => {
    const badManifest: AgentManifest = {
      ...sampleManifest,
      id: 'bad-agent',
      runtime: { maxConcurrency: 1, timeout: 300000, healthProbe: { enabled: true, interval: 60000, timeout: 5000, smokeCommand: '_bad_command_' } },
    };
    const result = await runner.evaluateAgent(badManifest);
    expect(result.agentId).toBe('bad-agent');
    expect(result.status).toBe('unhealthy');
  });

  it('evaluateAgent records result in store', async () => {
    await runner.evaluateAgent(sampleManifest);
    const status = store.getStatus('test-agent');
    expect(status).toBe('healthy');
  });

  it('evaluateAgent handles missing smoke command gracefully', async () => {
    const noSmoke: AgentManifest = {
      ...sampleManifest,
      id: 'no-smoke',
    };
    const result = await runner.evaluateAgent(noSmoke, { smokeCommand: 'echo hello' });
    expect(result.status).toBe('healthy');
  });

  it('startPeriodicCheck runs health check on interval', async () => {
    let callCount = 0;
    runner.startPeriodicCheck('periodic-agent', async () => {
      callCount++;
      return { ok: true, latencyMs: 5 };
    }, 50, ProbeConfigSchema.parse({}));
    await new Promise((r) => setTimeout(r, 120));
    expect(callCount).toBeGreaterThanOrEqual(2);
    runner.stopPeriodicCheck('periodic-agent');
  });

  it('stopPeriodicCheck stops health check', async () => {
    let callCount = 0;
    runner.startPeriodicCheck('stop-agent', async () => {
      callCount++;
      return { ok: true, latencyMs: 5 };
    }, 50, ProbeConfigSchema.parse({}));
    await new Promise((r) => setTimeout(r, 60));
    runner.stopPeriodicCheck('stop-agent');
    const before = callCount;
    await new Promise((r) => setTimeout(r, 100));
    expect(callCount).toBe(before);
  });

  it('stopAll stops all intervals', async () => {
    let callCount = 0;
    runner.startPeriodicCheck('a', async () => { callCount++; return { ok: true, latencyMs: 1 }; }, 50, ProbeConfigSchema.parse({}));
    runner.startPeriodicCheck('b', async () => { callCount++; return { ok: true, latencyMs: 1 }; }, 50, ProbeConfigSchema.parse({}));
    await new Promise((r) => setTimeout(r, 60));
    runner.stopAll();
    const before = callCount;
    await new Promise((r) => setTimeout(r, 100));
    expect(callCount).toBe(before);
  });

  it('periodic check stores unhealthy result on failure', async () => {
    runner.startPeriodicCheck('fail-agent', async () => {
      throw new Error('check failed');
    }, 50, ProbeConfigSchema.parse({}));
    await new Promise((r) => setTimeout(r, 60));
    const status = store.getStatus('fail-agent');
    expect(status).toBe('unhealthy');
    runner.stopPeriodicCheck('fail-agent');
  });

  it('getStore returns the store', () => {
    expect(runner.getStore()).toBe(store);
  });
});
