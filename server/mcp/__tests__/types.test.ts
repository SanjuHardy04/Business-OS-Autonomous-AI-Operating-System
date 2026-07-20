import { describe, test, expect } from 'bun:test';
import {
  McpConfigSchema, McpRegisteredServerSchema, McpTransportConfigSchema,
  McpToolSchema, McpResourceSchema, McpPromptSchema,
  McpCallRequestSchema, McpCallResultSchema, McpAuditLogSchema,
  AgentPermissionSchema, McpPermissionsConfigSchema,
} from '../types';

describe('McpTypes', () => {
  test('McpTransportConfig defaults', () => {
    const result = McpTransportConfigSchema.parse({ type: 'stdio' });
    expect(result.type).toBe('stdio');
    expect(result.timeoutMs).toBe(30000);
    expect(result.retryCount).toBe(3);
  });

  test('McpTransportConfig accepts streamable-http', () => {
    const result = McpTransportConfigSchema.parse({
      type: 'streamable-http',
      url: 'https://example.com/mcp',
      apiKey: 'sk-test',
    });
    expect(result.type).toBe('streamable-http');
    expect(result.url).toBe('https://example.com/mcp');
    expect(result.apiKey).toBe('sk-test');
  });

  test('McpTransportConfig rejects empty type', () => {
    expect(() => McpTransportConfigSchema.parse({ type: '' })).toThrow();
  });

  test('McpTool defaults', () => {
    const result = McpToolSchema.parse({ name: 'test_tool' });
    expect(result.name).toBe('test_tool');
    expect(result.description).toBe('');
    expect(result.inputSchema).toEqual({});
  });

  test('McpTool rejects empty name', () => {
    expect(() => McpToolSchema.parse({ name: '' })).toThrow();
  });

  test('McpTool accepts optional toolVersion', () => {
    const result = McpToolSchema.parse({ name: 'calc', toolVersion: '1.0.0' });
    expect(result.toolVersion).toBe('1.0.0');
  });

  test('McpTool toolVersion is optional', () => {
    const result = McpToolSchema.parse({ name: 'calc' });
    expect(result.toolVersion).toBeUndefined();
  });

  test('McpResource defaults', () => {
    const result = McpResourceSchema.parse({ uri: 'test://uri', name: 'Test Resource' });
    expect(result.name).toBe('Test Resource');
    expect(result.mimeType).toBe('text/plain');
  });

  test('McpPrompt with arguments', () => {
    const result = McpPromptSchema.parse({
      name: 'ask',
      description: 'Ask a question',
      arguments: [{ name: 'question', required: true }],
    });
    expect(result.arguments).toHaveLength(1);
    expect(result.arguments[0].required).toBe(true);
  });

  test('McpRegisteredServer defaults', () => {
    const result = McpRegisteredServerSchema.parse({
      id: 'test-server',
      transport: { type: 'stdio' },
    });
    expect(result.status).toBe('disconnected');
    expect(result.enabled).toBe(true);
    expect(result.tools).toEqual([]);
  });

  test('McpRegisteredServer with tools', () => {
    const result = McpRegisteredServerSchema.parse({
      id: 'tools-server',
      transport: { type: 'streamable-http', url: 'https://mcp.example.com' },
      tools: [{ name: 'calc', description: 'Calculator' }],
    });
    expect(result.tools).toHaveLength(1);
    expect(result.tools[0].name).toBe('calc');
  });

  test('McpConfig defaults', () => {
    const result = McpConfigSchema.parse({});
    expect(result.servers).toEqual([]);
    expect(result.autoDiscovery).toBe(true);
    expect(result.maxToolsPerServer).toBe(50);
    expect(result.healthCheckIntervalMs).toBe(60000);
  });

  test('McpConfig rejects invalid maxTools', () => {
    expect(() => McpConfigSchema.parse({ maxToolsPerServer: 0 })).toThrow();
  });

  test('McpConfig rejects negative healthCheckInterval', () => {
    expect(() => McpConfigSchema.parse({ healthCheckIntervalMs: -1 })).toThrow();
  });

  test('McpCallRequest validation', () => {
    const result = McpCallRequestSchema.parse({
      serverId: 's1',
      toolName: 'greet',
      arguments: { name: 'World' },
    });
    expect(result.serverId).toBe('s1');
    expect(result.toolName).toBe('greet');
  });

  test('McpCallRequest rejects empty serverId', () => {
    expect(() => McpCallRequestSchema.parse({ serverId: '', toolName: 'x' })).toThrow();
  });

  test('McpCallResult schema', () => {
    const result = McpCallResultSchema.parse({
      success: true,
      serverId: 's1',
      toolName: 'calc',
      durationMs: 42,
    });
    expect(result.success).toBe(true);
    expect(result.durationMs).toBe(42);
  });

  test('McpAuditLog schema', () => {
    const result = McpAuditLogSchema.parse({
      id: 'audit-1',
      timestamp: '2026-01-01T00:00:00Z',
      serverId: 's1',
      toolName: 'calc',
      arguments: { x: 1 },
      result: 'allowed',
      durationMs: 10,
    });
    expect(result.id).toBe('audit-1');
    expect(result.arguments).toEqual({ x: 1 });
  });

  test('AgentPermission schema', () => {
    const result = AgentPermissionSchema.parse({
      agentId: 'agent-1',
      allowedTools: ['calc', 'search'],
      blockedTools: ['exec'],
    });
    expect(result.maxCallsPerMinute).toBe(60);
    expect(result.allowedTools).toHaveLength(2);
  });

  test('McpPermissionsConfig defaults', () => {
    const result = McpPermissionsConfigSchema.parse({});
    expect(result.defaultMaxCallsPerMinute).toBe(30);
    expect(result.auditLogEnabled).toBe(true);
  });
});
