import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import { join } from 'path';
import { existsSync, mkdirSync, rmSync } from 'fs';
import { homedir } from 'os';
import { registerApp, getAllApps, resetContractData } from '../store';
import { AppRegistrationSchema, generateAppId, generateApiKey, generateCommandId } from '../types';

const TEST_DIR = join(homedir(), '.business-os-test-routes');

function createTestApp() {
  const now = new Date().toISOString();
  const app = AppRegistrationSchema.parse({
    id: generateAppId(),
    name: 'Routes Test App',
    appUrl: 'https://routes-test.com',
    apiKey: generateApiKey(),
    manifest: { events: ['payment.succeeded'], commands: ['update_price'] },
    status: 'active',
    createdAt: now,
    updatedAt: now,
    lastEventAt: null,
    eventCount: 0,
  });
  registerApp(app);
  return app;
}

describe('Contract Routes (store-level integration)', () => {
  beforeAll(() => {
    process.env.BUSINESS_OS_DIR = TEST_DIR;
    if (!existsSync(TEST_DIR)) mkdirSync(TEST_DIR, { recursive: true });
  });

  afterAll(() => {
    try { rmSync(TEST_DIR, { recursive: true, force: true }); } catch {}
  });

  test('GET /contract returns all apps', () => {
    createTestApp();
    const result = getAllApps();
    expect(Array.isArray(result)).toBe(true);
    expect(result.length).toBeGreaterThanOrEqual(1);
  });

  test('GET /contract/health returns healthy', () => {
    const { getHealth } = require('../store');
    const health = getHealth();
    expect(health.status).toBe('ok');
    expect(typeof health.appsRegistered).toBe('number');
    expect(typeof health.eventsReceived).toBe('number');
    expect(typeof health.commandsSent).toBe('number');
    expect(typeof health.dlqCount).toBe('number');
  });
});
