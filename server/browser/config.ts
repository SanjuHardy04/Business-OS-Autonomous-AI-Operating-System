import { z } from 'zod';

function envInt(key: string, defaultVal: number): number {
  const raw = process.env[key];
  if (raw === undefined || raw === '') return defaultVal;
  const n = parseInt(raw, 10);
  return isNaN(n) ? defaultVal : n;
}

function envBool(key: string, defaultVal: boolean): boolean {
  const raw = process.env[key];
  if (raw === undefined || raw === '') return defaultVal;
  return raw === 'true' || raw === '1';
}

function envStr(key: string, defaultVal: string): string {
  return process.env[key] ?? defaultVal;
}

export const BrowserConfigSchema = z.object({
  enabled: z.boolean().default(true),
  headless: z.boolean().default(true),
  maxConcurrentSessions: z.number().int().min(1).max(20).default(5),
  navigationTimeoutMs: z.number().int().min(1000).max(120000).default(30000),
  sessionIdleTimeoutMs: z.number().int().min(5000).max(300000).default(120000),
  selectorTimeoutMs: z.number().int().min(100).max(30000).default(5000),
  viewportWidth: z.number().int().min(320).max(3840).default(1280),
  viewportHeight: z.number().int().min(480).max(2160).default(800),
  maxContentBytes: z.number().int().min(1024).max(1048576).default(102400),
  actionsPerSessionCap: z.number().int().min(10).max(500).default(100),
  maxNavigationsPerMinute: z.number().int().min(1).max(60).default(10),
  screenshotMaxWidth: z.number().int().min(320).max(3840).default(1280),
  sessionRecycleOnError: z.boolean().default(true),
  remoteBrowserUrl: z.string().url().optional(),
  userAgent: z.string().default('AethOS-Browser-Agent/1.0'),
});

export type BrowserConfig = z.infer<typeof BrowserConfigSchema>;

export const DEFAULT_BROWSER_CONFIG: BrowserConfig = {
  enabled: true,
  headless: true,
  maxConcurrentSessions: 5,
  navigationTimeoutMs: 30000,
  sessionIdleTimeoutMs: 120000,
  selectorTimeoutMs: 5000,
  viewportWidth: 1280,
  viewportHeight: 800,
  maxContentBytes: 102400,
  actionsPerSessionCap: 100,
  maxNavigationsPerMinute: 10,
  screenshotMaxWidth: 1280,
  sessionRecycleOnError: true,
  userAgent: 'AethOS-Browser-Agent/1.0',
};

let _config: BrowserConfig | null = null;

export function getBrowserConfig(): BrowserConfig {
  if (_config) return { ..._config };

  _config = {
    enabled: envBool('BROWSER_ENABLED', DEFAULT_BROWSER_CONFIG.enabled),
    headless: envBool('BROWSER_HEADLESS', DEFAULT_BROWSER_CONFIG.headless),
    maxConcurrentSessions: envInt('BROWSER_MAX_SESSIONS', DEFAULT_BROWSER_CONFIG.maxConcurrentSessions),
    navigationTimeoutMs: envInt('BROWSER_NAV_TIMEOUT', DEFAULT_BROWSER_CONFIG.navigationTimeoutMs),
    sessionIdleTimeoutMs: envInt('BROWSER_IDLE_TIMEOUT', DEFAULT_BROWSER_CONFIG.sessionIdleTimeoutMs),
    selectorTimeoutMs: envInt('BROWSER_SELECTOR_TIMEOUT', DEFAULT_BROWSER_CONFIG.selectorTimeoutMs),
    viewportWidth: envInt('BROWSER_VIEWPORT_WIDTH', DEFAULT_BROWSER_CONFIG.viewportWidth),
    viewportHeight: envInt('BROWSER_VIEWPORT_HEIGHT', DEFAULT_BROWSER_CONFIG.viewportHeight),
    maxContentBytes: envInt('BROWSER_MAX_CONTENT_BYTES', DEFAULT_BROWSER_CONFIG.maxContentBytes),
    actionsPerSessionCap: envInt('BROWSER_ACTIONS_CAP', DEFAULT_BROWSER_CONFIG.actionsPerSessionCap),
    maxNavigationsPerMinute: envInt('BROWSER_NAV_RATE', DEFAULT_BROWSER_CONFIG.maxNavigationsPerMinute),
    screenshotMaxWidth: envInt('BROWSER_SCREENSHOT_WIDTH', DEFAULT_BROWSER_CONFIG.screenshotMaxWidth),
    sessionRecycleOnError: envBool('BROWSER_RECYCLE', DEFAULT_BROWSER_CONFIG.sessionRecycleOnError),
    remoteBrowserUrl: envStr('BROWSER_REMOTE_URL', '') || undefined,
    userAgent: envStr('BROWSER_UA', DEFAULT_BROWSER_CONFIG.userAgent),
  } as BrowserConfig;

  return { ..._config };
}

export function updateBrowserConfig(partial: Partial<BrowserConfig>): BrowserConfig {
  const parsed = BrowserConfigSchema.partial().parse(partial);
  _config = { ..._config, ...parsed };
  return getBrowserConfig();
}

export function resetBrowserConfig(): void {
  _config = null;
}
