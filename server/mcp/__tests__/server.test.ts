import { describe, test, expect, beforeEach } from 'bun:test';
import {
  registerLocalTool, unregisterLocalTool, getLocalTools,
  registerLocalResource, getLocalResources,
  executeToolCall, getServerStatus, clearLocalState,
} from '../server';
import { setPermissionsConfig, clearAuditLog } from '../permissions';
import type { McpPermissionsConfig } from '../types';

describe('MCP Server', () => {
  beforeEach(() => {
    const freshConfig: McpPermissionsConfig = {
      permissions: [], defaultMaxCallsPerMinute: 30, auditLogEnabled: true,
    };
    setPermissionsConfig(freshConfig);
    clearAuditLog();
    clearLocalState();
  });

  describe('registerLocalTool', () => {
    test('registers a new tool', () => {
      registerLocalTool({ name: 'greet', description: 'Greets the user', inputSchema: {} });
      const tools = getLocalTools();
      expect(tools).toHaveLength(1);
      expect(tools[0].name).toBe('greet');
    });

    test('updates existing tool with same name', () => {
      registerLocalTool({ name: 'greet', description: 'v1', inputSchema: {} });
      registerLocalTool({ name: 'greet', description: 'v2', inputSchema: {} });
      const tools = getLocalTools();
      expect(tools).toHaveLength(1);
      expect(tools[0].description).toBe('v2');
    });

    test('supports multiple tools', () => {
      registerLocalTool({ name: 'tool1', description: '', inputSchema: {} });
      registerLocalTool({ name: 'tool2', description: '', inputSchema: {} });
      expect(getLocalTools()).toHaveLength(2);
    });
  });

  describe('unregisterLocalTool', () => {
    test('removes an existing tool', () => {
      registerLocalTool({ name: 'temp', description: '', inputSchema: {} });
      unregisterLocalTool('temp');
      expect(getLocalTools()).toHaveLength(0);
    });

    test('does nothing when tool does not exist', () => {
      unregisterLocalTool('nonexistent');
      expect(getLocalTools()).toHaveLength(0);
    });
  });

  describe('registerLocalResource', () => {
    test('registers a new resource', () => {
      registerLocalResource({ uri: 'local://config', name: 'Config', description: 'App config', mimeType: 'application/json' });
      const resources = getLocalResources();
      expect(resources).toHaveLength(1);
      expect(resources[0].uri).toBe('local://config');
    });

    test('updates existing resource with same uri', () => {
      registerLocalResource({ uri: 'local://cfg', name: 'v1', description: '', mimeType: 'text/plain' });
      registerLocalResource({ uri: 'local://cfg', name: 'v2', description: '', mimeType: 'text/plain' });
      expect(getLocalResources()).toHaveLength(1);
      expect(getLocalResources()[0].name).toBe('v2');
    });
  });

  describe('executeToolCall', () => {
    test('returns error for unknown local tool', async () => {
      const result = await executeToolCall({ serverId: '_local', toolName: 'nope', toolArgs: {} });
      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    test('executes registered local tool', async () => {
      registerLocalTool({ name: 'hello', description: '', inputSchema: {} });
      const result = await executeToolCall({ serverId: '_local', toolName: 'hello', toolArgs: {} });
      expect(result.success).toBe(true);
    });

    test('blocks dangerous tool name', async () => {
      const result = await executeToolCall({ serverId: '_local', toolName: 'eval', toolArgs: {} });
      expect(result.success).toBe(false);
      expect(result.error).toContain('blocked');
    });

    test('blocks path traversal in args', async () => {
      const result = await executeToolCall({ serverId: '_local', toolName: 'read', toolArgs: { path: '../etc' } });
      expect(result.success).toBe(false);
      expect(result.error).toContain('Path traversal');
    });

    test('returns error for unknown server (non-local)', async () => {
      const result = await executeToolCall({ serverId: 'unknown', toolName: 'calc', toolArgs: {} });
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });
  });

  describe('getServerStatus', () => {
    test('returns connected servers and local tool count', async () => {
      registerLocalTool({ name: 'a', description: '', inputSchema: {} });
      registerLocalTool({ name: 'b', description: '', inputSchema: {} });
      const status = await getServerStatus();
      expect(status).toHaveProperty('connected');
      expect(status).toHaveProperty('localTools');
      expect(status.localTools).toBe(2);
    });
  });
});
