import { spawn } from 'node:child_process';
import { SandboxContext, SandboxViolationError } from './sandbox-types';
import { detectShellInjection } from './runner';

const SENSITIVE_ENV_PATTERNS = [
  /TOKEN/i,
  /SECRET/i,
  /KEY/i,
  /PASSWORD/i,
  /PASSWD/i,
  /^AUTH/i,
  /CREDENTIAL/i,
  /BEARER/i,
];

function isSensitiveEnvVar(name: string): boolean {
  return SENSITIVE_ENV_PATTERNS.some(p => p.test(name));
}

export function envFilter(env: Record<string, string | undefined>, allowedVars: string[]): Record<string, string> {
  const result: Record<string, string> = {};
  const allowed = new Set(allowedVars);

  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) continue;
    if (allowed.has(key)) {
      result[key] = value;
      continue;
    }
    if (isSensitiveEnvVar(key)) continue;
    result[key] = value;
  }

  return result;
}

export interface SandboxProcessResult {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  signal: string | null;
  durationMs: number;
}

export class SandboxProcess {
  private context: SandboxContext;

  constructor(context: SandboxContext) {
    this.context = context;
  }

  async execute(
    command: string,
    args: string[],
    options?: {
      timeoutMs?: number;
      maxOutputBytes?: number;
      env?: Record<string, string>;
    },
  ): Promise<SandboxProcessResult> {
    const timeoutMs = options?.timeoutMs ?? this.context.config.maxProcessDurationMs;
    const maxOutputBytes = options?.maxOutputBytes ?? this.context.config.maxOutputBytes;

    if (detectShellInjection(command)) {
      throw new SandboxViolationError(
        'injection',
        `Shell injection detected in command: "${command}"`,
        command,
        this.context.agentId,
      );
    }

    for (const arg of args) {
      if (detectShellInjection(arg)) {
        throw new SandboxViolationError(
          'injection',
          `Shell injection detected in argument: "${arg}"`,
          command,
          this.context.agentId,
        );
      }
    }

    const rawEnv = options?.env ?? (process.env as Record<string, string | undefined>);
    const filteredEnv = envFilter(rawEnv, this.context.config.allowedEnvVars);

    const startTime = Date.now();

    return new Promise<SandboxProcessResult>((resolve, reject) => {
      const child = spawn(command, args, {
        env: filteredEnv,
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: timeoutMs,
        windowsHide: true,
      });

      const timeout = setTimeout(() => {
        child.kill('SIGTERM');
        reject(new SandboxViolationError(
          'timeout',
          `Process timeout after ${timeoutMs}ms: "${command}"`,
          command,
          this.context.agentId,
        ));
      }, timeoutMs);

      const stdoutChunks: Buffer[] = [];
      const stderrChunks: Buffer[] = [];
      let stdoutBytes = 0;
      let stderrBytes = 0;

      child.stdout?.on('data', (chunk: Buffer) => {
        if (stdoutBytes < maxOutputBytes) {
          const remaining = maxOutputBytes - stdoutBytes;
          stdoutChunks.push(chunk.subarray(0, remaining));
          stdoutBytes += Math.min(chunk.length, remaining);
        }
      });

      child.stderr?.on('data', (chunk: Buffer) => {
        if (stderrBytes < maxOutputBytes) {
          const remaining = maxOutputBytes - stderrBytes;
          stderrChunks.push(chunk.subarray(0, remaining));
          stderrBytes += Math.min(chunk.length, remaining);
        }
      });

      child.on('error', (err) => {
        clearTimeout(timeout);
        reject(err);
      });

      child.on('close', (exitCode, signal) => {
        clearTimeout(timeout);
        const durationMs = Date.now() - startTime;
        resolve({
          stdout: Buffer.concat(stdoutChunks).toString('utf-8'),
          stderr: Buffer.concat(stderrChunks).toString('utf-8'),
          exitCode,
          signal,
          durationMs,
        });
      });
    });
  }
}
