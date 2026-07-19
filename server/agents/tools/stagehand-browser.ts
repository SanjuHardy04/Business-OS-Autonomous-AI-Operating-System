import { executeInSession } from '../../browser/session';
import type { Tool } from '../types';

// ---- Types ----

export interface ElementInfo {
  index: number;
  tagName: string;
  text: string | null;
  attributes: Record<string, string>;
  boundingBox: { x: number; y: number; width: number; height: number } | null;
  isVisible: boolean;
  isInteractive: boolean;
}

export interface PageInfo {
  title: string;
  url: string;
  contentLength: number;
  metaDescription: string;
}

export interface StagehandQueryOptions {
  selector: string;
  maxResults?: number;
  includeHidden?: boolean;
}

export interface StagehandClickOptions {
  sessionId: string;
  elementIndex: number;
}

export interface StagehandTypeOptions {
  sessionId: string;
  elementIndex: number;
  text: string;
  clearFirst?: boolean;
}

export interface StagehandExtractOptions {
  sessionId: string;
  rootSelector?: string;
  maxLength?: number;
}

export interface StagehandEvaluateOptions {
  sessionId: string;
  code: string;
}

// ---- StagehandBrowser Class ----

export class StagehandBrowser {
  async queryElements(
    sessionId: string,
    options: StagehandQueryOptions,
  ): Promise<ElementInfo[]> {
    const { selector, maxResults, includeHidden } = options;
    return executeInSession(sessionId, 'querying', (page) =>
      page.evaluate(
        (opts: { sel: string; max: number | undefined; hidden: boolean | undefined }) => {
          const elements = Array.from(document.querySelectorAll(opts.sel));
          const results: ElementInfo[] = [];
          let index = 0;

          for (const el of elements) {
            const htmlEl = el as HTMLElement;

            if (!opts.hidden) {
              const style = window.getComputedStyle(el);
              if (style.display === 'none' || style.visibility === 'hidden') {
                continue;
              }
              if (htmlEl.offsetWidth === 0 && htmlEl.offsetHeight === 0) continue;
            }

            if (opts.max && results.length >= opts.max) break;

            const rect = el.getBoundingClientRect();
            const tagName = el.tagName.toLowerCase();
            const interactiveTags = [
              'a', 'button', 'input', 'select', 'textarea', 'details', 'summary',
            ];
            const isInteractive =
              interactiveTags.includes(tagName) ||
              el.hasAttribute('onclick') ||
              el.getAttribute('role') === 'button' ||
              el.getAttribute('role') === 'link' ||
              el.getAttribute('tabindex') !== null ||
              htmlEl.style.cursor === 'pointer';

            const attrs: Record<string, string> = {};
            for (const attr of Array.from(el.attributes)) {
              attrs[attr.name] = attr.value;
            }

            const bb =
              rect.width > 0 || rect.height > 0
                ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
                : null;

            results.push({
              index,
              tagName,
              text: el.textContent?.trim().substring(0, 500) ?? null,
              attributes: attrs,
              boundingBox: bb,
              isVisible: rect.width > 0 && rect.height > 0,
              isInteractive,
            });

            index++;
          }

          return results;
        },
        { sel: selector, max: maxResults, hidden: includeHidden },
      ),
    );
  }

  async clickElement(
    sessionId: string,
    elementIndex: number,
  ): Promise<{ success: boolean; tagName?: string; text?: string | null; error?: string }> {
    return executeInSession(sessionId, 'interacting', (page) =>
      page.evaluate((opts: { index: number }) => {
        const all = document.querySelectorAll('*');
        let count = 0;
        for (const el of Array.from(all)) {
          const htmlEl = el as HTMLElement;
          const style = window.getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden') continue;
          if (htmlEl.offsetWidth === 0 && htmlEl.offsetHeight === 0) continue;
          if (count === opts.index) {
            htmlEl.scrollIntoView({ behavior: 'instant', block: 'center' });
            htmlEl.click();
            return {
              success: true,
              tagName: el.tagName.toLowerCase(),
              text: el.textContent?.trim().substring(0, 200) ?? null,
            };
          }
          count++;
        }
        return { success: false, error: `Element not found at index ${opts.index}` };
      }, { index: elementIndex }),
    );
  }

