import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import { join } from 'path';
import { existsSync, mkdirSync, rmSync } from 'fs';
import { homedir } from 'os';
import {
  registerApp, getAllApps, getApp, updateApp, deleteApp,
  recordEvent, getEvents, addToDlq, getDlqEntries,
  recordCommand, getCommands, getHealth, resetContractData,
} from '../store';
import {
  AppRegistrationSchema, UniversalEvent, Command, DlqEntry,
  generateAppId, generateApiKey, generateEventId, generateCommandId, generateDlqId,
} from '../types';

const TEST_DIR = join(homedir(), '.business-os-test-contract-integration');

describe('Contract Integration', () => {
  beforeAll(() => {
    process.env.BUSINESS_OS_DIR = TEST_DIR;
    if (!existsSync(TEST_DIR)) mkdirSync(TEST_DIR, { recursive: true });
  });

  afterAll(() => {
    try { rmSync(TEST_DIR, { recursive: true, force: true }); } catch {}
  });

  test('full lifecycle: register → update → event → command → dlq → health', async () => {
    const now = new Date().toISOString();

    // 1. Register
    const app = AppRegistrationSchema.parse({
      id: generateAppId(),
      name: 'Integration Test App',
      appUrl: 'https://integration-test.com',
      apiKey: generateApiKey(),
      manifest: { events: ['payment.succeeded', 'user.signed_up'], commands: ['update_price'] },
      status: 'active',
      createdAt: now,
      updatedAt: now,
      lastEventAt: null,
      eventCount: 0,
    });
    registerApp(app);
    let allApps = getAllApps();
    expect(allApps.length).toBe(1);

    // 2. Get by ID
    const fetched = getApp(app.id);
    expect(fetched).not.toBeNull();
    expect(fetched!.name).toBe('Integration Test App');

    // 3. Update
    const updated = await updateApp(app.id, { name: 'Updated Integration App' });
    expect(updated).not.toBeNull();
    expect(updated!.name).toBe('Updated Integration App');

    // 4. Record event
    const event: UniversalEvent = {
      id: generateEventId(),
      appId: app.id,
      appName: app.name,
      type: 'payment.succeeded',
      timestamp: new Date().toISOString(),
      payload: { amount: 49.99 },
      originalType: 'payment.succeeded',
      size: 32,
      translated: true,
    };
    const eventOk = await recordEvent(event);
    expect(eventOk).toBe(true);

    // 5. Get events
    const events = getEvents(10);
    expect(events.length).toBeGreaterThanOrEqual(1);

    // 6. Record command
    const cmd: Command = {
      id: generateCommandId(),
      appId: app.id,
      command: 'update_price',
      params: { price: 59.99 },
      issuedBy: 'integration-test',
      issuedAt: new Date().toISOString(),
      status: 'pending',
      retryCount: 0,
      lastError: null,
      governancePassed: true,
      policyPassed: true,
    };
    const cmdOk = await recordCommand(cmd);
    expect(cmdOk).toBe(true);

    const cmds = getCommands(app.id);
    expect(cmds.length).toBeGreaterThanOrEqual(1);

    // 7. Add to DLQ
    const dlqEntry: DlqEntry = {
      id: generateDlqId(),
      command: cmd,
      failedAt: new Date().toISOString(),
      failedAfterRetries: 3,
      lastError: 'timeout',
      resolved: false,
      resolvedAt: null,
    };
    const dlqOk = await addToDlq(dlqEntry);
    expect(dlqOk).toBe(true);

    const dlq = getDlqEntries(false);
    expect(dlq.length).toBeGreaterThanOrEqual(1);

    // 8. Health
    const health = getHealth();
    expect(health.status).toBe('ok');
    expect(health.appsRegistered).toBeGreaterThanOrEqual(1);
    expect(health.eventsReceived).toBeGreaterThanOrEqual(1);
    expect(health.commandsSent).toBeGreaterThanOrEqual(1);
    expect(health.dlqCount).toBeGreaterThanOrEqual(1);

    // 9. Delete
    const deleted = await deleteApp(app.id);
    expect(deleted).toBe(true);
    expect(getApp(app.id)).toBeUndefined();
  });
});
