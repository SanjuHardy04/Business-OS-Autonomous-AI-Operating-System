import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import { join } from 'path';
import { existsSync, mkdirSync, rmSync } from 'fs';
import { homedir } from 'os';
import {
  getApp, getAllApps, registerApp, updateApp, deleteApp,
  getAppByApiKey, updateAppStatus, recordEvent, getEvents, getEventsByApp,
  addToDlq, getDlqEntries, resolveDlqEntry,
  recordCommand, getCommands,
  getConfig, updateConfig,
  getHealth, resetContractData, invalidateCaches,
} from '../store';
import {
  AppRegistrationSchema, UniversalEvent, Command, DlqEntry,
  generateAppId, generateApiKey, generateEventId, generateCommandId, generateDlqId,
} from '../types';

const TEST_DIR = join(homedir(), '.business-os-test-contract');

function createTestApp(overrides?: Record<string, unknown>) {
  const now = new Date().toISOString();
  return AppRegistrationSchema.parse({
    id: generateAppId(),
    name: 'Test App',
    appUrl: 'https://test-app.com',
    apiKey: generateApiKey(),
    manifest: { events: ['payment.succeeded'], commands: [] },
    status: 'active',
    createdAt: now,
    updatedAt: now,
    lastEventAt: null,
    eventCount: 0,
    ...overrides,
  });
}

describe('Contract Store', () => {
  beforeAll(() => {
    process.env.BUSINESS_OS_DIR = TEST_DIR;
    if (!existsSync(TEST_DIR)) mkdirSync(TEST_DIR, { recursive: true });
  });

  afterAll(() => {
    try { rmSync(TEST_DIR, { recursive: true, force: true }); } catch {}
  });

  test('register and list apps', () => {
    const app = createTestApp();
    registerApp(app);
    const all = getAllApps();
    expect(all.length).toBeGreaterThanOrEqual(1);
    expect(all.some(a => a.id === app.id)).toBe(true);
    expect(getApp(app.id)).toBeDefined();
    expect(getApp('nonexistent')).toBeUndefined();
  });

  test('get app by api key', () => {
    const app = createTestApp();
    registerApp(app);
    const found = getAppByApiKey(app.apiKey);
    expect(found).toBeDefined();
    expect(found!.id).toBe(app.id);
    expect(getAppByApiKey('invalid_key')).toBeUndefined();
  });

  test('update app', async () => {
    const app = createTestApp();
    registerApp(app);
    const updated = await updateApp(app.id, { name: 'Updated App' });
    expect(updated).not.toBeNull();
    expect(updated!.name).toBe('Updated App');
    expect(updated!.updatedAt).not.toBe(app.updatedAt);
    const notFound = await updateApp('nonexistent', { name: 'Nope' });
    expect(notFound).toBeNull();
  });

  test('update app status', async () => {
    const app = createTestApp();
    registerApp(app);
    const ok = await updateAppStatus(app.id, 'paused');
    expect(ok).toBe(true);
    const reloaded = getApp(app.id);
    expect(reloaded!.status).toBe('paused');
    const fail = await updateAppStatus('nonexistent', 'active');
    expect(fail).toBe(false);
  });

  test('delete app', async () => {
    const app = createTestApp();
    registerApp(app);
    const ok = await deleteApp(app.id);
    expect(ok).toBe(true);
    expect(getApp(app.id)).toBeUndefined();
    const fail = await deleteApp('nonexistent');
    expect(fail).toBe(false);
  });

  test('record and get events', async () => {
    const app = createTestApp();
    registerApp(app);
    const event: UniversalEvent = {
      id: generateEventId(),
      appId: app.id,
      appName: app.name,
      type: 'payment.succeeded',
      timestamp: new Date().toISOString(),
      payload: { amount: 100, currency: 'USD' },
      originalType: 'payment.succeeded',
      size: 64,
      translated: true,
    };
    const ok = await recordEvent(event);
    expect(ok).toBe(true);
    const events = getEvents(10);
    expect(events.some(e => e.id === event.id)).toBe(true);
    const appEvents = getEventsByApp(app.id, 10);
    expect(appEvents.some(e => e.id === event.id)).toBe(true);
  });

  test('add to dlq and resolve', async () => {
    const app = createTestApp();
    registerApp(app);
    const command: Command = {
      id: generateCommandId(),
      appId: app.id,
      command: 'update_price',
      params: { price: 29 },
      issuedBy: 'test',
      issuedAt: new Date().toISOString(),
      status: 'failed',
      retryCount: 3,
      lastError: 'Connection refused',
      governancePassed: true,
      policyPassed: true,
    };
    const dlqEntry: DlqEntry = {
      id: generateDlqId(),
      command,
      failedAt: new Date().toISOString(),
      failedAfterRetries: 3,
      lastError: 'Connection refused',
      resolved: false,
      resolvedAt: null,
    };
    const ok = await addToDlq(dlqEntry);
    expect(ok).toBe(true);
    const unresolved = getDlqEntries(false);
    expect(unresolved.some(e => e.id === dlqEntry.id)).toBe(true);
    const resolved = await resolveDlqEntry(dlqEntry.id);
    expect(resolved).toBe(true);
    const afterResolve = getDlqEntries(false);
    expect(afterResolve.some(e => e.id === dlqEntry.id)).toBe(false);
  });

  test('record and get commands', async () => {
    const app = createTestApp();
    registerApp(app);
    const cmd: Command = {
      id: generateCommandId(),
      appId: app.id,
      command: 'update_price',
      params: { price: 49 },
      issuedBy: 'test',
      issuedAt: new Date().toISOString(),
      status: 'pending',
      retryCount: 0,
      lastError: null,
      governancePassed: true,
      policyPassed: true,
    };
    const ok = await recordCommand(cmd);
    expect(ok).toBe(true);
    const cmds = getCommands(app.id);
    expect(cmds.some(c => c.id === cmd.id)).toBe(true);
  });

  test('config get and update', () => {
    const config = getConfig();
    expect(config.rateLimitMaxPerSecond).toBe(100);
    const updated = updateConfig({ rateLimitMaxPerSecond: 200 });
    expect(updated.rateLimitMaxPerSecond).toBe(200);
    expect(getConfig().rateLimitMaxPerSecond).toBe(200);
  });

  test('health returns ok', () => {
    const health = getHealth();
    expect(health.status).toBe('ok');
    expect(health.appsRegistered).toBeGreaterThanOrEqual(0);
    expect(health.eventsReceived).toBeGreaterThanOrEqual(0);
  });

  test('invalidate caches', () => {
    expect(() => invalidateCaches()).not.toThrow();
  });

  test('reset contract data', async () => {
    const ok = await resetContractData();
    expect(ok).toBe(true);
    expect(getAllApps().length).toBe(0);
  });
});
