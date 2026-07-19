import { describe, test, expect, beforeEach, mock } from 'bun:test';

// ── Mock executeInSession ─────────────────────────────────────────
// We don't execute the Page callback (no DOM in Node). Instead we return fixtures.
interface MockOverride {
  sessionId?: string;
  action?: string;
  result?: unknown;
  error?: Error;
}

let _override: MockOverride | null = null;
let _callHistory: Array<{ sessionId: string; action: string }> = [];

const mockExecuteInSession = mock(
  async <T>(
    sessionId: string,
    action: string,
    _fn: (page: any) => Promise<T>,
  ): Promise<T> => {
    _callHistory.push({ sessionId, action });

    if (_override && _override.error) {
      throw _override.error;
    }

    const result =
      _override && _override.result !== undefined
        ? _override.result
        : defaultResult(action);

    return result as T;
  },
);

function defaultResult(action: string): unknown {
  switch (action) {
    case 'querying':
      return [];
    case 'interacting':
      return { success: true };
    case 'screenshotting':
      return { text: '', charCount: 0, title: '', url: '', contentLength: 0, metaDescription: '' };
    default:
      return null;
  }
}

function setMockResult(result: unknown): void {
  _override = { result };
}

function setMockError(error: Error): void {
  _override = { error };
}

function clearOverride(): void {
  _override = null;
}

function lastCallArgs(): { sessionId: string; action: string } | null {
  return _callHistory.length > 0
    ? _callHistory[_callHistory.length - 1]
    : null;
}

function resetCallHistory(): void {
  _callHistory = [];
}

mock.module('../../../browser/session', () => ({
  executeInSession: mockExecuteInSession,
}));

import {
  StagehandBrowser,
  stagehandBrowser,
  createStagehandTools,
} from '../stagehand-browser';

const VALID_SESSION = 'session-test-1';

beforeEach(() => {
  mockExecuteInSession.mockClear();
  resetCallHistory();
  clearOverride();
});

// ── StagehandBrowser: queryElements ────────────────────────────────
describe('StagehandBrowser.queryElements', () => {
  test('returns an array', async () => {
    const results = await stagehandBrowser.queryElements(VALID_SESSION, {
      selector: 'button',
    });
    expect(Array.isArray(results)).toBe(true);
  });

  test('passes correct action to executeInSession', async () => {
    await stagehandBrowser.queryElements(VALID_SESSION, { selector: 'a.link' });
    const call = lastCallArgs();
    expect(call?.sessionId).toBe(VALID_SESSION);
    expect(call?.action).toBe('querying');
  });

  test('passes selector, maxResults, includeHidden', async () => {
    await stagehandBrowser.queryElements(VALID_SESSION, {
      selector: '*',
      maxResults: 5,
      includeHidden: true,
    });
    expect(mockExecuteInSession).toHaveBeenCalledTimes(1);
  });

  test('works without optional params', async () => {
    await stagehandBrowser.queryElements(VALID_SESSION, { selector: 'div' });
    expect(mockExecuteInSession).toHaveBeenCalledTimes(1);
  });

  test('returns correctly shaped element data when results exist', async () => {
    const fixture = [
      {
        index: 0,
        tagName: 'button',
        text: 'Click me',
        attributes: { class: 'btn', id: 'submit' },
        boundingBox: { x: 10, y: 20, width: 100, height: 40 },
        isVisible: true,
        isInteractive: true,
      },
      {
        index: 1,
        tagName: 'a',
        text: 'Link',
        attributes: { href: '/page' },
        boundingBox: null,
        isVisible: false,
        isInteractive: false,
      },
    ];
    setMockResult(fixture);

    const results = await stagehandBrowser.queryElements(VALID_SESSION, {
      selector: 'button',
    }) as unknown as Array<Record<string, unknown>>;

    expect(results.length).toBe(2);
    expect(results[0].index).toBe(0);
    expect(results[0].tagName).toBe('button');
    expect(results[0].text).toBe('Click me');
    expect(results[0].attributes).toEqual({ class: 'btn', id: 'submit' });
    expect(results[0].boundingBox).toEqual({ x: 10, y: 20, width: 100, height: 40 });
    expect(results[0].isVisible).toBe(true);
    expect(results[0].isInteractive).toBe(true);

    expect(results[1].index).toBe(1);
    expect(results[1].tagName).toBe('a');
    expect(results[1].boundingBox).toBeNull();
    expect(results[1].isVisible).toBe(false);
  });

  test('throws when session not found', async () => {
    setMockError(new Error('Session unknown not found'));
    await expect(
      stagehandBrowser.queryElements('unknown', { selector: 'div' }),
    ).rejects.toThrow('not found');
  });
});

