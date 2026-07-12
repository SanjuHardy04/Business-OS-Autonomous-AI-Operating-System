import { createSession, executeInSession, destroySession, getSession, isBrowserEngineReady } from './session';
import { validateUrl, sanitizeSelector, truncateContent, estimateContentSize } from './security';
import { getBrowserConfig } from './config';
import type { McpTool } from '../mcp/types';

export const BROWSER_NAVIGATE_TOOL: McpTool = {
  name: 'browser_navigate',
  description: 'Navigate to a URL and wait for the page to load. Returns page title, URL, HTTP status, and page content.',
  inputSchema: {
    type: 'object',
    properties: {
      url: { type: 'string', description: 'The URL to navigate to (must start with http:// or https://)' },
      waitUntil: { type: 'string', enum: ['load', 'domcontentloaded', 'networkidle', 'commit'], default: 'networkidle', description: 'When to consider navigation complete' },
    },
    required: ['url'],
  },
};

export const BROWSER_CLICK_TOOL: McpTool = {
  name: 'browser_click',
  description: 'Click an element on the page using a CSS selector or text content.',
  inputSchema: {
    type: 'object',
    properties: {
      selector: { type: 'string', description: 'CSS selector or visible text to click' },
      sessionId: { type: 'string', description: 'Session ID from browser_navigate' },
    },
    required: ['selector', 'sessionId'],
  },
};

export const BROWSER_TYPE_TOOL: McpTool = {
  name: 'browser_type',
  description: 'Type text into an input field identified by CSS selector.',
  inputSchema: {
    type: 'object',
    properties: {
      selector: { type: 'string', description: 'CSS selector for the input field' },
      text: { type: 'string', description: 'Text to type into the field' },
      sessionId: { type: 'string', description: 'Session ID from browser_navigate' },
      clearFirst: { type: 'boolean', default: true, description: 'Clear the field before typing' },
    },
    required: ['selector', 'text', 'sessionId'],
  },
};

export const BROWSER_SCREENSHOT_TOOL: McpTool = {
  name: 'browser_screenshot',
  description: 'Take a screenshot of the current page. Returns base64-encoded PNG data.',
  inputSchema: {
    type: 'object',
    properties: {
      sessionId: { type: 'string', description: 'Session ID from browser_navigate' },
      fullPage: { type: 'boolean', default: false, description: 'Capture full page (including scroll) or viewport only' },
    },
    required: ['sessionId'],
  },
};

export const BROWSER_GET_CONTENT_TOOL: McpTool = {
  name: 'browser_get_content',
  description: 'Extract the visible text content and metadata from the current page.',
  inputSchema: {
    type: 'object',
    properties: {
      sessionId: { type: 'string', description: 'Session ID from browser_navigate' },
    },
    required: ['sessionId'],
  },
};

export const BROWSER_SCROLL_TOOL: McpTool = {
  name: 'browser_scroll',
  description: 'Scroll the page vertically by a specified number of pixels.',
  inputSchema: {
    type: 'object',
    properties: {
      sessionId: { type: 'string', description: 'Session ID from browser_navigate' },
      amount: { type: 'number', default: 500, description: 'Pixels to scroll (positive = down, negative = up)' },
    },
    required: ['sessionId'],
  },
};

export const BROWSER_TOOLS: McpTool[] = [
  BROWSER_NAVIGATE_TOOL,
  BROWSER_CLICK_TOOL,
  BROWSER_TYPE_TOOL,
  BROWSER_SCREENSHOT_TOOL,
  BROWSER_GET_CONTENT_TOOL,
  BROWSER_SCROLL_TOOL,
];

function ensureEngineReady(): void {
  if (!isBrowserEngineReady()) {
    throw new Error('Browser engine is not initialized. Call initBrowserEngine() first.');
  }
}

