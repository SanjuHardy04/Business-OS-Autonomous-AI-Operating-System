import { describe, test, expect, beforeEach, afterEach, mock } from 'bun:test';
import { TunnelEngine, type SpawnFn } from '../tunnel-engine';
import { resetStore, createTunnel, getTunnel, listTunnels, getTunnelCount } from '../tunnel-store';

describe('TunnelEngine', () => {
  let engine: TunnelEngine;
  let mockSpawn: ReturnType<typeof mock>;
  let spawnedProcesses: Array<{
    pid: number;
    killed: boolean;
    stdout: { on: any };
    stderr: { on: any };
    on: any;
    kill: any;
    _emit: (event: string, ...args: any[]) => void;
    _listeners: Map<string, Set<(...args: any[]) => void>>;
  }>;

  function makeMockProcess(pid: number) {
    const listeners = new Map<string, Set<(...args: any[]) => void>>();
    const proc = {
      pid,
      killed: false,
      stdout: { on: mock(() => {}) },
      stderr: { on: mock(() => {}) },
      on: mock((event: string, cb: (...args: any[]) => void) => {
        if (!listeners.has(event)) listeners.set(event, new Set());
        listeners.get(event)!.add(cb);
      }),
      kill: mock((signal?: string) => {
        proc.killed = true;
        const exitListeners = listeners.get('exit') ?? new Set();
        for (const cb of exitListeners) cb(0, null);
      }),
      _emit(event: string, ...args: any[]) {
        const set = listeners.get(event);
        if (set) for (const cb of set) cb(...args);
      },
      _listeners: listeners,
    };
    return proc;
  }

  beforeEach(() => {
    resetStore();
    spawnedProcesses = [];

    mockSpawn = mock((cmd: string, args: readonly string[], options?: any) => {
      const pid = 10000 + spawnedProcesses.length;
      const proc = makeMockProcess(pid);
      spawnedProcesses.push(proc);
      return proc;
    });

    engine = new TunnelEngine({
      spawn: mockSpawn as unknown as SpawnFn,
      createConnection: () => {
        const socket = {
          on: mock((event: string, cb: (...args: any[]) => void) => {
            // Simulate port free — connection fails (ECONNREFUSED)
            if (event === 'error') setTimeout(() => cb(new Error('connect ECONNREFUSED 127.0.0.1:19999')), 0);
          }),
          destroy: mock(() => {}),
        } as any;
        return socket;
      },
      which: mock(() => '/usr/bin/ssh'),
    });
  });

  afterEach(() => {
    engine.cleanupAll();
  });

  test('isSshAvailable returns true when ssh is in PATH', () => {
    expect(engine.isSshAvailable()).toBe(true);
  });

  test('checkPort returns true for an available port', async () => {
    const available = await engine.checkPort(19999, '127.0.0.1');
    expect(available).toBe(true);
  });

  test('startTunnel spawns SSH process and returns tunnel record', async () => {
    const record = await engine.startTunnel('agent-1', { agentId: 'agent-1', port: 3000 });
    expect(record).toBeDefined();
    expect(record.status).toBe('running');
    expect(record.pid).toBeGreaterThan(0);
    expect(mockSpawn).toHaveBeenCalledTimes(1);
  });

  test('startTunnel with port conflict returns error', async () => {
    engine = new TunnelEngine({
      spawn: mockSpawn as unknown as SpawnFn,
      createConnection: () => {
        // Simulate port in use — connection succeeds
        const socket = {
          on: mock((event: string, cb: (...args: any[]) => void) => {
            if (event === 'connect') setTimeout(() => cb(), 0);
          }),
          destroy: mock(() => {}),
        } as any;
        return socket;
      },
      which: mock(() => '/usr/bin/ssh'),
    });

    const record = await engine.startTunnel('agent-1', { agentId: 'agent-1', port: 3000 });
    expect(record.status).toBe('error');
    expect(record.errorMessage).toMatch(/port.*in use|Conflict/i);
    expect(mockSpawn).toHaveBeenCalledTimes(0);
  });

  test('stopTunnel kills SSH process and updates store', async () => {
    await engine.startTunnel('agent-1', { agentId: 'agent-1', port: 3000 });
    expect(getTunnelCount()).toBe(1);

    const stopped = await engine.stopTunnel('agent-1');
    expect(stopped).toBe(true);
    const record = getTunnel('agent-1');
    expect(record!.status).toBe('stopped');
  });

  test('stopTunnel returns false for non-existent agent', async () => {
    const result = await engine.stopTunnel('no-such-agent');
    expect(result).toBe(false);
  });

  test('stopTunnel handles process without pid gracefully', async () => {
    createTunnel({ agentId: 'orphan', port: 3000 });
    const result = await engine.stopTunnel('orphan');
    expect(result).toBe(true);
    expect(getTunnel('orphan')!.status).toBe('stopped');
  });

  test('getTunnelStatus returns current status', async () => {
    await engine.startTunnel('agent-1', { agentId: 'agent-1', port: 3000 });
    const status = engine.getTunnelStatus('agent-1');
    expect(status).toBe('running');
  });

  test('getTunnelStatus returns undefined for unknown agent', () => {
    expect(engine.getTunnelStatus('no-such-agent')).toBeUndefined();
  });

  test('listActiveTunnels returns running tunnels only', async () => {
    await engine.startTunnel('agent-1', { agentId: 'agent-1', port: 3000 });
    await engine.startTunnel('agent-2', { agentId: 'agent-2', port: 3001 });
    await engine.stopTunnel('agent-1');

    const active = engine.listActiveTunnels();
    expect(active).toHaveLength(1);
    expect(active[0].agentId).toBe('agent-2');
  });

  test('double start for same agent replaces tunnel', async () => {
    await engine.startTunnel('agent-1', { agentId: 'agent-1', port: 3000 });
    const firstPid = getTunnel('agent-1')!.pid;

    await engine.startTunnel('agent-1', { agentId: 'agent-1', port: 4000 });
    const secondPid = getTunnel('agent-1')!.pid;
    expect(secondPid).not.toBe(firstPid);
    expect(listTunnels()).toHaveLength(1);
  });

  test('reconnectTunnel increments attempt count', async () => {
    await engine.startTunnel('agent-1', { agentId: 'agent-1', port: 3000 });
    const result = await engine.reconnectTunnel('agent-1');
    expect(result.status).toBe('running');
    const record = getTunnel('agent-1');
    expect(record!.reconnectAttempts).toBe(1);
  });

  test('reconnectTunnel returns error for non-existent agent', async () => {
    const result = await engine.reconnectTunnel('no-such-agent');
    expect(result.status).toBe('error');
  });

  test('cleanupAll stops all tunnels', async () => {
    await engine.startTunnel('agent-1', { agentId: 'agent-1', port: 3000 });
    await engine.startTunnel('agent-2', { agentId: 'agent-2', port: 3001 });
    engine.cleanupAll();
    expect(getTunnelCount()).toBe(0);
  });

  test('process exit triggers auto-reconnect when running', async () => {
    const records: any[] = [];
    engine.onStatusChange((r) => records.push({ agentId: r.agentId, status: r.status }));

    await engine.startTunnel('agent-1', { agentId: 'agent-1', port: 3000 });
    const proc = spawnedProcesses[0];

    // Simulate unexpected process exit
    proc._emit('exit', 1, null);

    // Allow async reconnection to happen
    await Bun.sleep(50);

    const record = getTunnel('agent-1');
    expect(record).toBeDefined();
    // Should have attempted reconnect (either running or reconnecting)
    expect(record!.reconnectAttempts).toBeGreaterThanOrEqual(1);
  });

  test('max reconnect attempts does not loop infinitely', async () => {
    await engine.startTunnel('agent-1', { agentId: 'agent-1', port: 3000 });
    const proc = spawnedProcesses[0];

    // Simulate repeated exits
    for (let i = 0; i < 10; i++) {
      proc._emit('exit', 1, null);
      await Bun.sleep(10);
    }

    const record = getTunnel('agent-1');
    expect(record).toBeDefined();
    expect(record!.reconnectAttempts).toBeLessThanOrEqual(5);
  });
});
