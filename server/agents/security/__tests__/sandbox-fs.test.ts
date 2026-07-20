import { describe, test, expect, afterEach, beforeAll, afterAll } from 'bun:test';
import * as path from 'node:path';
import * as fs from 'node:fs/promises';
import { isPathEscaped, resolveSandboxPath, ensureSandboxDir, checkQuota, trackQuotaUsage, resetAllQuotas, getOrCreateQuota, getQuota, resetQuota, SandboxFS } from '../sandbox-fs';
import { SandboxContext, SandboxViolationError } from '../sandbox-types';
import { DATA_DIR } from '../sandbox-types';

function makeContext(agentId: string, overrides?: Partial<SandboxContext>): SandboxContext {
  return {
    agentId,
    sandboxRoot: path.resolve(DATA_DIR, 'sandboxes', agentId),
    config: {
      enabled: true,
      maxFileBytes: 10 * 1024 * 1024,
      maxProcessDurationMs: 30_000,
      maxOutputBytes: 1 * 1024 * 1024,
      allowedEnvVars: [],
      blockPrivateNetwork: true,
      allowedDomains: [],
      quotaMaxBytes: 100 * 1024 * 1024,
    },
    ...overrides,
  };
}

afterEach(() => {
  resetAllQuotas();
});

describe('isPathEscaped', () => {
  const sandboxRoot = path.resolve(DATA_DIR, 'sandboxes', 'test-agent');

  test('normal path inside sandbox is not escaped', () => {
    expect(isPathEscaped('file.txt', sandboxRoot)).toBe(false);
  });

  test('nested path inside sandbox is not escaped', () => {
    expect(isPathEscaped('subdir/file.txt', sandboxRoot)).toBe(false);
  });

  test('dot-slash prefix resolves inside sandbox', () => {
    expect(isPathEscaped('./file.txt', sandboxRoot)).toBe(false);
  });

  test('parent directory traversal is escaped', () => {
    expect(isPathEscaped('../file.txt', sandboxRoot)).toBe(true);
  });

  test('deep parent traversal is escaped', () => {
    expect(isPathEscaped('../../../etc/passwd', sandboxRoot)).toBe(true);
  });

  test('absolute path is escaped', () => {
    expect(isPathEscaped('/etc/passwd', sandboxRoot)).toBe(true);
  });

  test('NUL byte in path is escaped', () => {
    expect(isPathEscaped('file\x00.txt', sandboxRoot)).toBe(true);
  });

  test('empty string is not escaped', () => {
    expect(isPathEscaped('', sandboxRoot)).toBe(false);
  });
});

describe('resolveSandboxPath', () => {
  test('resolves normal path within sandbox', () => {
    const ctx = makeContext('agent-a');
    const result = resolveSandboxPath(ctx, 'file.txt');
    expect(result).toBe(path.join(ctx.sandboxRoot, 'file.txt'));
  });

  test('resolves nested path within sandbox', () => {
    const ctx = makeContext('agent-a');
    const result = resolveSandboxPath(ctx, 'subdir/file.txt');
    expect(result).toBe(path.join(ctx.sandboxRoot, 'subdir', 'file.txt'));
  });

  test('throws on path traversal', () => {
    const ctx = makeContext('agent-a');
    expect(() => resolveSandboxPath(ctx, '../etc/passwd')).toThrow(SandboxViolationError);
  });

  test('throws on absolute path', () => {
    const ctx = makeContext('agent-a');
    expect(() => resolveSandboxPath(ctx, '/etc/passwd')).toThrow(SandboxViolationError);
  });

  test('throws on NUL byte', () => {
    const ctx = makeContext('agent-a');
    expect(() => resolveSandboxPath(ctx, 'file\x00.txt')).toThrow(SandboxViolationError);
  });
});

describe('ensureSandboxDir', () => {
  test('creates sandbox directory', async () => {
    const ctx = makeContext('ensure-dir-test');
    await ensureSandboxDir(ctx);
    const exists = await fs.stat(ctx.sandboxRoot).then(() => true).catch(() => false);
    expect(exists).toBe(true);
    await fs.rmdir(ctx.sandboxRoot).catch(() => {});
  });
});

