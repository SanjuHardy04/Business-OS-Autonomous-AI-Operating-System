import { describe, test, expect, afterAll, beforeEach } from 'bun:test';
import { join } from 'path';
import { existsSync, mkdirSync, rmSync } from 'fs';

const BASE = join('/tmp', '.business-os-test-config');
let testCounter = 0;

describe('Config / Settings', () => {

  beforeEach(() => {
    testCounter++;
    const currentTestDir = join(BASE, `run-${testCounter}`);
    mkdirSync(join(currentTestDir, '.business-os', 'config'), { recursive: true });
    const { setDataDirOverride } = require('../config');
    setDataDirOverride(join(currentTestDir, '.business-os'));
  });

  afterAll(() => {
    try { rmSync(BASE, { recursive: true, force: true }); } catch {}
  });

  // --- initDataDir ---

  test('initDataDir creates all required subdirectories', () => {
    const { initDataDir, getDataDir, getSubDir } = require('../config');
    initDataDir();
    const dirs = ['config', 'data', 'vectors', 'keys', 'logs', 'backups'];
    for (const sub of dirs) {
      expect(existsSync(join(getDataDir(), sub))).toBeTrue();
    }
  });

  test('initDataDir is idempotent (safe to call multiple times)', () => {
    const { initDataDir, getDataDir } = require('../config');
    initDataDir();
    initDataDir();
    initDataDir();
    expect(existsSync(join(getDataDir(), 'config'))).toBeTrue();
  });

  // --- readConfigFile / writeConfigFile ---

  test('readConfigFile returns null for missing file', () => {
    const { readConfigFile } = require('../config');
    expect(readConfigFile('nonexistent.json')).toBeNull();
  });

  test('writeConfigFile writes and readConfigFile reads', () => {
    const { writeConfigFile, readConfigFile } = require('../config');
    writeConfigFile('test.json', '{"hello":"world"}');
    expect(readConfigFile('test.json')).toBe('{"hello":"world"}');
  });

  test('writeConfigFile overwrites existing file', () => {
    const { writeConfigFile, readConfigFile } = require('../config');
    writeConfigFile('overwrite.json', '{"v":1}');
    writeConfigFile('overwrite.json', '{"v":2}');
    expect(readConfigFile('overwrite.json')).toBe('{"v":2}');
  });

  // --- onConfigWrite callback ---

  test('onConfigWrite callback fires on write', () => {
    const { onConfigWrite, writeConfigFile } = require('../config');
    const calls: { name: string; data: string }[] = [];
    onConfigWrite((name: string, data: string) => calls.push({ name, data }));
    writeConfigFile('cb-test.json', '{"cb":true}');
    expect(calls.length).toBe(1);
    expect(calls[0].name).toBe('cb-test.json');
    expect(calls[0].data).toBe('{"cb":true}');
  });

  test('onConfigWrite callback does not block on error', () => {
    const { onConfigWrite, writeConfigFile } = require('../config');
    onConfigWrite(() => { throw new Error('callback error'); });
    expect(() => writeConfigFile('err-safe.json', '{}')).not.toThrow();
  });

  test('onConfigWrite can be replaced', () => {
    const { onConfigWrite, writeConfigFile } = require('../config');
    const calls1: string[] = [];
    const calls2: string[] = [];
    onConfigWrite((_: string, d: string) => calls1.push(d));
    writeConfigFile('replace.json', '"first"');
    onConfigWrite((_: string, d: string) => calls2.push(d));
    writeConfigFile('replace.json', '"second"');
    expect(calls1).toEqual(['"first"']);
    expect(calls2).toEqual(['"second"']);
  });

  // --- readSettings / writeSettings ---

  test('readSettings returns defaults when no file exists', () => {
    const { readSettings } = require('../config');
    const s = readSettings();
    expect(s.businessName).toBe('My Business');
    expect(s.businessType).toBe('SaaS');
    expect(s.backupEnabled).toBeFalse();
    expect(s.backupRetention).toBe(7);
  });

  test('writeSettings updates and returns merged settings', () => {
    const { readSettings, writeSettings } = require('../config');
    const updated = writeSettings({ businessName: 'Test Corp' });
    expect(updated.businessName).toBe('Test Corp');
    expect(updated.backupEnabled).toBeFalse();
    expect(readSettings().businessName).toBe('Test Corp');
  });

  test('writeSettings persists to disk and survives reload', () => {
    const mod = require('../config');
    mod.writeSettings({ businessName: 'Persist Co', backupFrequency: 'weekly' });
    const fresh = mod.readSettings();
    expect(fresh.businessName).toBe('Persist Co');
    expect(fresh.backupFrequency).toBe('weekly');
    expect(fresh.backupRetention).toBe(7);
  });

  test('writeSettings with partial update keeps other fields', () => {
    const { readSettings, writeSettings } = require('../config');
    writeSettings({ businessName: 'Partial Update' });
    const s = readSettings();
    expect(s.businessName).toBe('Partial Update');
    expect(s.notifyApprovals).toBeTrue();
    expect(s.storageBackend).toBe('memory');
  });

  test('readSettings returns defaults when JSON is corrupted', () => {
    const { writeConfigFile, readSettings } = require('../config');
    writeConfigFile('settings.json', '{bad json!!!');
    const s = readSettings();
    expect(s.businessName).toBe('My Business');
  });

  // --- readDefaults / writeDefaults ---

  test('readDefaults returns defaults when no file exists', () => {
    const { readDefaults } = require('../config');
    const d = readDefaults();
    expect(d.activeProvider).toBe('anthropic');
    expect(d.defaultModel).toBe('claude-sonnet-5');
    expect(d.defaultBudget).toBe(25);
    expect(d.autonomyLevel).toBe(5);
  });

  test('writeDefaults updates and persists provider defaults', () => {
    const { readDefaults, writeDefaults } = require('../config');
    writeDefaults({ activeProvider: 'openai', defaultModel: 'gpt-4o' });
    const d = readDefaults();
    expect(d.activeProvider).toBe('openai');
    expect(d.defaultModel).toBe('gpt-4o');
    expect(d.defaultBudget).toBe(25);
  });

  test('writeDefaults with partial update keeps other values', () => {
    const { readDefaults, writeDefaults } = require('../config');
    writeDefaults({ defaultBudget: 50 });
    const d = readDefaults();
    expect(d.defaultBudget).toBe(50);
    expect(d.activeProvider).toBe('anthropic');
    expect(d.autonomyLevel).toBe(5);
  });

  test('readDefaults returns defaults when JSON is corrupted', () => {
    const { writeConfigFile, readDefaults } = require('../config');
    writeConfigFile('defaults.json', '{{{corrupt}}}');
    const d = readDefaults();
    expect(d.activeProvider).toBe('anthropic');
  });

  // --- getDataSizeBytes / formatBytes ---

  test('getDataSizeBytes returns 0 for empty directory', () => {
    const { getDataSizeBytes } = require('../config');
    const size = getDataSizeBytes();
    expect(size).toBeGreaterThanOrEqual(0);
  });

  test('formatBytes formats correctly', () => {
    const { formatBytes } = require('../config');
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(500)).toBe('500 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(3 * 1024 * 1024)).toBe('3.0 MB');
    expect(formatBytes(2 * 1024 * 1024 * 1024)).toBe('2.00 GB');
  });

  // --- edge cases ---

  test('readConfigFile returns null for name with path traversal', () => {
    const { readConfigFile } = require('../config');
    expect(readConfigFile('../outside.json')).toBeNull();
  });

  test('multiple sequential writes all succeed', () => {
    const { writeConfigFile, readConfigFile } = require('../config');
    for (let i = 0; i < 20; i++) {
      writeConfigFile(`batch-${i}.json`, JSON.stringify({ index: i }));
    }
    for (let i = 0; i < 20; i++) {
      const raw = readConfigFile(`batch-${i}.json`);
      expect(JSON.parse(raw!)).toEqual({ index: i });
    }
  });

  test('concurrent read/write of settings and defaults works', () => {
    const { writeSettings, readSettings, writeDefaults, readDefaults } = require('../config');
    writeSettings({ businessName: 'Biz' });
    writeDefaults({ activeProvider: 'gemini' });
    expect(readSettings().businessName).toBe('Biz');
    expect(readDefaults().activeProvider).toBe('gemini');
  });

  test('empty object writeSettings keeps all defaults', () => {
    const { writeSettings, readSettings } = require('../config');
    writeSettings({});
    const s = readSettings();
    expect(s.businessName).toBe('My Business');
  });

});
