import { logger } from '../observability/logger';
import { getBrowserConfig } from './config';
import { MINUTE_MS } from '../constants';

export interface BrowserSession {
  id: string;
  createdAt: number;
  lastUsedAt: number;
  actionCount: number;
  url: string | null;
  title: string | null;
  status: 'idle' | 'navigating' | 'interacting' | 'screenshotting' | 'error';
  error: string | null;
}

interface SessionEntry {
  id: string;
  browser: any;
  context: any;
  page: any;
  session: BrowserSession;
}

const sessions: Map<string, SessionEntry> = new Map();
let browserEngine: any = null;
let browserEngineReady = false;
let engineInitAttempted = false;
let engineInitError: string | null = null;
let idleCheckInterval: ReturnType<typeof setInterval> | null = null;
let nextSessionId = 1;

function generateSessionId(): string {
  return `browser_${Date.now()}_${nextSessionId++}`;
}

export async function initBrowserEngine(): Promise<boolean> {
  if (engineInitAttempted) return browserEngineReady;
  engineInitAttempted = true;

  const config = getBrowserConfig();
  if (!config.enabled) {
    logger.info('BROWSER', 'Engine disabled by config');
    return false;
  }

  try {
    if (config.remoteBrowserUrl) {
      const playwright = await importPlaywright();
      const browser = await playwright.chromium.connectOverCDP(config.remoteBrowserUrl);
      browserEngine = browser;
      browserEngineReady = true;
      logger.info('BROWSER', `Connected to remote browser: ${config.remoteBrowserUrl}`);
    } else {
      const playwright = await importPlaywright();
      if (!playwright) {
        engineInitError = 'Playwright module not available — install with: npm install playwright';
        logger.warn('BROWSER', engineInitError);
        return false;
      }
      const isWin = process.platform === 'win32';
      const launchArgs = isWin
        ? ['--disable-gpu', '--window-size=1280,800']
        : ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--window-size=1280,800'];
      const browser = await playwright.chromium.launch({
        headless: config.headless,
        args: launchArgs,
        timeout: config.navigationTimeoutMs,
      });
      browserEngine = browser;
      browserEngineReady = true;
      logger.info('BROWSER', `Launched ${config.headless ? 'headless' : 'headed'} Chromium`);
    }

    startIdleCheckInterval();
    return true;
  } catch (err: any) {
    engineInitError = `Browser engine init failed: ${err?.message || String(err)}`;
    logger.error('BROWSER', engineInitError);
    browserEngineReady = false;
    return false;
  }
}

export function isBrowserEngineReady(): boolean {
  return browserEngineReady && browserEngine !== null;
}

export function getEngineStatus(): { ready: boolean; initAttempted: boolean; error: string | null } {
  return {
    ready: browserEngineReady,
    initAttempted: engineInitAttempted,
    error: engineInitError,
  };
}

async function importPlaywright(): Promise<any> {
  try {
    return await import('playwright');
  } catch {
    try {
      const pw = require('playwright');
      return pw;
    } catch {
      return null;
    }
  }
}

export async function createSession(): Promise<BrowserSession> {
  if (!browserEngineReady || !browserEngine) {
    throw new Error('Browser engine not ready. Call initBrowserEngine() first.');
  }

  const config = getBrowserConfig();
  if (sessions.size >= config.maxConcurrentSessions) {
    const oldest = findOldestIdleSession();
    if (oldest) {
      await destroySession(oldest.id);
    } else {
      throw new Error(`Max concurrent sessions (${config.maxConcurrentSessions}) reached — all busy`);
    }
  }

  try {
    const context = await browserEngine.newContext({
      viewport: { width: config.viewportWidth, height: config.viewportHeight },
      userAgent: config.userAgent,
      ignoreHTTPSErrors: true,
    });

    const page = await context.newPage();
    const id = generateSessionId();
    const now = Date.now();

    const session: BrowserSession = {
      id,
      createdAt: now,
      lastUsedAt: now,
      actionCount: 0,
      url: null,
      title: null,
      status: 'idle',
      error: null,
    };

    sessions.set(id, { id, browser: browserEngine, context, page, session });
    logger.info('BROWSER', `Session ${id} created (${sessions.size}/${config.maxConcurrentSessions} active)`);
    return session;
  } catch (err: any) {
    throw new Error(`Failed to create browser session: ${err?.message || String(err)}`);
  }
}

export async function getSession(sessionId: string): Promise<BrowserSession> {
  const entry = sessions.get(sessionId);
  if (!entry) {
    throw new Error(`Session ${sessionId} not found`);
  }
  return entry.session;
}

export async function executeInSession<T>(
  sessionId: string,
  action: string,
  fn: (page: any) => Promise<T>,
): Promise<T> {
  const entry = sessions.get(sessionId);
  if (!entry) {
    throw new Error(`Session ${sessionId} not found`);
  }

  const config = getBrowserConfig();
  if (entry.session.actionCount >= config.actionsPerSessionCap) {
    throw new Error(`Session ${sessionId} has reached action cap (${config.actionsPerSessionCap})`);
  }

  try {
    entry.session.lastUsedAt = Date.now();
    entry.session.actionCount++;
    entry.session.status = action as any;
    const result = await fn(entry.page);
    entry.session.status = 'idle';
    return result;
  } catch (err: any) {
    entry.session.status = 'error';
    entry.session.error = err?.message || String(err);
    throw err;
  }
}

export async function destroySession(sessionId: string): Promise<void> {
  const entry = sessions.get(sessionId);
  if (!entry) return;

  try {
    await entry.context.close().catch(() => {});
  } catch {}
  sessions.delete(sessionId);
  logger.info('BROWSER', `Session ${sessionId} destroyed (${sessions.size} remaining)`);
}

export async function destroyAllSessions(): Promise<void> {
  const ids = Array.from(sessions.keys());
  await Promise.all(ids.map(id => destroySession(id).catch(() => {})));
}

export function getAllSessions(): BrowserSession[] {
  return Array.from(sessions.values()).map(e => ({ ...e.session }));
}

export function getActiveSessionCount(): number {
  return sessions.size;
}

function findOldestIdleSession(): SessionEntry | null {
  let oldest: SessionEntry | null = null;
  for (const entry of sessions.values()) {
    if (entry.session.status === 'idle') {
      if (!oldest || entry.session.lastUsedAt < oldest.session.lastUsedAt) {
        oldest = entry;
      }
    }
  }
  return oldest;
}

function startIdleCheckInterval(): void {
  if (idleCheckInterval) return;

  idleCheckInterval = setInterval(() => {
    const config = getBrowserConfig();
    const now = Date.now();
    const timeout = config.sessionIdleTimeoutMs;

    for (const [id, entry] of sessions.entries()) {
      if (entry.session.status === 'idle' && (now - entry.session.lastUsedAt) > timeout) {
        logger.info('BROWSER', `Session ${id} idle timeout — destroying`);
        destroySession(id).catch(() => {});
      }
    }
  }, MINUTE_MS);
}

function stopIdleCheckInterval(): void {
  if (idleCheckInterval) {
    clearInterval(idleCheckInterval);
    idleCheckInterval = null;
  }
}

export async function shutdownBrowserEngine(): Promise<void> {
  stopIdleCheckInterval();
  await destroyAllSessions();

  if (browserEngine) {
    try {
      await browserEngine.close();
    } catch {}
    browserEngine = null;
  }

  browserEngineReady = false;
  engineInitAttempted = false;
  engineInitError = null;
}
