import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { Hono } from 'hono';
import { saasGateway } from '../../saas-bridge';
import type { SaaSAdapter } from '../../saas-bridge';
import type { SaaSAuthConfig } from '../../saas-bridge/types';
import saasBridgeRoutes from '../saas-bridge';

const TEST_API_KEY: SaaSAuthConfig = {
  type: 'api_key',
  apiKey: 'test-key',
  headerName: 'Authorization',
  headerTemplate: 'Bearer {apiKey}',
};

class MockSaaSAdapter implements SaaSAdapter {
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
    if (this.toolShouldFail) return { success: false, error: 'Tool execution failed' };
    return { success: true, content: { result: `executed ${toolName}`, args } };
  }
}

function createApp() {
  const app = new Hono();
  app.route('/api/saas-bridge', saasBridgeRoutes);
  return app;
}

let mockAdapter: MockSaaSAdapter;

describe('SaaS Bridge Routes', () => {
  let app: Hono;

  beforeEach(() => {
    mockAdapter = new MockSaaSAdapter();
    saasGateway.registerAdapter(mockAdapter);
    app = createApp();
  });

  afterEach(() => {
    const connectors = saasGateway.listConnectors();
    for (const c of connectors) {
      saasGateway.deleteConnector(c.id);
    }
    saasGateway.unregisterAdapter('mock-service');
  });

  describe('Dashboard & Health', () => {
    it('GET /api/saas-bridge returns stats', async () => {
      const res = await app.request('/api/saas-bridge');
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.totalAdapters).toBe(4);
      expect(body.totalConnectors).toBe(0);
      expect(body.toolsAvailable).toBe(12);
    });

    it('GET /api/saas-bridge/health returns health', async () => {
      const res = await app.request('/api/saas-bridge/health');
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.ok).toBe(true);
    });
  });

  describe('Adapters', () => {
    it('GET /api/saas-bridge/adapters lists registered adapters', async () => {
      const res = await app.request('/api/saas-bridge/adapters');
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toHaveLength(4);
      expect(body.map((a: any) => a.id)).toContain('mock-service');
      expect(body.find((a: any) => a.id === 'mock-service').name).toBe('Mock Service');
    });
  });

  describe('Connector CRUD', () => {
    it('POST /api/saas-bridge/connectors creates a connector', async () => {
      const res = await app.request('/api/saas-bridge/connectors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Test Connector', adapterType: 'mock-service', auth: TEST_API_KEY }),
      });
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.name).toBe('Test Connector');
      expect(body.id).toBeDefined();
      expect(body.status).toBe('disconnected');
    });

    it('POST /api/saas-bridge/connectors returns 400 for missing body', async () => {
      const res = await app.request('/api/saas-bridge/connectors', { method: 'POST' });
      expect(res.status).toBe(400);
    });

    it('POST /api/saas-bridge/connectors returns 400 for unknown adapter', async () => {
      const res = await app.request('/api/saas-bridge/connectors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Bad', adapterType: 'unknown', auth: TEST_API_KEY }),
      });
      expect(res.status).toBe(400);
    });

    it('GET /api/saas-bridge/connectors lists all connectors', async () => {
      await app.request('/api/saas-bridge/connectors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'A', adapterType: 'mock-service', auth: TEST_API_KEY }),
      });
      await app.request('/api/saas-bridge/connectors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'B', adapterType: 'mock-service', auth: TEST_API_KEY }),
      });
      const res = await app.request('/api/saas-bridge/connectors');
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toHaveLength(2);
    });

    it('GET /api/saas-bridge/connectors?adapterType= filters', async () => {
      await app.request('/api/saas-bridge/connectors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'A', adapterType: 'mock-service', auth: TEST_API_KEY }),
      });
      const res = await app.request('/api/saas-bridge/connectors?adapterType=mock-service');
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toHaveLength(1);
    });

    it('GET /api/saas-bridge/connectors/:id returns connector by id', async () => {
      const create = await app.request('/api/saas-bridge/connectors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'ByID', adapterType: 'mock-service', auth: TEST_API_KEY }),
      });
      const created = await create.json();
      const res = await app.request(`/api/saas-bridge/connectors/${created.id}`);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.name).toBe('ByID');
    });

    it('GET /api/saas-bridge/connectors/:id returns 404 for unknown', async () => {
      const res = await app.request('/api/saas-bridge/connectors/nonexistent');
      expect(res.status).toBe(404);
    });

    it('PUT /api/saas-bridge/connectors/:id updates a connector', async () => {
      const create = await app.request('/api/saas-bridge/connectors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Original', adapterType: 'mock-service', auth: TEST_API_KEY }),
      });
      const created = await create.json();
      const res = await app.request(`/api/saas-bridge/connectors/${created.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Updated' }),
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.name).toBe('Updated');
    });

    it('PUT /api/saas-bridge/connectors/:id returns 400 for missing body', async () => {
      const res = await app.request('/api/saas-bridge/connectors/some-id', { method: 'PUT' });
      expect(res.status).toBe(400);
    });

    it('PUT /api/saas-bridge/connectors/:id returns 404 for unknown', async () => {
      const res = await app.request('/api/saas-bridge/connectors/nonexistent', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Nope' }),
      });
      expect(res.status).toBe(404);
    });

    it('DELETE /api/saas-bridge/connectors/:id deletes a connector', async () => {
      const create = await app.request('/api/saas-bridge/connectors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'ToDelete', adapterType: 'mock-service', auth: TEST_API_KEY }),
      });
      const created = await create.json();
      const res = await app.request(`/api/saas-bridge/connectors/${created.id}`, { method: 'DELETE' });
      expect(res.status).toBe(200);
      expect((await res.json()).success).toBe(true);
    });

    it('DELETE /api/saas-bridge/connectors/:id returns 404 for unknown', async () => {
      const res = await app.request('/api/saas-bridge/connectors/nonexistent', { method: 'DELETE' });
      expect(res.status).toBe(404);
    });
  });

  describe('Connect / Disconnect', () => {
    it('POST /api/saas-bridge/connectors/:id/connect connects', async () => {
      const create = await app.request('/api/saas-bridge/connectors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'C', adapterType: 'mock-service', auth: TEST_API_KEY }),
      });
      const created = await create.json();
      const res = await app.request(`/api/saas-bridge/connectors/${created.id}/connect`, { method: 'POST' });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.status).toBe('connected');
    });

    it('POST /api/saas-bridge/connectors/:id/connect returns 400 on failure', async () => {
      mockAdapter.connectShouldFail = true;
      const create = await app.request('/api/saas-bridge/connectors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Fail', adapterType: 'mock-service', auth: TEST_API_KEY }),
      });
      const created = await create.json();
      const res = await app.request(`/api/saas-bridge/connectors/${created.id}/connect`, { method: 'POST' });
      expect(res.status).toBe(400);
    });

    it('POST /api/saas-bridge/connectors/:id/disconnect disconnects', async () => {
      const create = await app.request('/api/saas-bridge/connectors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'D', adapterType: 'mock-service', auth: TEST_API_KEY }),
      });
      const created = await create.json();
      await app.request(`/api/saas-bridge/connectors/${created.id}/connect`, { method: 'POST' });
      const res = await app.request(`/api/saas-bridge/connectors/${created.id}/disconnect`, { method: 'POST' });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.status).toBe('disconnected');
    });

    it('POST /api/saas-bridge/connectors/:id/disconnect returns 404 for unknown', async () => {
      const res = await app.request('/api/saas-bridge/connectors/nonexistent/disconnect', { method: 'POST' });
      expect(res.status).toBe(404);
    });
  });

  describe('Tool Call', () => {
    it('POST /api/saas-bridge/call executes a tool', async () => {
      const create = await app.request('/api/saas-bridge/connectors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Exec', adapterType: 'mock-service', auth: TEST_API_KEY }),
      });
      const created = await create.json();
      await app.request(`/api/saas-bridge/connectors/${created.id}/connect`, { method: 'POST' });
      const res = await app.request('/api/saas-bridge/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connectorId: created.id, toolName: 'ping', args: { message: 'hello' } }),
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.content).toBeDefined();
    });

    it('POST /api/saas-bridge/call returns 400 for missing body', async () => {
      const res = await app.request('/api/saas-bridge/call', { method: 'POST' });
      expect(res.status).toBe(400);
    });

    it('POST /api/saas-bridge/call returns 400 for missing connectorId', async () => {
      const res = await app.request('/api/saas-bridge/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ toolName: 'ping' }),
      });
      expect(res.status).toBe(400);
    });

    it('POST /api/saas-bridge/call returns 400 for missing toolName', async () => {
      const res = await app.request('/api/saas-bridge/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connectorId: 'some-id' }),
      });
      expect(res.status).toBe(400);
    });

    it('POST /api/saas-bridge/call returns 400 on tool failure', async () => {
      mockAdapter.toolShouldFail = true;
      const create = await app.request('/api/saas-bridge/connectors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Fail', adapterType: 'mock-service', auth: TEST_API_KEY }),
      });
      const created = await create.json();
      await app.request(`/api/saas-bridge/connectors/${created.id}/connect`, { method: 'POST' });
      const res = await app.request('/api/saas-bridge/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connectorId: created.id, toolName: 'ping', args: {} }),
      });
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.success).toBe(false);
    });
  });

  describe('Tool Discovery', () => {
    it('GET /api/saas-bridge/tools lists all tools', async () => {
      const res = await app.request('/api/saas-bridge/tools');
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toHaveLength(12);
    });

    it('GET /api/saas-bridge/tools?connectorId= filters by connector', async () => {
      const create = await app.request('/api/saas-bridge/connectors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Disc', adapterType: 'mock-service', auth: TEST_API_KEY }),
      });
      const created = await create.json();
      const res = await app.request(`/api/saas-bridge/tools?connectorId=${created.id}`);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toHaveLength(2);
    });
  });

  describe('Management', () => {
    it('POST /api/saas-bridge/reset-limits/:id resets rate limits', async () => {
      const create = await app.request('/api/saas-bridge/connectors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'R', adapterType: 'mock-service', auth: TEST_API_KEY }),
      });
      const created = await create.json();
      const res = await app.request(`/api/saas-bridge/reset-limits/${created.id}`, { method: 'POST' });
      expect(res.status).toBe(200);
      expect((await res.json()).success).toBe(true);
    });

    it('POST /api/saas-bridge/reset-limits/:id returns 404 for unknown', async () => {
      const res = await app.request('/api/saas-bridge/reset-limits/nonexistent', { method: 'POST' });
      expect(res.status).toBe(404);
    });
  });
});
