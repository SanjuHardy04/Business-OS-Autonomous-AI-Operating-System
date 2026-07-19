import { describe, it, expect, beforeEach } from 'bun:test';
import { SaaSGateway } from '../engine';
import type { SaaSAdapter } from '../engine';
import type { SaaSAuthConfig } from '../types';

const TEST_API_KEY: SaaSAuthConfig = {
  type: 'api_key',
  apiKey: 'test-key',
  headerName: 'Authorization',
  headerTemplate: 'Bearer {apiKey}',
};

class MockAdapter implements SaaSAdapter {
  readonly metadata = {
    id: 'mock-service',
    name: 'Mock Service',
    description: 'A mock adapter for testing',
    tools: [
      { name: 'ping', description: 'Ping the service', inputSchema: { type: 'object', properties: { message: { type: 'string' } } } },
      { name: 'echo', description: 'Echo back input', inputSchema: {} },
    ],
    authType: 'api_key' as const,
  };

  public isConnectedVal = false;
  public connectShouldFail = false;
  public toolShouldFail = false;
  public lastTool: string | null = null;
  public lastArgs: Record<string, unknown> | null = null;

  async connect(_auth: SaaSAuthConfig): Promise<void> {
    if (this.connectShouldFail) throw new Error('Connect failed');
    this.isConnectedVal = true;
  }

  async disconnect(): Promise<void> {
    this.isConnectedVal = false;
  }

  isConnected(): boolean {
    return this.isConnectedVal;
  }

  async executeTool(toolName: string, args: Record<string, unknown>): Promise<{ success: boolean; content?: unknown; error?: string }> {
    this.lastTool = toolName;
    this.lastArgs = args;
    if (this.toolShouldFail) return { success: false, error: 'Tool execution failed' };
    return { success: true, content: { result: `executed ${toolName}`, args } };
  }
}

