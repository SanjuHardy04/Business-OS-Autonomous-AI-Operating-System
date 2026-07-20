import { describe, test, expect } from 'bun:test';
import * as path from 'node:path';
import { SandboxProcess, envFilter } from '../sandbox-process';
import { SandboxContext, SandboxViolationError } from '../sandbox-types';
import { DATA_DIR } from '../sandbox-types';

function makeContext(agentId: string, overrides?: Partial<SandboxContext>): SandboxContext {
  return {
    agentId,
    sandboxRoot: path.resolve(DATA_DIR, 'sandboxes', agentId),
    config: {
      enabled: true,
      maxFileBytes: 10 * 1024 * 1024,
      maxProcessDurationMs: 5000,
      maxOutputBytes: 1024,
      allowedEnvVars: [],
      blockPrivateNetwork: true,
      allowedDomains: [],
      quotaMaxBytes: 100 * 1024 * 1024,
    },
    ...overrides,
  };
}

const isWindows = process.platform === 'win32';

describe('SandboxProcess', () => {
  test('executes simple command and returns stdout', async () => {
    const ctx = makeContext('proc-test-simple');
    const sp = new SandboxProcess(ctx);
    const cmd = isWindows ? 'cmd' : 'echo';
    const args = isWindows ? ['/c', 'echo', 'hello'] : ['hello'];
    const result = await sp.execute(cmd, args);
    expect(result.stdout.trim()).toBe('hello');
    expect(result.exitCode).toBe(0);
  });

  test('reports non-zero exit code', async () => {
    const ctx = makeContext('proc-test-fail');
    const sp = new SandboxProcess(ctx);
    const cmd = isWindows ? 'cmd' : 'sh';
    const args = isWindows ? ['/c', 'exit', '42'] : ['-c', 'exit 42'];
    const result = await sp.execute(cmd, args);
    expect(result.exitCode).toBe(42);
  });

  test('throws on shell injection in command', async () => {
    const ctx = makeContext('proc-test-inject');
    const sp = new SandboxProcess(ctx);
    await expect(sp.execute('echo; rm -rf /', [])).rejects.toThrow(SandboxViolationError);
  });

  test('throws on shell injection in arguments', async () => {
    const ctx = makeContext('proc-test-inject-arg');
    const sp = new SandboxProcess(ctx);
    await expect(sp.execute('echo', ['hello', '$(rm -rf /)'])).rejects.toThrow(SandboxViolationError);
  });

  test('timeout kills long-running process', async () => {
    const ctx = makeContext('proc-test-timeout', {
      config: {
        enabled: true,
        maxFileBytes: 10 * 1024 * 1024,
        maxProcessDurationMs: 100,
        maxOutputBytes: 1024,
        allowedEnvVars: [],
        blockPrivateNetwork: true,
        allowedDomains: [],
        quotaMaxBytes: 100 * 1024 * 1024,
      },
    });
    const sp = new SandboxProcess(ctx);
    const cmd = isWindows ? 'ping' : 'sleep';
    const args = isWindows ? ['-n', '60', '127.0.0.1'] : ['60'];
    await expect(sp.execute(cmd, args)).rejects.toThrow(SandboxViolationError);
  }, 10000);

  test('truncates stdout at maxOutputBytes', async () => {
    const ctx = makeContext('proc-test-truncate', {
      config: {
        enabled: true,
        maxFileBytes: 10 * 1024 * 1024,
        maxProcessDurationMs: 5000,
        maxOutputBytes: 10,
        allowedEnvVars: [],
        blockPrivateNetwork: true,
        allowedDomains: [],
        quotaMaxBytes: 100 * 1024 * 1024,
      },
    });
    const sp = new SandboxProcess(ctx);
    const cmd = isWindows ? 'cmd' : 'sh';
    const args = isWindows ? ['/c', 'echo', 'hello-world-big-output'] : ['-c', 'echo hello-world-big-output'];
    const result = await sp.execute(cmd, args);
    expect(result.stdout.length).toBeLessThanOrEqual(20);
  });

  test('envFilter keeps allowed vars', () => {
    const result = envFilter(
      { PATH: '/usr/bin', SAFE_VAR: 'visible', CUSTOM_HOME: '/home' },
      ['PATH'],
    );
    expect(result.PATH).toBe('/usr/bin');
    expect(result.SAFE_VAR).toBe('visible');
    expect(result.CUSTOM_HOME).toBe('/home');
  });

  test('envFilter filters sensitive vars', () => {
    const result = envFilter(
      {
        PATH: '/usr/bin',
        MY_TOKEN: 'should-be-filtered',
        MY_SECRET: 'should-also-be-filtered',
        API_KEY: 'filtered',
        PASSWORD: 'filtered',
      },
      [],
    );
    expect(result.PATH).toBe('/usr/bin');
    expect(result.MY_TOKEN).toBeUndefined();
    expect(result.MY_SECRET).toBeUndefined();
    expect(result.API_KEY).toBeUndefined();
    expect(result.PASSWORD).toBeUndefined();
  });

  test('envFilter skips undefined values', () => {
    const result = envFilter(
      { PATH: '/usr/bin', UNDEFINED_VAR: undefined },
      [],
    );
    expect(result.PATH).toBe('/usr/bin');
    expect(result.UNDEFINED_VAR).toBeUndefined();
  });
});
