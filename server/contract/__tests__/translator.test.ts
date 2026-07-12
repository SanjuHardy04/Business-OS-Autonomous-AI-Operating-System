import { describe, test, expect } from 'bun:test';
import { translateEvent, isEventTypeSubscribed, isCommandTypeSupported } from '../translator';
import { AppRegistration, generateAppId, generateApiKey } from '../types';

function createTestApp(overrides?: Record<string, unknown>): AppRegistration {
  const now = new Date().toISOString();
  return {
    id: generateAppId(),
    name: 'Test App',
    appUrl: 'https://test-app.com',
    apiKey: generateApiKey(),
    manifest: { events: ['payment.succeeded', 'user.signed_up'], commands: ['update_price'] },
    status: 'active',
    createdAt: now,
    updatedAt: now,
    lastEventAt: null,
    eventCount: 0,
    ...overrides,
  } as AppRegistration;
}

describe('Translator', () => {
  test('translates a known event type', () => {
    const app = createTestApp();
    const result = translateEvent(
      { apiKey: app.apiKey, event: 'payment.succeeded', payload: { amount: 100 } },
      app,
    );
    expect(result.event.type).toBe('payment.succeeded');
    expect(result.event.translated).toBe(true);
    expect(result.event.appId).toBe(app.id);
    expect(result.event.appName).toBe('Test App');
    expect(result.event.originalType).toBe('payment.succeeded');
    expect(result.eventSize).toBeGreaterThan(0);
    expect(result.event.size).toBeGreaterThan(0);
  });

  test('falls through to app.error for unknown event type', () => {
    const app = createTestApp();
    const result = translateEvent(
      { apiKey: app.apiKey, event: 'unknown.event', payload: {} },
      app,
    );
    expect(result.event.type).toBe('app.error');
    expect(result.event.translated).toBe(false);
    expect(result.event.originalType).toBe('unknown.event');
  });

  test('estimates payload size correctly', () => {
    const app = createTestApp();
    const largePayload = { data: 'x'.repeat(1000) };
    const result = translateEvent(
      { apiKey: app.apiKey, event: 'payment.succeeded', payload: largePayload },
      app,
    );
    expect(result.eventSize).toBeGreaterThan(0);
  });

  test('handles empty payload', () => {
    const app = createTestApp();
    const result = translateEvent(
      { apiKey: app.apiKey, event: 'app.health_check', payload: {} },
      app,
    );
    expect(result.event.type).toBe('app.health_check');
  });

  test('isEventTypeSubscribed returns true for subscribed events', () => {
    const app = createTestApp();
    expect(isEventTypeSubscribed(app, 'payment.succeeded')).toBe(true);
    expect(isEventTypeSubscribed(app, 'user.signed_up')).toBe(true);
    expect(isEventTypeSubscribed(app, 'subscription.created')).toBe(false);
  });

  test('isCommandTypeSupported returns true for supported commands', () => {
    const app = createTestApp();
    expect(isCommandTypeSupported(app, 'update_price')).toBe(true);
    expect(isCommandTypeSupported(app, 'send_broadcast')).toBe(false);
  });
});
