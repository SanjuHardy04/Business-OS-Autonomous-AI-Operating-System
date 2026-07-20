import { spawn, type ChildProcess } from 'child_process';
import { createConnection, type Socket } from 'net';
import { execSync } from 'child_process';
import {
  createTunnel,
  updateTunnelStatus,
  getTunnel,
  listTunnels,
  deleteTunnel,
  getStats,
} from './tunnel-store';
import type { TunnelConfigInput, TunnelRecord, TunnelStats } from './tunnel-types';

export interface SpawnFn {
  (command: string, args: readonly string[], options?: any): ChildProcess;
}

export interface ConnFn {
  (port: number, host?: string): Socket;
}

export interface WhichFn {
  (cmd: string): string | null;
}

export interface TunnelEngineDeps {
  spawn?: SpawnFn;
  createConnection?: ConnFn;
  which?: WhichFn;
}

const BACKOFF_BASE_MS = 1000;
const MAX_BACKOFF_MS = 30000;
const MAX_RECONNECT_ATTEMPTS = 5;

const activeProcesses = new Map<string, ChildProcess>();
let statusChangeCallback: ((record: TunnelRecord) => void) | null = null;

function defaultSpawn(cmd: string, args: readonly string[]): ChildProcess {
  return spawn(cmd, args, { stdio: 'ignore', detached: false });
}

function defaultCreateConnection(port: number, host: string): Socket {
  return createConnection(port, host);
}

function defaultWhich(cmd: string): string | null {
  try {
    execSync(process.platform === 'win32' ? `where ${cmd}` : `which ${cmd}`, { stdio: 'pipe' });
    return cmd;
  } catch {
    return null;
  }
}

function backoff(attempt: number): number {
  const ms = Math.min(BACKOFF_BASE_MS * 2 ** attempt, MAX_BACKOFF_MS);
  return ms;
}

export class TunnelEngine {
  private spawn: SpawnFn;
  private createConnection: ConnFn;
  private which: WhichFn;

  constructor(deps?: TunnelEngineDeps) {
    this.spawn = deps?.spawn ?? defaultSpawn;
    this.createConnection = deps?.createConnection ?? defaultCreateConnection;
    this.which = deps?.which ?? defaultWhich;
  }

  isSshAvailable(): boolean {
    return this.which('ssh') !== null;
  }

  checkPort(port: number, host: string = '127.0.0.1'): Promise<boolean> {
    return new Promise((resolve) => {
      const socket = this.createConnection(port, host);
      const onError = () => {
        socket.destroy();
        resolve(true);
      };
      const onConnect = () => {
        socket.destroy();
        resolve(false);
      };
      socket.on('error', onError);
      socket.on('connect', onConnect);
    });
  }

  async startTunnel(agentId: string, config: TunnelConfigInput): Promise<TunnelRecord> {
    const active = activeProcesses.get(agentId);
    if (active) {
      this.killProcess(agentId);
    }

    const port = config.port ?? 3001;
    const host = config.host ?? '127.0.0.1';
    const mode = config.mode ?? 'local';

    const portFree = await this.checkPort(port, host);
    if (!portFree) {
      const record = createTunnel({ ...config, agentId, port, host, mode });
      const errorRecord = updateTunnelStatus(agentId, 'error', {
        errorMessage: `Port ${port} is already in use on ${host}`,
      });
      return errorRecord ?? record;
    }

    const sshHost = config.sshHost ?? 'localhost';
    const sshUser = config.sshUser ?? 'root';
    const localPort = port;
    const remoteHost = 'localhost';
    const remotePort = port;

    const sshArgs: string[] = [
      '-N',
      '-o', 'ServerAliveInterval=15',
      '-o', 'StrictHostKeyChecking=no',
      '-L', `${localPort}:${remoteHost}:${remotePort}`,
      `${sshUser}@${sshHost}`,
    ];

    if (config.keyPath) {
      sshArgs.unshift('-i', config.keyPath);
    }

    const existingRecord = getTunnel(agentId);
    const preserveAttempts = existingRecord?.reconnectAttempts ?? 0;
    const record = createTunnel({ ...config, agentId, port, host, mode });
    if (preserveAttempts > 0) {
      updateTunnelStatus(agentId, 'starting', { reconnectAttempts: preserveAttempts });
    }

    const proc = this.spawn('ssh', sshArgs);

    activeProcesses.set(agentId, proc);
    const pid = proc.pid ?? 0;
    updateTunnelStatus(agentId, 'running', { pid });

    proc.on('exit', (code, signal) => {
      activeProcesses.delete(agentId);
      const current = getTunnel(agentId);
      if (!current) return;

      if (code !== 0 && current.status === 'running') {
        const attempts = current.reconnectAttempts + 1;
        if (attempts <= MAX_RECONNECT_ATTEMPTS) {
          updateTunnelStatus(agentId, 'reconnecting', { reconnectAttempts: attempts });
          const delay = backoff(attempts - 1);
          setTimeout(() => {
            this.startTunnel(agentId, config).catch(() => {});
          }, delay);
        } else {
          updateTunnelStatus(agentId, 'error', {
            errorMessage: `Max reconnect attempts (${MAX_RECONNECT_ATTEMPTS}) exhausted`,
            reconnectAttempts: attempts,
          });
        }
      }
    });

    return getTunnel(agentId) ?? record;
  }

  async stopTunnel(agentId: string): Promise<boolean> {
    const record = getTunnel(agentId);
    if (!record) return false;

    this.killProcess(agentId);
    updateTunnelStatus(agentId, 'stopped');
    return true;
  }

  getTunnelStatus(agentId: string): TunnelRecord['status'] | undefined {
    return getTunnel(agentId)?.status;
  }

  listActiveTunnels(): TunnelRecord[] {
    return listTunnels().filter(r => r.status === 'running');
  }

  async reconnectTunnel(agentId: string): Promise<TunnelRecord> {
    const record = getTunnel(agentId);
    if (!record) {
      return {
        agentId,
        port: 0,
        host: '',
        sshHost: '',
        sshUser: '',
        mode: 'local',
        status: 'error',
        startedAt: new Date().toISOString(),
        reconnectAttempts: 0,
        errorMessage: `No tunnel found for agent "${agentId}"`,
      };
    }

    this.killProcess(agentId);
    const attempts = record.reconnectAttempts + 1;
    updateTunnelStatus(agentId, 'reconnecting', { reconnectAttempts: attempts });

    return this.startTunnel(agentId, record);
  }

  onStatusChange(cb: (record: TunnelRecord) => void): void {
    statusChangeCallback = cb;
  }

  getStats(): TunnelStats {
    return getStats();
  }

  cleanupAll(): void {
    for (const agentId of activeProcesses.keys()) {
      this.killProcess(agentId);
      deleteTunnel(agentId);
    }
    activeProcesses.clear();
  }

  private killProcess(agentId: string): void {
    const proc = activeProcesses.get(agentId);
    if (proc) {
      try {
        proc.kill('SIGTERM');
      } catch {
        // process already dead
      }
      activeProcesses.delete(agentId);
    }
  }
}

export const tunnelEngine = new TunnelEngine();
