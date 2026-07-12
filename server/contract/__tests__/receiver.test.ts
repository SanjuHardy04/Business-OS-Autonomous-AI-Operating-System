import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import { join } from 'path';
import { existsSync, mkdirSync, rmSync } from 'fs';
import { homedir } from 'os';
import { receiveEvent } from '../receiver';
import { registerApp, resetContractData } from '../store';
import { AppRegistrationSchema, generateAppId, generateApiKey } from '../types';

const TEST_DIR = join(homedir(), '.business-os-test-receiver');

function createTestApp() {
  const now = new Date().toISOString();
  const app = AppRegistrationSchema.parse({
    id: generateAppId(),
    name: 'Receiver Test App',
    appUrl: 'https://receiver-test.com',
    apiKey: generateApiKey(),
    manifest: { events: ['payment.succeeded', 'user.signed_up', 'app.health_check'], commands: [] },
    status: 'active',
    createdAt: now,
    updatedAt: now,
    lastEventAt: null,
    eventCount: 0,
  });
  registerApp(app);
  return app;
}

describe('Receiver', () => {
  beforeAll(() => {
    process.env.BUSINESS_OS_DIR = TEST_DIR;
    if (!existsSync(TEST_DIR)) mkdirSync(TEST_DIR, { recursive: true });
  });

  afterAll(() => {
    try { rmSync(TEST_DIR, { recursive: true, force: true }); } catch {}
  });

  test('receives a valid event from a registered app', async () => {
    const app = createTestApp();
    const result = await receiveEvent({
      apiKey: app.apiKey,
      event: 'payment.succeeded',
      payload: { amount: 99.99, currency: 'USD' },
    });
    expect(result.ok).toBe(true);
    expect(result.event).toBeDefined();
    expect(result.event!.type).toBe('payment.succeeded');
    expect(result.event!.appId).toBe(app.id);
  });

  test('rejects invalid format', async () => {
    const result = await receiveEvent({} as any);
    expect(result.ok).toBe(false);
    expect(result.code).toBe('INVALID_FORMAT');
  });

  test('rejects auth failure', async () => {
    const result = await receiveEvent({
      apiKey: 'invalid_key_here',
      event: 'payment.succeeded',
      payload: {},
    });
    expect(result.ok).toBe(false);
    expect(result.code).toBe('AUTH_FAILED');
  });

  test('rejects unsupported event type', async () => {
    const app = createTestApp();
    const result = await receiveEvent({
      apiKey: app.apiKey,
      event: 'subscription.created',
      payload: {},
    });
    expect(result.ok).toBe(false);
    expect(result.code).toBe('UNSUPPORTED_EVENT');
  });

  test('handles idempotency key deduplication', async () => {
    const app = createTestApp();
    const payload = {
      apiKey: app.apiKey,
      event: 'user.signed_up',
      payload: { email: 'test@test.com' },
      idempotencyKey: 'dup-test-1',
    };
    const first = await receiveEvent(payload);
    expect(first.ok).toBe(true);
    const second = await receiveEvent(payload);
    expect(second.ok).toBe(false);
    expect(second.code).toBe('DUPLICATE');
  });

  test('rejects payload exceeding max size', async () => {
    const app = createTestApp();
    const largePayload = { data: 'x'.repeat(200 * 1024) };
    const result = await receiveEvent({
      apiKey: app.apiKey,
      event: 'payment.succeeded',
      payload: largePayload,
    });
    expect(result.ok).toBe(false);
    expect(result.code).toBe('PAYLOAD_TOO_LARGE');
  });
});