describe('quota tracking', () => {
  test('checkQuota passes when under limit', () => {
    getOrCreateQuota('quota-agent', 1000);
    expect(() => checkQuota('quota-agent', 500)).not.toThrow();
  });

  test('checkQuota throws when over limit', () => {
    getOrCreateQuota('quota-agent', 1000);
    trackQuotaUsage('quota-agent', 600);
    expect(() => checkQuota('quota-agent', 500)).toThrow(SandboxViolationError);
  });

  test('trackQuotaUsage increments used bytes', () => {
    getOrCreateQuota('quota-agent', 1000);
    trackQuotaUsage('quota-agent', 300);
    trackQuotaUsage('quota-agent', 200);
    const tracker = getQuota('quota-agent');
    expect(tracker?.usedBytes).toBe(500);
  });

  test('checkQuota passes with no tracker', () => {
    expect(() => checkQuota('nonexistent', 500)).not.toThrow();
  });

  test('exact quota boundary does not throw', () => {
    getOrCreateQuota('quota-agent', 1000);
    trackQuotaUsage('quota-agent', 500);
    expect(() => checkQuota('quota-agent', 500)).not.toThrow();
  });

  test('one byte over quota throws', () => {
    getOrCreateQuota('quota-agent', 1000);
    trackQuotaUsage('quota-agent', 1000);
    expect(() => checkQuota('quota-agent', 1)).toThrow(SandboxViolationError);
  });
});

describe('SandboxFS', () => {
  const agentId = 'sandboxfs-test';
  const ctx = makeContext(agentId);
  let sfs: SandboxFS;

  beforeAll(async () => {
    // Clean up any leftover from previous runs
    await fs.rm(ctx.sandboxRoot, { recursive: true, force: true });
    sfs = new SandboxFS(ctx);
    await ensureSandboxDir(ctx);
  });

  afterAll(async () => {
    await fs.rm(ctx.sandboxRoot, { recursive: true, force: true });
    resetQuota(agentId);
  });

  test('writeFile and readFile roundtrip', async () => {
    await sfs.writeFile('hello.txt', 'Hello World');
    const content = await sfs.readFile('hello.txt');
    expect(content).toBe('Hello World');
  });

  test('listFiles returns written files', async () => {
    await sfs.writeFile('list-test.txt', 'list test');
    const files = await sfs.listFiles();
    expect(files).toContain('list-test.txt');
  });

  test('deleteFile removes file', async () => {
    await sfs.writeFile('delete-me.txt', 'to be deleted');
    const existsBefore = await sfs.fileExists('delete-me.txt');
    expect(existsBefore).toBe(true);
    await sfs.deleteFile('delete-me.txt');
    const existsAfter = await sfs.fileExists('delete-me.txt');
    expect(existsAfter).toBe(false);
  });

  test('fileExists returns false for missing file', async () => {
    const exists = await sfs.fileExists('nonexistent.txt');
    expect(exists).toBe(false);
  });

  test('stat returns file metadata', async () => {
    await sfs.writeFile('stat-test.txt', 'stat content');
    const s = await sfs.stat('stat-test.txt');
    expect(s.isFile).toBe(true);
    expect(s.size).toBeGreaterThan(0);
    expect(s.mtimeMs).toBeGreaterThan(0);
  });

  test('writeFile creates nested directories', async () => {
    await sfs.writeFile('nested/subdir/deep.txt', 'deep');
    const exists = await sfs.fileExists('nested/subdir/deep.txt');
    expect(exists).toBe(true);
  });

  test('listFiles on subdirectory', async () => {
    const files = await sfs.listFiles('nested/subdir');
    expect(files).toContain('deep.txt');
  });

  test('readFile throws on traversal', async () => {
    await expect(sfs.readFile('../../../etc/passwd')).rejects.toThrow(SandboxViolationError);
  });

  test('writeFile throws on traversal', async () => {
    await expect(sfs.writeFile('../../../etc/evil.txt', 'evil')).rejects.toThrow(SandboxViolationError);
  });

  test('listFiles throws on traversal', async () => {
    await expect(sfs.listFiles('../..')).rejects.toThrow(SandboxViolationError);
  });

  test('deleteFile throws on traversal', async () => {
    await expect(sfs.deleteFile('../../../etc/passwd')).rejects.toThrow(SandboxViolationError);
  });

  test('writeFile throws when quota exceeded', async () => {
    const smallCtx = makeContext('quota-limited', {
      config: {
        enabled: true,
        maxFileBytes: 10,
        maxProcessDurationMs: 30_000,
        maxOutputBytes: 1000,
        allowedEnvVars: [],
        blockPrivateNetwork: true,
        allowedDomains: [],
        quotaMaxBytes: 10,
      },
    });
    const smallFs = new SandboxFS(smallCtx);
    getOrCreateQuota('quota-limited', 10);
    await smallFs.writeFile('ok.txt', '12345');
    await expect(smallFs.writeFile('too-big.txt', 'this will exceed the limit')).rejects.toThrow(SandboxViolationError);
    resetQuota('quota-limited');
    await fs.rm(smallCtx.sandboxRoot, { recursive: true, force: true }).catch(() => {});
  });

  test('writeFile with Buffer content', async () => {
    const buf = Buffer.from('buffer content', 'utf-8');
    await sfs.writeFile('buffer-test.bin', buf);
    const content = await sfs.readFile('buffer-test.bin');
    expect(content).toBe('buffer content');
  });
});
