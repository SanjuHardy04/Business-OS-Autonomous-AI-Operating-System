import { describe, test, expect, beforeEach } from 'bun:test';
import { registerLocalTool, registerToolHandler, clearLocalState, getLocalTools, executeToolCall } from '../../mcp/server';
import { BROWSER_TOOLS, BROWSER_TOOL_HANDLERS, handleBrowserNavigate, handleBrowserClick, handleBrowserScreenshot } from '../tools';
import { setPermissionsConfig, clearAuditLog } from '../../mcp/permissions';
import type { McpPermissionsConfig } from '../../mcp/types';

describe('Browser Tool Registration', () => {
  beforeEach(() => {
    const freshConfig: McpPermissionsConfig = {
      permissions: [], defaultMaxCallsPerMinute: 30, auditLogEnabled: false,
    };
    setPermissionsConfig(freshConfig);
    clearAuditLog();
    clearLocalState();
  });

  test('all browser tools are valid McpTool objects', () => {
    expect(BROWSER_TOOLS.length).toBe(6);

    for (const tool of BROWSER_TOOLS) {
      expect(tool.name).toBeDefined();
      expect(tool.name).toMatch(/^browser_/);
      expect(tool.description).toBeDefined();
      expect(tool.inputSchema).toBeDefined();
      expect(tool.inputSchema.type).toBe('object');
    }
  });

  test('tools can be registered via MCP server', () => {
    for (const tool of BROWSER_TOOLS) {
      registerLocalTool(tool);
    }
    const tools = getLocalTools();
    expect(tools).toHaveLength(BROWSER_TOOLS.length);
    expect(tools.map(t => t.name)).toContain('browser_navigate');
    expect(tools.map(t => t.name)).toContain('browser_click');
    expect(tools.map(t => t.name)).toContain('browser_type');
    expect(tools.map(t => t.name)).toContain('browser_screenshot');
    expect(tools.map(t => t.name)).toContain('browser_get_content');
    expect(tools.map(t => t.name)).toContain('browser_scroll');
  });

  test('browser_navigate tool has required url param', () => {
    const tool = BROWSER_TOOLS.find(t => t.name === 'browser_navigate')!;
    expect(tool.inputSchema.required).toContain('url');
    expect(tool.inputSchema.properties.url).toBeDefined();
    expect(tool.inputSchema.properties.url.type).toBe('string');
  });

  test('browser_click tool has required selector and sessionId', () => {
    const tool = BROWSER_TOOLS.find(t => t.name === 'browser_click')!;
    expect(tool.inputSchema.required).toContain('selector');
    expect(tool.inputSchema.required).toContain('sessionId');
  });

  test('browser_screenshot tool has required sessionId and optional fullPage', () => {
    const tool = BROWSER_TOOLS.find(t => t.name === 'browser_screenshot')!;
    expect(tool.inputSchema.required).toContain('sessionId');
    expect(tool.inputSchema.properties.fullPage).toBeDefined();
  });
});

describe('Browser Tool Handlers (graceful degradation)', () => {
  beforeEach(() => {
    const freshConfig: McpPermissionsConfig = {
      permissions: [], defaultMaxCallsPerMinute: 30, auditLogEnabled: false,
    };
    setPermissionsConfig(freshConfig);
    clearAuditLog();
    clearLocalState();
  });

  test('handleBrowserNavigate returns error when engine not ready', async () => {
    const result = await handleBrowserNavigate({ url: 'https://example.com' });
    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
    expect(result.error).toMatch(/not initialized|not ready|init/);
  });

  test('handleBrowserClick returns error when engine not ready', async () => {
    const result = await handleBrowserClick({ selector: '#btn', sessionId: 's1' });
    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
  });

  test('handleBrowserScreenshot returns error when engine not ready', async () => {
    const result = await handleBrowserScreenshot({ sessionId: 's1' });
    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
  });

  test('handleBrowserClick returns error (engine not ready precedes selector check)', async () => {
    const result = await handleBrowserClick({ selector: '', sessionId: 's1' });
    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
  });

  test('handler dispatch via executeToolCall with no handler fails gracefully', async () => {
    registerLocalTool({ name: 'browser_navigate', description: '', inputSchema: {} });
    const result = await executeToolCall({ serverId: '_local', toolName: 'browser_navigate', toolArgs: { url: 'https://example.com' } });
    expect(result.success).toBe(true);
  });

  test('handler dispatch with registered handler works', async () => {
    registerLocalTool({ name: 'browser_navigate', description: '', inputSchema: {} });
    registerToolHandler('browser_navigate', async (args) => {
      return { success: true, content: { title: 'Mock', url: String(args.url || '') } };
    });
    const result = await executeToolCall({ serverId: '_local', toolName: 'browser_navigate', toolArgs: { url: 'https://example.com' } });
    expect(result.success).toBe(true);
    const content = result.content as { url: string };
    expect(content.url).toBe('https://example.com');
  });
});
