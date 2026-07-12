import { describe, test, expect, beforeEach, afterEach } from 'bun:test';
import { getBrowserConfig, resetBrowserConfig } from '../config';

// Note: Full session tests require Playwright and a browser engine.
// These tests cover the non-Playwright session management utilities
// (config, session data structures, and graceful degradation behavior).

describe('Browser Session Config', () => {
  afterEach(() => {
    resetBrowserConfig();
  });

  test('config defaults are reasonable for session management', () => {
    const config = getBrowserConfig();
    expect(config.maxConcurrentSessions).toBeGreaterThanOrEqual(1);
    expect(config.actionsPerSessionCap).toBeGreaterThanOrEqual(10);
    expect(config.sessionIdleTimeoutMs).toBeGreaterThanOrEqual(5000);
    expect(config.sessionRecycleOnError).toBe(true);
  });

  test('config can be updated dynamically', () => {
    const { updateBrowserConfig } = require('../config');
    const updated = updateBrowserConfig({ maxConcurrentSessions: 3 });
    expect(updated.maxConcurrentSessions).toBe(3);
  });

  test('config update validates ranges', () => {
    const { updateBrowserConfig } = require('../config');
    expect(() => updateBrowserConfig({ maxConcurrentSessions: 0 })).toThrow();
    expect(() => updateBrowserConfig({ maxConcurrentSessions: 100 })).toThrow();
  });
});

describe('Session Engine Status', () => {
  test('isBrowserEngineReady returns false before init', () => {
    const { isBrowserEngineReady } = require('../session');
    expect(isBrowserEngineReady()).toBe(false);
  });

  test('getEngineStatus returns init state', () => {
    const { getEngineStatus } = require('../session');
    const status = getEngineStatus();
    expect(status).toHaveProperty('ready');
    expect(status).toHaveProperty('initAttempted');
    expect(status).toHaveProperty('error');
    expect(status.ready).toBe(false);
  });

  test('getAllSessions returns empty array before any sessions', () => {
    const { getAllSessions } = require('../session');
    const sessions = getAllSessions();
    expect(Array.isArray(sessions)).toBe(true);
    expect(sessions.length).toBe(0);
  });

  test('getActiveSessionCount returns 0 before any sessions', () => {
    const { getActiveSessionCount } = require('../session');
    expect(getActiveSessionCount()).toBe(0);
  });

  test('destroySession is safe to call on non-existent session', async () => {
    const { destroySession } = require('../session');
    await expect(destroySession('nonexistent')).resolves.toBeUndefined();
  });

  test('destroyAllSessions is safe when no sessions exist', async () => {
    const { destroyAllSessions } = require('../session');
    await expect(destroyAllSessions()).resolves.toBeUndefined();
  });

  test('shutdownBrowserEngine is safe when engine never started', async () => {
    const { shutdownBrowserEngine } = require('../session');
    await expect(shutdownBrowserEngine()).resolves.toBeUndefined();
  });

  test('createSession throws when engine not ready', async () => {
    const { createSession } = require('../session');
    await expect(createSession()).rejects.toThrow('not ready');
  });

  test('getSession throws for unknown session', async () => {
    const { getSession } = require('../session');
    await expect(getSession('fake-id')).rejects.toThrow('not found');
  });

  test('executeInSession throws for unknown session', async () => {
    const { executeInSession } = require('../session');
    await expect(executeInSession('fake-id', 'test', async () => 'ok')).rejects.toThrow('not found');
  });
});