describe('SaaSGateway', () => {
  let gateway: SaaSGateway;
  let mockAdapter: MockAdapter;

  beforeEach(() => {
    gateway = new SaaSGateway();
    mockAdapter = new MockAdapter();
    gateway.registerAdapter(mockAdapter);
  });

  it('should register an adapter', () => {
    const adapters = gateway.listAdapters();
    expect(adapters).toHaveLength(1);
    expect(adapters[0].id).toBe('mock-service');
  });

  it('should list adapter metadata', () => {
    const adapters = gateway.listAdapters();
    expect(adapters[0].name).toBe('Mock Service');
    expect(adapters[0].tools).toHaveLength(2);
  });

  it('should unregister an adapter', () => {
    expect(gateway.unregisterAdapter('mock-service')).toBe(true);
    expect(gateway.listAdapters()).toHaveLength(0);
  });

  it('should return false for unregistering unknown adapter', () => {
    expect(gateway.unregisterAdapter('unknown')).toBe(false);
  });

  it('should get a registered adapter', () => {
    const adapter = gateway.getAdapter('mock-service');
    expect(adapter).toBeDefined();
    expect(adapter!.metadata.id).toBe('mock-service');
  });

  it('should create a connector', async () => {
    const connector = await gateway.createConnector({
      name: 'Test Connector',
      adapterType: 'mock-service',
      auth: TEST_API_KEY,
    });
    expect(connector.id).toBeDefined();
    expect(connector.name).toBe('Test Connector');
    expect(connector.status).toBe('disconnected');
    expect(connector.createdAt).toBeGreaterThan(0);
  });

  it('should throw when creating connector with unknown adapter', async () => {
    await expect(gateway.createConnector({
      name: 'Bad', adapterType: 'unknown', auth: TEST_API_KEY,
    })).rejects.toThrow('Unknown adapter type');
  });

  it('should get a connector by id', async () => {
    const created = await gateway.createConnector({
      name: 'Test', adapterType: 'mock-service', auth: TEST_API_KEY,
    });
    const found = gateway.getConnector(created.id);
    expect(found).toBeDefined();
    expect(found!.id).toBe(created.id);
  });

  it('should return undefined for unknown connector id', () => {
    expect(gateway.getConnector('unknown')).toBeUndefined();
  });

  it('should list all connectors', async () => {
    await gateway.createConnector({ name: 'A', adapterType: 'mock-service', auth: TEST_API_KEY });
    await gateway.createConnector({ name: 'B', adapterType: 'mock-service', auth: TEST_API_KEY });
    expect(gateway.listConnectors()).toHaveLength(2);
  });

  it('should filter connectors by adapter type', async () => {
    await gateway.createConnector({ name: 'A', adapterType: 'mock-service', auth: TEST_API_KEY });
    expect(gateway.listConnectors('mock-service')).toHaveLength(1);
    expect(gateway.listConnectors('other')).toHaveLength(0);
  });

  it('should update a connector', async () => {
    const created = await gateway.createConnector({
      name: 'Original', adapterType: 'mock-service', auth: TEST_API_KEY,
    });
    const updated = gateway.updateConnector(created.id, { name: 'Updated' });
    expect(updated.name).toBe('Updated');
    expect(updated.updatedAt).toBeGreaterThan(created.updatedAt);
  });

  it('should throw when updating unknown connector', () => {
    expect(() => gateway.updateConnector('unknown', { name: 'x' })).toThrow('Connector not found');
  });

  it('should delete a connector', async () => {
    const created = await gateway.createConnector({
      name: 'ToDelete', adapterType: 'mock-service', auth: TEST_API_KEY,
    });
    expect(gateway.deleteConnector(created.id)).toBe(true);
    expect(gateway.getConnector(created.id)).toBeUndefined();
  });

  it('should return false when deleting unknown connector', () => {
    expect(gateway.deleteConnector('unknown')).toBe(false);
  });

  it('should connect a connector', async () => {
    const created = await gateway.createConnector({
      name: 'C', adapterType: 'mock-service', auth: TEST_API_KEY,
    });
    const connected = await gateway.connectConnector(created.id);
    expect(connected.status).toBe('connected');
    expect(mockAdapter.isConnectedVal).toBe(true);
  });

  it('should fail to connect when adapter throws', async () => {
    mockAdapter.connectShouldFail = true;
    const created = await gateway.createConnector({
      name: 'C', adapterType: 'mock-service', auth: TEST_API_KEY,
    });
    await expect(gateway.connectConnector(created.id)).rejects.toThrow('Connect failed');
  });

  it('should disconnect a connector', async () => {
    const created = await gateway.createConnector({
      name: 'C', adapterType: 'mock-service', auth: TEST_API_KEY,
    });
    await gateway.connectConnector(created.id);
    const disconnected = await gateway.disconnectConnector(created.id);
    expect(disconnected.status).toBe('disconnected');
    expect(mockAdapter.isConnectedVal).toBe(false);
  });

  it('should throw when connecting unknown connector', async () => {
    await expect(gateway.connectConnector('unknown')).rejects.toThrow('Connector not found');
  });

  it('should execute a tool on a connected connector', async () => {
    const created = await gateway.createConnector({
      name: 'Exec', adapterType: 'mock-service', auth: TEST_API_KEY,
    });
    await gateway.connectConnector(created.id);
    const result = await gateway.callTool(created.id, 'ping', { message: 'hello' });
    expect(result.success).toBe(true);
    expect(result.content).toBeDefined();
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
  });

  it('should fail when connector not found', async () => {
    const result = await gateway.callTool('unknown', 'ping', {});
    expect(result.success).toBe(false);
    expect(result.error).toContain('Connector not found');
  });

  it('should fail when connector not connected', async () => {
    const created = await gateway.createConnector({
      name: 'Disc', adapterType: 'mock-service', auth: TEST_API_KEY,
    });
    const result = await gateway.callTool(created.id, 'ping', {});
    expect(result.success).toBe(false);
    expect(result.error).toContain('not connected');
  });

  it('should fail when connector is disabled', async () => {
    const created = await gateway.createConnector({
      name: 'Dis', adapterType: 'mock-service', auth: TEST_API_KEY,
    });
    await gateway.connectConnector(created.id);
    gateway.updateConnector(created.id, { enabled: false });
    const result = await gateway.callTool(created.id, 'ping', {});
    expect(result.success).toBe(false);
    expect(result.error).toContain('disabled');
  });

  it('should fail when adapter tool errors', async () => {
    mockAdapter.toolShouldFail = true;
    const created = await gateway.createConnector({
      name: 'Fail', adapterType: 'mock-service', auth: TEST_API_KEY,
    });
    await gateway.connectConnector(created.id);
    const result = await gateway.callTool(created.id, 'ping', {});
    expect(result.success).toBe(false);
    expect(result.error).toContain('Tool execution failed');
  });

  it('should list available tools for all adapters', () => {
    const tools = gateway.listAvailableTools();
    expect(tools).toHaveLength(2);
    expect(tools.map(t => t.name)).toContain('ping');
    expect(tools.map(t => t.name)).toContain('echo');
  });

  it('should list available tools for a specific connector', async () => {
    const created = await gateway.createConnector({
      name: 'T', adapterType: 'mock-service', auth: TEST_API_KEY,
    });
    const tools = gateway.listAvailableTools(created.id);
    expect(tools).toHaveLength(2);
  });

  it('should return empty tools for unknown connector', () => {
    const tools = gateway.listAvailableTools('unknown');
    expect(tools).toHaveLength(0);
  });

  it('should return stats', async () => {
    const stats = gateway.getStats();
    expect(stats.totalConnectors).toBe(0);
    expect(stats.totalAdapters).toBe(1);
    expect(stats.toolsAvailable).toBe(2);
    expect(stats.uptimeMs).toBeGreaterThanOrEqual(0);
  });

  it('should return health', () => {
    const health = gateway.getHealth();
    expect(health.ok).toBe(true);
    expect(health.connectedAdapters).toContain('mock-service');
  });

  it('should track call statistics', async () => {
    const created = await gateway.createConnector({
      name: 'Stats', adapterType: 'mock-service', auth: TEST_API_KEY,
    });
    await gateway.connectConnector(created.id);
    await gateway.callTool(created.id, 'ping', {});
    const stats = gateway.getStats();
    expect(stats.callsTotal).toBe(1);
    expect(stats.callsSucceeded).toBe(1);
    expect(stats.callsFailed).toBe(0);
  });

  it('should allow calls within rate limit', async () => {
    const created = await gateway.createConnector({
      name: 'Limit', adapterType: 'mock-service', auth: TEST_API_KEY,
      rateLimit: { maxRequestsPerMinute: 100, maxRequestsPerHour: 1000, concurrency: 5 },
    });
    await gateway.connectConnector(created.id);
    for (let i = 0; i < 5; i++) {
      const result = await gateway.callTool(created.id, 'ping', {});
      expect(result.success).toBe(true);
    }
  });

  it('should reset rate limits', () => {
    gateway.resetRateLimits('any-id');
  });
});
