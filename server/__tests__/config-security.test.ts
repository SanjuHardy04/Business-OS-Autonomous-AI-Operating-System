import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { join, resolve } from 'path';
import { existsSync, mkdirSync, rmSync, writeFileSync, readFileSync } from 'fs';
import { setDataDirOverride, readConfigFile, writeConfigFile, getDataDir } from '../config';
import { resolveBackupPath } from '../backup';

const TEST_ROOT = join('/tmp', '.business-os-test-security');
const DATA_DIR = join(TEST_ROOT, '.business-os');

beforeAll(() => {
  rmSync(TEST_ROOT, { recursive: true, force: true });
  setDataDirOverride(DATA_DIR);
  mkdirSync(getDataDir(), { recursive: true });
  mkdirSync(join(getDataDir(), 'config'), { recursive: true });
  mkdirSync(join(getDataDir(), 'backups'), { recursive: true });
});

afterAll(() => {
  try {
    rmSync(TEST_ROOT, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
});

describe('P0-D#3 config path traversal — readConfigFile / writeConfigFile', () => {
  it('best case: a safe basename round-trips', () => {
    writeConfigFile('settings.json', 'SOME-DATA');
    expect(readConfigFile('settings.json')).toBe('SOME-DATA');
  });

  it('worst case: absolute path is rejected', () => {
    expect(readConfigFile('/etc/passwd')).toBeNull();
    expect(() => writeConfigFile('/tmp/evil.json', 'x')).toThrow();
  });

  it('worst case: parent traversal (../) is rejected', () => {
    expect(readConfigFile('../../etc/passwd')).toBeNull();
    expect(() => writeConfigFile('../../evil.json', 'x')).toThrow();
  });

  it('edge case: backslash traversal (Windows) is rejected', () => {
    expect(readConfigFile('..\\..\\windows\\win.ini')).toBeNull();
    expect(() => writeConfigFile('..\\evil.json', 'x')).toThrow();
  });

  it('edge case: embedded path separators are rejected', () => {
    expect(readConfigFile('a/b/c.json')).toBeNull();
    expect(() => writeConfigFile('a/b.json', 'x')).toThrow();
  });

  it('edge case: empty name is rejected', () => {
    expect(readConfigFile('')).toBeNull();
    expect(() => writeConfigFile('', 'x')).toThrow();
  });
});

describe('P0-D#4 backup path traversal — resolveBackupPath', () => {
  it('best case: safe name resolves inside the backups dir', () => {
    const p = resolveBackupPath('nightly.backup');
    expect(p).toBeTruthy();
    expect(p).not.toContain('..');
    expect(p!.startsWith(resolve(join(getDataDir(), 'backups')))).toBe(true);
  });

  it('best case: name with dots (but basename) resolves', () => {
    const p = resolveBackupPath('my.config.backup');
    expect(p).toBeTruthy();
    expect(p!.startsWith(resolve(join(getDataDir(), 'backups')))).toBe(true);
  });

  it('worst case: parent traversal returns null', () => {
    expect(resolveBackupPath('../../etc/passwd')).toBeNull();
    expect(resolveBackupPath('..')).toBeNull();
  });

  it('worst case: absolute path returns null', () => {
    expect(resolveBackupPath('/etc/passwd')).toBeNull();
  });

  it('edge case: embedded separators return null', () => {
    expect(resolveBackupPath('a/b.backup')).toBeNull();
    expect(resolveBackupPath('a\\b.backup')).toBeNull();
  });

  it('edge case: empty name returns null', () => {
    expect(resolveBackupPath('')).toBeNull();
  });
});
