import { describe, test, expect, beforeAll, afterAll, beforeEach, vi } from 'bun:test';
import { join } from 'path';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'fs';

const TEST_DIR = join('/tmp', '.business-os-test-backup');

// Override config data directory at module load-time so all subsequent
// require('./config') calls use the test directory — no vi.mock needed.
const { setDataDirOverride } = require('../config');
setDataDirOverride(join(TEST_DIR, '.business-os'));

function cleanAll() {
  try { rmSync(TEST_DIR, { recursive: true, force: true }); } catch {}
}

function ensureDirs() {
  for (const sub of ['config', 'data', 'vectors', 'keys', 'logs', 'backups']) {
    const d = join(TEST_DIR, '.business-os', sub);
    if (!existsSync(d)) mkdirSync(d, { recursive: true });
  }
}

describe('Backup & Disaster Recovery', () => {

  beforeAll(() => {
    cleanAll();
    ensureDirs();
  });

  beforeEach(() => {
    cleanAll();
    ensureDirs();
    const { initDataDir } = require('../config');
    initDataDir();
  });

  afterAll(() => {
    cleanAll();
  });

  // --- Config Storage (self-contained, no backup file needed) ---

  test('readBackupStorageConfig returns defaults when no file', () => {
    const { readBackupStorageConfig } = require('../backup');
    const cfg = readBackupStorageConfig();
    expect(cfg.provider).toBe('none');
    expect(cfg.bucket).toBe('');
  });

  test('writeBackupStorageConfig persists values', () => {
    const { readBackupStorageConfig, writeBackupStorageConfig } = require('../backup');
    writeBackupStorageConfig({ provider: 'r2', bucket: 'my-bucket' });
    const cfg = readBackupStorageConfig();
    expect(cfg.provider).toBe('r2');
    expect(cfg.bucket).toBe('my-bucket');
  });

  test('writeBackupStorageConfig partial update keeps others', () => {
    const { readBackupStorageConfig, writeBackupStorageConfig } = require('../backup');
    writeBackupStorageConfig({ provider: 'b2' });
    const cfg = readBackupStorageConfig();
    expect(cfg.provider).toBe('b2');
    expect(cfg.endpoint).toBe('');
  });

  // --- Schedule (self-contained) ---

  test('readBackupSchedule returns defaults when no file', () => {
    const { readBackupSchedule } = require('../backup');
    const s = readBackupSchedule();
    expect(s.enabled).toBeFalse();
    expect(s.intervalHours).toBe(24);
    expect(s.retentionCount).toBe(30);
  });

  test('writeBackupSchedule persists and computes nextRun', () => {
    const { readBackupSchedule, writeBackupSchedule } = require('../backup');
    writeBackupSchedule({ enabled: true, intervalHours: 12 });
    const s = readBackupSchedule();
    expect(s.enabled).toBeTrue();
    expect(s.intervalHours).toBe(12);
    expect(s.nextRun).toBeTruthy();
  });

  test('writeBackupSchedule with disabled clears nextRun', () => {
    const { readBackupSchedule, writeBackupSchedule } = require('../backup');
    writeBackupSchedule({ enabled: false });
    const s = readBackupSchedule();
    expect(s.nextRun).toBeNull();
  });

  // --- getBackupPath / getBackupTimestamp ---

  test('getBackupPath returns null for nonexistent file', () => {
    const { getBackupPath } = require('../backup');
    expect(getBackupPath('nonexistent.bos-backup')).toBeNull();
  });

  test('getBackupTimestamp returns null for nonexistent file', () => {
    const { getBackupTimestamp } = require('../backup');
    expect(getBackupTimestamp('nonexistent.bos-backup')).toBeNull();
  });

  // --- listBackups ---

  test('listBackups returns empty when no backups', () => {
    const { listBackups } = require('../backup');
    expect(listBackups()).toEqual([]);
  });

  // --- createBackup (needs some data files) ---

  test('createBackup succeeds and returns path, hash, and size', async () => {
    writeFileSync(join(TEST_DIR, '.business-os', 'config', 'test.txt'), 'hello backup', 'utf-8');
    writeFileSync(join(TEST_DIR, '.business-os', 'keys', 'master.key'), 'ab'.repeat(32), 'utf-8');
    writeFileSync(join(TEST_DIR, '.business-os', 'vectors', 'vec1.bin'), 'vector data', 'utf-8');

    const { createBackup } = require('../backup');
    const result = await createBackup();
    expect(result.path).toContain('.bos-backup');
    expect(result.hash.length).toBe(64);
    expect(result.size).toBeGreaterThan(100);
    expect(existsSync(result.path)).toBeTrue();
  });

  test('createBackup with empty data dir still succeeds', async () => {
    const { createBackup } = require('../backup');
    const result = await createBackup();
    expect(result.path).toContain('.bos-backup');
    expect(result.size).toBeGreaterThan(50);
  });

  // --- verifyBackup ---

  test('verifyBackup confirms valid backup', async () => {
    const { createBackup, verifyBackup } = require('../backup');
    const backup = await createBackup();
    const name = require('path').basename(backup.path);
    const result = verifyBackup(name);
    expect(result.ok).toBeTrue();
    expect(result.details?.hashVerified).toBeTrue();
    expect(result.details?.decryptable).toBeTrue();
  });

  test('verifyBackup fails for nonexistent file', () => {
    const { verifyBackup } = require('../backup');
    const result = verifyBackup('ghost.bos-backup');
    expect(result.ok).toBeFalse();
    expect(result.error).toContain('not found');
  });

  test('verifyBackup identifies corrupted hash', async () => {
    const { createBackup } = require('../backup');
    const backup = await createBackup();
    const raw = require('fs').readFileSync(backup.path);
    const corrupted = Buffer.from(raw.slice(0, -10) + 'X'.repeat(10));
    require('fs').writeFileSync(backup.path, corrupted);
    const name = require('path').basename(backup.path);
    const { verifyBackup } = require('../backup');
    const result = verifyBackup(name);
    expect(result.ok).toBeFalse();
  });

  test('verifyBackup returns details for valid backup', async () => {
    const { createBackup, verifyBackup } = require('../backup');
    const backup = await createBackup();
    const name = require('path').basename(backup.path);
    const result = verifyBackup(name);
    expect(result.details?.size).toBeTruthy();
    expect(result.details?.hash).toBeTruthy();
    expect(result.details?.lastModified).toBeTruthy();
  });

  // --- listBackups after creation ---

  test('listBackups includes newly created backup', async () => {
    const { createBackup, listBackups } = require('../backup');
    await createBackup();
    const list = listBackups();
    expect(list.length).toBeGreaterThanOrEqual(1);
    expect(list[0].name).toContain('.bos-backup');
    expect(list[0].size).toBeTruthy();
    expect(list[0].hash.length).toBe(12);
  });

  test('listBackups returns multiple backups', async () => {
    const { createBackup, listBackups } = require('../backup');
    await createBackup();
    await createBackup();
    const list = listBackups();
    expect(list.length).toBeGreaterThanOrEqual(2);
  });

  // --- cleanupOldBackups ---

  test('cleanupOldBackups removes excess backups beyond retention', async () => {
    const { createBackup, cleanupOldBackups, listBackups } = require('../backup');
    for (let i = 0; i < 5; i++) {
      await createBackup();
    }
    const deleted = cleanupOldBackups(2);
    expect(deleted).toBeGreaterThanOrEqual(3);
    const list = listBackups();
    expect(list.length).toBeLessThanOrEqual(2);
  });

  test('cleanupOldBackups does nothing if under retention', async () => {
    const { createBackup, cleanupOldBackups } = require('../backup');
    await createBackup();
    const deleted = cleanupOldBackups(10);
    expect(deleted).toBe(0);
  });

  // --- getBackupHealth ---

  test('getBackupHealth reflects backup state', async () => {
    const { getBackupHealth } = require('../backup');
    const health = getBackupHealth();
    expect(typeof health.healthy).toBe('boolean');
    expect(typeof health.totalBackups).toBe('number');
    expect(typeof health.encrypted).toBe('boolean');
  });

  test('getBackupHealth reports healthy after backup', async () => {
    const { createBackup, getBackupHealth } = require('../backup');
    await createBackup();
    const health = getBackupHealth();
    expect(health.healthy).toBeTrue();
    expect(health.totalBackups).toBeGreaterThanOrEqual(1);
    expect(health.lastBackup).toBeTruthy();
  });

  // --- startBackupScheduler / stopBackupScheduler ---

  test('stopBackupScheduler does not throw when not running', () => {
    const { stopBackupScheduler } = require('../backup');
    expect(() => stopBackupScheduler()).not.toThrow();
  });

});
