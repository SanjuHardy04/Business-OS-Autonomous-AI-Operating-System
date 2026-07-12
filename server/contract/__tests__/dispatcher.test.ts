import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import { join } from 'path';
import { existsSync, mkdirSync, rmSync } from 'fs';
import { homedir } from 'os';
import { dispatchCommand } from '../dispatcher';
import { registerApp, resetContractData } from '../store';
import { AppRegistrationSchema, generateAppId, generateApiKey } from '../types';

const TEST_DIR = join(homedir(), '.business-os-test-dispatcher');

function createTestApp() {
  const now = new Date().toISOString();
  const app = AppRegistrationSchema.parse({
    id: generateAppId(),
    name: 'Dispatcher Test App',
    appUrl: 'https://dispatcher-test.com',
    apiKey: generateApiKey(),
    manifest: { events: ['payment.succeeded'], commands: ['update_price', 'toggle_feature'] },
    status: 'active',
    createdAt: now,
    updatedAt: now,
    lastEventAt: null,
    eventCount: 0,
  });
  registerApp(app);
  return app;
}

describe('Dispatcher', () => {
  beforeAll(() => {
    process.env.BUSINESS_OS_DIR = TEST_DIR;
    if (!existsSync(TEST_DIR)) mkdirSync(TEST_DIR, { recursive: true });
  });

  afterAll(() => {
    try { rmSync(TEST_DIR, { recursive: true, force: true }); } catch {}
  });

  test('rejects dispatch to nonexistent app', async () => {
    const result = await dispatchCommand({
      appId: 'nonexistent',
      command: 'update_price',
      issuedBy: 'test',
    });
    expect(result.ok).toBe(false);
    expect(result.error).toContain('not found');
  });

  test('rejects unsupported command type', async () => {
    const app = createTestApp();
    const result = await dispatchCommand({
      appId: app.id,
      command: 'send_broadcast',
      issuedBy: 'test',
    });
    expect(result.ok).toBe(false);
    expect(result.error).toContain('not in app manifest');
  });

  test('creates command record for valid dispatch', async () => {
    const app = createTestApp();
    const result = await dispatchCommand({
      appId: app.id,
      command: 'update_price',
      params: { price: 29.99 },
      issuedBy: 'test',
    });
    expect(result.command).toBeDefined();
    expect(result.command!.appId).toBe(app.id);
    expect(result.command!.command).toBe('update_price');
    expect(result.command!.issuedBy).toBe('test');
  });
});
