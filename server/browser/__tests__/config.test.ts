import { describe, test, expect, afterEach } from 'bun:test';
import { getBrowserConfig, BrowserConfigSchema, resetBrowserConfig } from '../config';

describe('BrowserConfig', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    resetBrowserConfig();
  });

  test('returns default values when no env vars set', () => {
    const config = getBrowserConfig();
    expect(config.enabled).toBe(true);
    expect(config.headless).toBe(true);
    expect(config.maxConcurrentSessions).toBe(5);
    expect(config.actionsPerSessionCap).toBe(100);
    expect(config.sessionIdleTimeoutMs).toBe(120_000);
    expect(config.navigationTimeoutMs).toBe(30_000);
    expect(config.selectorTimeoutMs).toBe(5_000);
    expect(config.viewportWidth).toBe(1280);
    expect(config.viewportHeight).toBe(800);
    expect(config.maxContentBytes).toBe(102_400);
    expect(config.userAgent).toBe('AethOS-Browser-Agent/1.0');
    expect(config.remoteBrowserUrl).toBeUndefined();
  });

  test('reads env var for maxConcurrentSessions', () => {
    process.env.BROWSER_MAX_SESSIONS = '3';
    resetBrowserConfig();
    const config = getBrowserConfig();
    expect(config.maxConcurrentSessions).toBe(3);
  });

  test('reads env var for headless mode', () => {
    process.env.BROWSER_HEADLESS = 'false';
    resetBrowserConfig();
    const config = getBrowserConfig();
    expect(config.headless).toBe(false);
  });

  test('reads env var for maxContentBytes', () => {
    process.env.BROWSER_MAX_CONTENT_BYTES = '50000';
    resetBrowserConfig();
    const config = getBrowserConfig();
    expect(config.maxContentBytes).toBe(50_000);
  });

  test('reads env var for remote browser URL', () => {
    process.env.BROWSER_REMOTE_URL = 'http://localhost:9222';
    resetBrowserConfig();
    const config = getBrowserConfig();
    expect(config.remoteBrowserUrl).toBe('http://localhost:9222');
  });

  test('coerces boolean env vars correctly', () => {
    process.env.BROWSER_ENABLED = 'false';
    resetBrowserConfig();
    const config = getBrowserConfig();
    expect(config.enabled).toBe(false);
  });

  test('coerces number env vars with invalid values to defaults', () => {
    process.env.BROWSER_MAX_SESSIONS = 'invalid';
    resetBrowserConfig();
    const config = getBrowserConfig();
    expect(config.maxConcurrentSessions).toBe(5);
  });

  test('caches config after first call', () => {
    const config1 = getBrowserConfig();
    process.env.BROWSER_MAX_SESSIONS = '10';
    const config2 = getBrowserConfig();
    expect(config2.maxConcurrentSessions).toBe(config1.maxConcurrentSessions);
  });

  test('reset clears cache', () => {
    getBrowserConfig();
    process.env.BROWSER_MAX_SESSIONS = '10';
    resetBrowserConfig();
    const config = getBrowserConfig();
    expect(config.maxConcurrentSessions).toBe(10);
  });
});

describe('BrowserConfigSchema validation', () => {
  test('accepts valid config', () => {
    const result = BrowserConfigSchema.safeParse({
      enabled: true,
      headless: true,
      maxConcurrentSessions: 3,
    });
    expect(result.success).toBe(true);
  });

  test('rejects negative timeout', () => {
    const result = BrowserConfigSchema.safeParse({
      navigationTimeoutMs: -1,
    });
    expect(result.success).toBe(false);
  });

  test('rejects zero maxConcurrentSessions', () => {
    const result = BrowserConfigSchema.safeParse({
      maxConcurrentSessions: 0,
    });
    expect(result.success).toBe(false);
  });

  test('rejects excessive viewport width', () => {
    const result = BrowserConfigSchema.safeParse({
      viewportWidth: 10000,
    });
    expect(result.success).toBe(false);
  });
});