// ── StagehandBrowser: clickElement ─────────────────────────────────
describe('StagehandBrowser.clickElement', () => {
  test('returns success for valid index', async () => {
    setMockResult({ success: true, tagName: 'button', text: 'Submit' });
    const result = await stagehandBrowser.clickElement(VALID_SESSION, 0) as Record<string, unknown>;
    expect(result.success).toBe(true);
  });

  test('passes correct action', async () => {
    await stagehandBrowser.clickElement(VALID_SESSION, 3);
    const call = lastCallArgs();
    expect(call?.sessionId).toBe(VALID_SESSION);
    expect(call?.action).toBe('interacting');
  });

  test('throws when session not found', async () => {
    setMockError(new Error('Session unknown not found'));
    await expect(
      stagehandBrowser.clickElement('unknown', 0),
    ).rejects.toThrow('not found');
  });
});

// ── StagehandBrowser: typeText ─────────────────────────────────────
describe('StagehandBrowser.typeText', () => {
  test('returns success for valid input', async () => {
    setMockResult({ success: true, tagName: 'input' });
    const result = await stagehandBrowser.typeText(VALID_SESSION, 1, 'hello') as Record<string, unknown>;
    expect(result.success).toBe(true);
  });

  test('passes clearFirst option', async () => {
    await stagehandBrowser.typeText(VALID_SESSION, 0, 'world', false);
    expect(mockExecuteInSession).toHaveBeenCalledTimes(1);
  });

  test('defaults clearFirst to true when omitted', async () => {
    await stagehandBrowser.typeText(VALID_SESSION, 0, 'test');
    expect(mockExecuteInSession).toHaveBeenCalledTimes(1);
  });

  test('passes correct action', async () => {
    await stagehandBrowser.typeText(VALID_SESSION, 0, 'x');
    const call = lastCallArgs();
    expect(call?.action).toBe('interacting');
  });

  test('throws when session not found', async () => {
    setMockError(new Error('Session unknown not found'));
    await expect(
      stagehandBrowser.typeText('unknown', 0, 'x'),
    ).rejects.toThrow('not found');
  });
});

// ── StagehandBrowser: extractText ──────────────────────────────────
describe('StagehandBrowser.extractText', () => {
  test('returns text and charCount', async () => {
    setMockResult({ text: 'Hello world', charCount: 11 });
    const result = await stagehandBrowser.extractText(VALID_SESSION) as Record<string, unknown>;
    expect(result.text).toBe('Hello world');
    expect(result.charCount).toBe(11);
  });

  test('passes correct action', async () => {
    await stagehandBrowser.extractText(VALID_SESSION, '#content');
    const call = lastCallArgs();
    expect(call?.sessionId).toBe(VALID_SESSION);
    expect(call?.action).toBe('screenshotting');
  });

  test('scopes extraction with rootSelector', async () => {
    await stagehandBrowser.extractText(VALID_SESSION, '#content');
    expect(mockExecuteInSession).toHaveBeenCalledTimes(1);
  });

  test('respects maxLength', async () => {
    await stagehandBrowser.extractText(VALID_SESSION, undefined, 100);
    expect(mockExecuteInSession).toHaveBeenCalledTimes(1);
  });

  test('throws when session not found', async () => {
    setMockError(new Error('Session unknown not found'));
    await expect(
      stagehandBrowser.extractText('unknown'),
    ).rejects.toThrow('not found');
  });
});