  async typeText(
    sessionId: string,
    elementIndex: number,
    text: string,
    clearFirst?: boolean,
  ): Promise<{ success: boolean; tagName?: string; error?: string }> {
    return executeInSession(sessionId, 'interacting', (page) =>
      page.evaluate(
        (opts: { index: number; txt: string; clear: boolean | undefined }) => {
          const all = document.querySelectorAll('*');
          let count = 0;
          for (const el of Array.from(all)) {
            const htmlEl = el as HTMLElement;
            const style = window.getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden') continue;
            if (htmlEl.offsetWidth === 0 && htmlEl.offsetHeight === 0) continue;
            if (count === opts.index) {
              htmlEl.scrollIntoView({ behavior: 'instant', block: 'center' });
              htmlEl.focus();

              if (opts.clear !== false) {
                if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
                  (el as HTMLInputElement).value = '';
                } else {
                  el.textContent = '';
                }
              }

              const nativeInputValue = Object.getOwnPropertyDescriptor(
                window.HTMLInputElement.prototype,
                'value',
              );
              if (nativeInputValue) {
                const nativeSetter = nativeInputValue.set;
                nativeSetter.call(el, opts.txt);
              } else if ('value' in el) {
                (el as HTMLInputElement).value = opts.txt;
              }

              el.dispatchEvent(new Event('input', { bubbles: true }));
              el.dispatchEvent(new Event('change', { bubbles: true }));
              return { success: true, tagName: el.tagName.toLowerCase() };
            }
            count++;
          }
          return { success: false, error: `Element not found at index ${opts.index}` };
        },
        { index: elementIndex, txt: text, clear: clearFirst },
      ),
    );
  }

  async extractText(
    sessionId: string,
    rootSelector?: string,
    maxLength?: number,
  ): Promise<{ text: string; charCount: number; error?: string }> {
    return executeInSession(sessionId, 'screenshotting', (page) =>
      page.evaluate(
        (opts: { rootSel: string | undefined; maxLen: number | undefined }) => {
          const root = opts.rootSel
            ? document.querySelector(opts.rootSel)
            : document.body;
          if (!root) {
            return {
              error: opts.rootSel
                ? `Root selector not found: ${opts.rootSel}`
                : 'document.body not found',
              text: '',
              charCount: 0,
            };
          }

          const walker = document.createTreeWalker(
            root,
            NodeFilter.SHOW_TEXT,
            null,
          );
          const textParts: string[] = [];
          let node: Text | null;
          while ((node = walker.nextNode() as Text | null)) {
            const parent = node.parentElement;
            if (parent) {
              const style = window.getComputedStyle(parent);
              if (style.display === 'none' || style.visibility === 'hidden') continue;
            }
            const trimmed = node.textContent?.trim();
            if (trimmed) textParts.push(trimmed);
          }

          let text = textParts.join('\n');
          if (opts.maxLen && text.length > opts.maxLen) {
            text = text.substring(0, opts.maxLen) + '\n…[truncated]';
          }
          return { text, charCount: text.length };
        },
        { rootSel: rootSelector, maxLen: maxLength },
      ),
    );
  }

  async evaluate(
    sessionId: string,
    code: string,
  ): Promise<{ success: boolean; result?: unknown; error?: string }> {
    return executeInSession(sessionId, 'interacting', async (page) => {
      try {
        const result = await page.evaluate(code);
        return { success: true, result };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        return { success: false, error: msg };
      }
    });
  }

  async getPageInfo(sessionId: string): Promise<PageInfo> {
    return executeInSession(sessionId, 'screenshotting', (page) =>
      page.evaluate(() => {
        const metaDesc = document.querySelector('meta[name="description"]');
        return {
          title: document.title || '',
          url: window.location.href || '',
          contentLength: document.body?.innerText?.length || 0,
          metaDescription: metaDesc
            ? metaDesc.getAttribute('content') || ''
            : '',
        };
      }),
    );
  }
}

export const stagehandBrowser = new StagehandBrowser();

// ---- Tool Factory ----