function getPageText(page: any): Promise<string> {
  return page.evaluate(() => {
    const scripts = document.querySelectorAll('script, style, noscript, svg, canvas, iframe');
    const clones: { element: Element; display: string }[] = [];
    scripts.forEach(s => {
      const el = s as HTMLElement;
      clones.push({ element: s, display: el.style.display });
      el.style.display = 'none';
    });

    const body = document.body;
    const text = body ? body.innerText || '' : '';

    clones.forEach(c => {
      (c.element as HTMLElement).style.display = c.display;
    });

    return text;
  });
}

function getPageMetadata(page: any): Promise<{ title: string; url: string }> {
  return Promise.all([page.title(), page.url()]).then(([title, url]) => ({ title, url }));
}

export async function handleBrowserNavigate(args: Record<string, unknown>): Promise<{ success: boolean; content?: any; error?: string }> {
  try {
    ensureEngineReady();

    const url = String(args.url || '');
    const validation = validateUrl(url);
    if (!validation.valid) {
      return { success: false, error: validation.error };
    }

    const session = await createSession();

    try {
      const waitUntil = String(args.waitUntil || 'networkidle') as any;
      const config = getBrowserConfig();

      const response = await executeInSession(session.id, 'navigating', async (page) => {
        const resp = await page.goto(url, {
          waitUntil,
          timeout: config.navigationTimeoutMs,
        });

        const status = resp ? resp.status() : 0;
        const { title, url: finalUrl } = await getPageMetadata(page);
        const rawText = await getPageText(page);
        const { content, truncated, originalBytes } = truncateContent(rawText, config.maxContentBytes);

        return {
          status,
          title: title || '',
          url: finalUrl || url,
          content: content || '',
          truncated,
          contentBytes: originalBytes,
          sessionId: session.id,
        };
      });

      return { success: true, content: response };
    } catch (err: any) {
      await destroySession(session.id).catch(() => {});
      throw err;
    }
  } catch (err: any) {
    return { success: false, error: err?.message || String(err) };
  }
}

export async function handleBrowserClick(args: Record<string, unknown>): Promise<{ success: boolean; content?: any; error?: string }> {
  try {
    ensureEngineReady();

    const sessionId = String(args.sessionId || '');
    const rawSelector = String(args.selector || '');
    const selector = sanitizeSelector(rawSelector);

    if (!selector) {
      return { success: false, error: 'Invalid or empty selector' };
    }

    await getSession(sessionId);
    const config = getBrowserConfig();

    const result = await executeInSession(sessionId, 'interacting', async (page) => {
      let clicked = false;
      let method = '';

      try {
        await page.click(selector, { timeout: config.selectorTimeoutMs });
        clicked = true;
        method = 'css';
      } catch {
        try {
          const el = page.locator(`text=${selector}`);
          await el.click({ timeout: config.selectorTimeoutMs });
          clicked = true;
          method = 'text';
        } catch {
        }
      }

      if (!clicked) {
        return { clicked: false, error: `Element not found with selector: ${rawSelector}` };
      }

      const { title, url } = await getPageMetadata(page);
      return {
        clicked: true,
        method,
        selector: rawSelector,
        title,
        url,
        sessionId,
      };
    });

    return { success: true, content: result };
  } catch (err: any) {
    return { success: false, error: err?.message || String(err) };
  }
}

