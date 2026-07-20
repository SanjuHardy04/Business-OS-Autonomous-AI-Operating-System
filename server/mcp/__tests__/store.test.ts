import { describe, test, expect, beforeAll, afterAll, beforeEach } from 'bun:test';
import { join } from 'path';
import { existsSync, mkdirSync, rmSync } from 'fs';
import { homedir } from 'os';
import { BaseFileStore } from '../../lib/BaseFileStore';
import type { McpRegisteredServer, McpConfig, McpPermissionsConfig } from '../types';

const TEST_DIR = join(homedir(), '.business-os-test-mcp-store');

class McpConfigStoreTest extends BaseFileStore<McpConfig> {
  constructor() {
    super({ domain: 'MCP_TEST', fileName: 'mcp-test-config.json', dataDir: TEST_DIR });
  }
  protected createDefault(): McpConfig | null {
    return { servers: [], autoDiscovery: true, maxToolsPerServer: 50, healthCheckIntervalMs: 60000 };
  }
  get(): McpConfig | null { return this.getRaw(); }
}

class McpPermissionsStoreTest extends BaseFileStore<McpPermissionsConfig> {
  constructor() {
    super({ domain: 'MCP_PERM_TEST', fileName: 'mcp-test-permissions.json', dataDir: TEST_DIR });
  }
  protected createDefault(): McpPermissionsConfig | null {
    return { permissions: [], defaultMaxCallsPerMinute: 30, auditLogEnabled: true };
  }
  get(): McpPermissionsConfig | null { return this.getRaw(); }
}

describe('MCP Store', () => {
  let configStore: McpConfigStoreTest;
  let permissionsStore: McpPermissionsStoreTest;

  beforeAll(() => {
    if (!existsSync(TEST_DIR)) mkdirSync(TEST_DIR, { recursive: true });
  });

  afterAll(() => {
    rmSync(TEST_DIR, { recursive: true, force: true });
  });

  beforeEach(() => {
    try { rmSync(TEST_DIR, { recursive: true, force: true }); } catch {}
    mkdirSync(TEST_DIR, { recursive: true });
    configStore = new McpConfigStoreTest();
    permissionsStore = new McpPermissionsStoreTest();
  });

  describe('McpConfigStore', () => {
    test('creates default config on first get', () => {
      configStore = new McpConfigStoreTest();
      const config = configStore.get();
      expect(config).not.toBeNull();
      expect(config!.servers).toEqual([]);
      expect(config!.autoDiscovery).toBe(true);
    });

    test('persists servers', () => {
      const config = configStore.get()!;
      const server: McpRegisteredServer = {
        id: 'test-server', transport: { type: 'stdio', timeoutMs: 30000, retryCount: 3 },
        status: 'disconnected', enabled: true, tools: [], resources: [], prompts: [],
      };
      config.servers.push(server);
      configStore.doAtomicWrite(config);
      configStore.invalidateCache();
      const reloaded = configStore.get()!;
      expect(reloaded.servers).toHaveLength(1);
      expect(reloaded.servers[0].id).toBe('test-server');
    });

    test('doAtomicWrite returns true on success', () => {
      const config = configStore.get()!;
      const result = configStore.doAtomicWrite(config);
      expect(result).toBe(true);
    });

    test('health returns expected keys', () => {
      const health = configStore.health();
      expect(health).toHaveProperty('ok');
      expect(health).toHaveProperty('filePath');
      expect(health).toHaveProperty('exists');
    });
  });

  describe('McpPermissionsStore', () => {
    test('creates default config on first get', () => {
      const config = permissionsStore.get()!;
      expect(config.permissions).toEqual([]);
      expect(config.auditLogEnabled).toBe(true);
    });

    test('persists permission entries', () => {
      const config = permissionsStore.get()!;
      config.permissions.push({
        agentId: 'agent-1', allowedTools: ['calc'], blockedTools: [], allowedServers: [], allowedCategories: [], blockedCategories: [], allowedRiskLevels: [], maxCallsPerMinute: 60,
      });
      permissionsStore.doAtomicWrite(config);
      permissionsStore.invalidateCache();
      const reloaded = permissionsStore.get()!;
      expect(reloaded.permissions).toHaveLength(1);
      expect(reloaded.permissions[0].agentId).toBe('agent-1');
    });
  });
});