export function createStagehandTools(): Tool[] {
  const sb = stagehandBrowser;

  return [
    {
      name: 'stagehand_query_elements',
      description:
        'Query the DOM with a CSS selector and return structured element data (tagName, text, attributes, boundingBox, visibility, interactivity, index). Use the returned element indices for subsequent click/type operations.',
      parameters: {
        type: 'object',
        properties: {
          sessionId: {
            type: 'string',
            description: 'Browser session ID obtained from a previous navigation tool',
          },
          selector: {
            type: 'string',
            description: 'CSS selector to query (e.g. "button", "form input", ".class-name")',
          },
          maxResults: {
            type: 'number',
            description: 'Maximum number of elements to return (default 20)',
            default: 20,
          },
          includeHidden: {
            type: 'boolean',
            description: 'Include hidden or off-screen elements (default false)',
            default: false,
          },
        },
        required: ['sessionId', 'selector'],
      },
      async execute(args) {
        const { sessionId, selector, maxResults, includeHidden } = args as Record<string, unknown>;
        return sb.queryElements(sessionId as string, {
          selector: selector as string,
          maxResults: maxResults as number | undefined,
          includeHidden: includeHidden as boolean | undefined,
        });
      },
    },

    {
      name: 'stagehand_click_element',
      description:
        'Click an element on the page by its index (obtained from stagehand_query_elements). The element will be scrolled into view and clicked.',
      parameters: {
        type: 'object',
        properties: {
          sessionId: {
            type: 'string',
            description: 'Browser session ID',
          },
          elementIndex: {
            type: 'number',
            description: 'Index of the element to click (from stagehand_query_elements result)',
          },
        },
        required: ['sessionId', 'elementIndex'],
      },
      async execute(args) {
        const { sessionId, elementIndex } = args as Record<string, unknown>;
        return sb.clickElement(sessionId as string, elementIndex as number);
      },
    },

    {
      name: 'stagehand_type_text',
      description:
        'Type text into an element (input, textarea, or contenteditable) by its index. Optionally clears existing content first.',
      parameters: {
        type: 'object',
        properties: {
          sessionId: {
            type: 'string',
            description: 'Browser session ID',
          },
          elementIndex: {
            type: 'number',
            description: 'Index of the element to type into (from stagehand_query_elements result)',
          },
          text: {
            type: 'string',
            description: 'Text to type into the element',
          },
          clearFirst: {
            type: 'boolean',
            description: 'Clear existing content before typing (default true)',
            default: true,
          },
        },
        required: ['sessionId', 'elementIndex', 'text'],
      },
      async execute(args) {
        const { sessionId, elementIndex, text, clearFirst } = args as Record<string, unknown>;
        return sb.typeText(
          sessionId as string,
          elementIndex as number,
          text as string,
          clearFirst as boolean | undefined,
        );
      },
    },

    {
      name: 'stagehand_extract_text',
      description:
        'Extract visible text from the page. Optionally scope extraction to a root CSS selector. Returns plain text with newline separators.',
      parameters: {
        type: 'object',
        properties: {
          sessionId: {
            type: 'string',
            description: 'Browser session ID',
          },
          rootSelector: {
            type: 'string',
            description:
              'Optional CSS selector to scope text extraction (e.g. "#content", "main")',
          },
          maxLength: {
            type: 'number',
            description: 'Maximum number of characters to return (default no limit)',
          },
        },
        required: ['sessionId'],
      },
      async execute(args) {
        const { sessionId, rootSelector, maxLength } = args as Record<string, unknown>;
        return sb.extractText(
          sessionId as string,
          rootSelector as string | undefined,
          maxLength as number | undefined,
        );
      },
    },

    {
      name: 'stagehand_evaluate',
      description:
        'Execute arbitrary JavaScript code in the browser page context and return the result. Use for complex page interactions, reading data attributes, or manipulating the DOM beyond simple click/type.',
      parameters: {
        type: 'object',
        properties: {
          sessionId: {
            type: 'string',
            description: 'Browser session ID',
          },
          code: {
            type: 'string',
            description:
              'JavaScript code to execute in the browser. Must be a complete expression or statement.',
          },
        },
        required: ['sessionId', 'code'],
      },
      async execute(args) {
        const { sessionId, code } = args as Record<string, unknown>;
        return sb.evaluate(sessionId as string, code as string);
      },
    },

    {
      name: 'stagehand_get_page_info',
      description:
        'Get current page metadata: title, URL, content length, and meta description. Useful to confirm the current page state after navigation.',
      parameters: {
        type: 'object',
        properties: {
          sessionId: {
            type: 'string',
            description: 'Browser session ID',
          },
        },
        required: ['sessionId'],
      },
      async execute(args) {
        const { sessionId } = args as Record<string, unknown>;
        return sb.getPageInfo(sessionId as string);
      },
    },
  ];
}