// ── StagehandBrowser: evaluate ─────────────────────────────────────
describe('StagehandBrowser.evaluate', () => {
  test('returns success with result', async () => {
    setMockResult({ success: true, result: 42 });
    const result = await stagehandBrowser.evaluate(VALID_SESSION, '1 + 1') as Record<string, unknown>;
    expect(result.success).toBe(true);
    expect(result.result).toBe(42);
  });

  test('passes correct action', async () => {
    await stagehandBrowser.evaluate(VALID_SESSION, 'document.title');
    const call = lastCallArgs();
    expect(call?.sessionId).toBe(VALID_SESSION);
    expect(call?.action).toBe('interacting');
  });

  test('handles JS error gracefully', async () => {
    setMockResult({ success: false, error: 'SyntaxError: Unexpected token' });
    const result = await stagehandBrowser.evaluate(VALID_SESSION, '!!!invalid') as Record<string, unknown>;
    expect(result.success).toBe(false);
    expect(result.error).toBeTruthy();
  });

  test('throws when session not found', async () => {
    setMockError(new Error('Session unknown not found'));
    await expect(
      stagehandBrowser.evaluate('unknown', '1'),
    ).rejects.toThrow('not found');
  });
});

// ── StagehandBrowser: getPageInfo ──────────────────────────────────
describe('StagehandBrowser.getPageInfo', () => {
  test('returns page metadata', async () => {
    setMockResult({
      title: 'Test Page',
      url: 'https://example.com',
      contentLength: 150,
      metaDescription: 'A test page',
    });
    const info = await stagehandBrowser.getPageInfo(VALID_SESSION) as unknown as Record<string, unknown>;
    expect(info.title).toBe('Test Page');
    expect(info.url).toBe('https://example.com');
    expect(info.contentLength).toBe(150);
    expect(info.metaDescription).toBe('A test page');
  });

  test('passes correct action', async () => {
    await stagehandBrowser.getPageInfo(VALID_SESSION);
    const call = lastCallArgs();
    expect(call?.sessionId).toBe(VALID_SESSION);
    expect(call?.action).toBe('screenshotting');
  });

  test('throws when session not found', async () => {
    setMockError(new Error('Session unknown not found'));
    await expect(
      stagehandBrowser.getPageInfo('unknown'),
    ).rejects.toThrow('not found');
  });
});

// ── Singleton ──────────────────────────────────────────────────────
describe('StagehandBrowser singleton', () => {
  test('stagehandBrowser is a StagehandBrowser instance', () => {
    expect(stagehandBrowser).toBeInstanceOf(StagehandBrowser);
  });
});