export async function handleBrowserType(args: Record<string, unknown>): Promise<{ success: boolean; content?: any; error?: string }> {
  try {
    ensureEngineReady();

    const sessionId = String(args.sessionId || '');
    const rawSelector = String(args.selector || '');
    const text = String(args.text || '');
    const clearFirst = args.clearFirst !== false;

    const selector = sanitizeSelector(rawSelector);
    if (!selector) {
      return { success: false, error: 'Invalid or empty selector' };
    }

    await getSession(sessionId);
    const config = getBrowserConfig();

    const result = await executeInSession(sessionId, 'interacting', async (page) => {
      try {
        if (clearFirst) {
          await page.click(selector, { timeout: config.selectorTimeoutMs });
          await page.fill(selector, '', { timeout: config.selectorTimeoutMs });
        }
        await page.fill(selector, text, { timeout: config.selectorTimeoutMs });
        return { typed: true, selector: rawSelector, sessionId, charCount: text.length };
      } catch {
        try {
          const el = page.locator(`text=${selector}`);
          if (clearFirst) {
            await el.click({ timeout: config.selectorTimeoutMs });
            await el.fill('', { timeout: config.selectorTimeoutMs });
          }
          await el.fill(text, { timeout: config.selectorTimeoutMs });
          return { typed: true, selector: rawSelector, sessionId, charCount: text.length };
        } catch {
          return { typed: false, error: `Input field not found: ${rawSelector}` };
        }
      }
    });

    return { success: true, content: result };
  } catch (err: any) {
    return { success: false, error: err?.message || String(err) };
  }
}

export async function handleBrowserScreenshot(args: Record<string, unknown>): Promise<{ success: boolean; content?: any; error?: string }> {
  try {
    ensureEngineReady();

    const sessionId = String(args.sessionId || '');
    const fullPage = args.fullPage === true;

    await getSession(sessionId);

    const result = await executeInSession(sessionId, 'screenshotting', async (page) => {
      const screenshotBuffer = await page.screenshot({
        type: 'png',
        fullPage,
      });

      const base64 = Buffer.from(screenshotBuffer).toString('base64');
      const { title, url } = await getPageMetadata(page);

      return {
        screenshot: `data:image/png;base64,${base64}`,
        base64Length: base64.length,
        fullPage,
        title,
        url,
        sessionId,
      };
    });

    return { success: true, content: result };
  } catch (err: any) {
    return { success: false, error: err?.message || String(err) };
  }
}

export async function handleBrowserGetContent(args: Record<string, unknown>): Promise<{ success: boolean; content?: any; error?: string }> {
  try {
    ensureEngineReady();

    const sessionId = String(args.sessionId || '');
    await getSession(sessionId);
    const config = getBrowserConfig();

    const result = await executeInSession(sessionId, 'interacting', async (page) => {
      const rawText = await getPageText(page);
      const { content, truncated, originalBytes } = truncateContent(rawText, config.maxContentBytes);
      const { title, url } = await getPageMetadata(page);

      return {
        content: content || '',
        title: title || '',
        url,
        truncated,
        contentBytes: originalBytes,
        sessionId,
      };
    });

    return { success: true, content: result };
  } catch (err: any) {
    return { success: false, error: err?.message || String(err) };
  }
}

export async function handleBrowserScroll(args: Record<string, unknown>): Promise<{ success: boolean; content?: any; error?: string }> {
  try {
    ensureEngineReady();

    const sessionId = String(args.sessionId || '');
    const amount = typeof args.amount === 'number' ? args.amount : 500;

    await getSession(sessionId);

    const result = await executeInSession(sessionId, 'interacting', async (page) => {
      await page.evaluate((pixels: number) => {
        window.scrollBy(0, pixels);
      }, amount);

      const scrollY = await page.evaluate(() => window.scrollY);
      const { title, url } = await getPageMetadata(page);

      return {
        scrolledBy: amount,
        currentScrollY: scrollY,
        title,
        url,
        sessionId,
      };
    });

    return { success: true, content: result };
  } catch (err: any) {
    return { success: false, error: err?.message || String(err) };
  }
}

export const BROWSER_TOOL_HANDLERS: Record<string, (args: Record<string, unknown>) => Promise<{ success: boolean; content?: any; error?: string }>> = {
  browser_navigate: handleBrowserNavigate,
  browser_click: handleBrowserClick,
  browser_type: handleBrowserType,
  browser_screenshot: handleBrowserScreenshot,
  browser_get_content: handleBrowserGetContent,
  browser_scroll: handleBrowserScroll,
};