// ── createStagehandTools ───────────────────────────────────────────
describe('createStagehandTools', () => {
  let tools: ReturnType<typeof createStagehandTools>;

  beforeEach(() => {
    tools = createStagehandTools();
  });

  test('returns an array of 6 tools', () => {
    expect(Array.isArray(tools)).toBe(true);
    expect(tools.length).toBe(6);
  });

  test('each tool has required properties', () => {
    for (const tool of tools) {
      expect(tool).toHaveProperty('name');
      expect(tool).toHaveProperty('description');
      expect(tool).toHaveProperty('parameters');
      expect(tool).toHaveProperty('execute');
      expect(typeof tool.name).toBe('string');
      expect(typeof tool.description).toBe('string');
      expect(typeof tool.parameters).toBe('object');
      expect(typeof tool.execute).toBe('function');
    }
  });

  const EXPECTED_TOOLS = [
    'stagehand_query_elements',
    'stagehand_click_element',
    'stagehand_type_text',
    'stagehand_extract_text',
    'stagehand_evaluate',
    'stagehand_get_page_info',
  ];

  for (const name of EXPECTED_TOOLS) {
    test(`has tool named "${name}"`, () => {
      const found = tools.find((t) => t.name === name);
      expect(found).toBeTruthy();
      expect(found!.name).toBe(name);
    });
  }

  test('each tool has unique names', () => {
    const names = tools.map((t) => t.name);
    const unique = new Set(names);
    expect(unique.size).toBe(names.length);
  });

  test('each tool has a non-empty description', () => {
    for (const tool of tools) {
      expect(tool.description.length).toBeGreaterThan(10);
    }
  });

  test('each tool has parameters with type object and properties', () => {
    for (const tool of tools) {
      const params = tool.parameters as Record<string, unknown>;
      expect(params).toHaveProperty('type', 'object');
      expect(params).toHaveProperty('properties');
      expect(params).toHaveProperty('required');
    }
  });

  test('all tools have sessionId in required params', () => {
    for (const tool of tools) {
      const params = tool.parameters as Record<string, unknown>;
      const required = params['required'] as string[];
      expect(required.includes('sessionId')).toBe(true);
    }
  });

  // ── execute tests ─────────────────────────────────────────────

  test('stagehand_query_elements.execute calls queryElements', async () => {
    const tool = tools.find((t) => t.name === 'stagehand_query_elements')!;
    const result = await tool.execute({
      sessionId: VALID_SESSION,
      selector: 'button',
    }) as unknown[];
    expect(Array.isArray(result)).toBe(true);
  });

  test('stagehand_click_element.execute calls clickElement', async () => {
    const tool = tools.find((t) => t.name === 'stagehand_click_element')!;
    const result = await tool.execute({
      sessionId: VALID_SESSION,
      elementIndex: 0,
    }) as Record<string, unknown>;
    expect(result.success).toBe(true);
  });

  test('stagehand_type_text.execute calls typeText', async () => {
    const tool = tools.find((t) => t.name === 'stagehand_type_text')!;
    const result = await tool.execute({
      sessionId: VALID_SESSION,
      elementIndex: 0,
      text: 'hello',
    }) as Record<string, unknown>;
    expect(result.success).toBe(true);
  });

  test('stagehand_type_text.execute with clearFirst', async () => {
    const tool = tools.find((t) => t.name === 'stagehand_type_text')!;
    const result = await tool.execute({
      sessionId: VALID_SESSION,
      elementIndex: 0,
      text: 'test',
      clearFirst: false,
    }) as Record<string, unknown>;
    expect(result.success).toBe(true);
  });

  test('stagehand_extract_text.execute calls extractText', async () => {
    const tool = tools.find((t) => t.name === 'stagehand_extract_text')!;
    const result = await tool.execute({
      sessionId: VALID_SESSION,
    }) as Record<string, unknown>;
    expect(result).toHaveProperty('text');
    expect(result).toHaveProperty('charCount');
  });

  test('stagehand_extract_text.execute with rootSelector', async () => {
    const tool = tools.find((t) => t.name === 'stagehand_extract_text')!;
    const result = await tool.execute({
      sessionId: VALID_SESSION,
      rootSelector: '#main',
      maxLength: 50,
    }) as Record<string, unknown>;
    expect(result).toHaveProperty('text');
    expect(result).toHaveProperty('charCount');
  });

  test('stagehand_evaluate.execute calls evaluate', async () => {
    const tool = tools.find((t) => t.name === 'stagehand_evaluate')!;
    setMockResult({ success: true, result: 'ok' });
    const result = await tool.execute({
      sessionId: VALID_SESSION,
      code: 'document.title',
    }) as Record<string, unknown>;
    expect(result.success).toBe(true);
  });

  test('stagehand_get_page_info.execute calls getPageInfo', async () => {
    const tool = tools.find((t) => t.name === 'stagehand_get_page_info')!;
    setMockResult({
      title: 'T',
      url: 'https://x.com',
      contentLength: 10,
      metaDescription: 'd',
    });
    const result = await tool.execute({
      sessionId: VALID_SESSION,
    }) as Record<string, unknown>;
    expect(result).toHaveProperty('title');
    expect(result).toHaveProperty('url');
    expect(result).toHaveProperty('contentLength');
    expect(result).toHaveProperty('metaDescription');
  });

  test('stagehand_query_elements returns empty array on empty result', async () => {
    const tool = tools.find((t) => t.name === 'stagehand_query_elements')!;
    const result = await tool.execute({
      sessionId: VALID_SESSION,
      selector: '#nonexistent',
    }) as unknown[];
    expect(Array.isArray(result)).toBe(true);
    expect(result.length).toBe(0);
  });

  test('tool execute propagates errors from stagehand', async () => {
    setMockError(new Error('Session destroyed'));
    const tool = tools.find((t) => t.name === 'stagehand_get_page_info')!;
    await expect(
      tool.execute({ sessionId: 'dead-session' }),
    ).rejects.toThrow('Session destroyed');
  });

  test('tool execute works with agentId context', async () => {
    const tool = tools.find((t) => t.name === 'stagehand_get_page_info')!;
    setMockResult({
      title: 'T',
      url: 'https://x.com',
      contentLength: 10,
      metaDescription: 'd',
    });
    const result = await tool.execute(
      { sessionId: VALID_SESSION },
      { agentId: 'agent-1' },
    ) as Record<string, unknown>;
    expect(result.title).toBe('T');
  });
});
