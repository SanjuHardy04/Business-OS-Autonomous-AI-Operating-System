import { describe, test, expect, beforeEach } from 'bun:test';
import { ServiceRegistry, serviceRegistry } from '../service-registry';

describe('ServiceRegistry', () => {
  let registry: ServiceRegistry;

  beforeEach(() => {
    registry = new ServiceRegistry();
  });

  const sampleInput = () => ({
    agentId: 'agent-alpha',
    name: 'Alpha Service',
    capabilities: ['inference', 'embedding'],
    url: 'http://localhost:3001',
    department: 'ai-core',
  });

  test('register creates a service record with generated id', () => {
    const record = registry.register(sampleInput());
    expect(record.id).toBeDefined();
    expect(record.id.startsWith('svc_')).toBe(true);
    expect(record.agentId).toBe('agent-alpha');
    expect(record.name).toBe('Alpha Service');
    expect(record.capabilities).toEqual(['inference', 'embedding']);
    expect(record.status).toBe('active');
    expect(record.url).toBe('http://localhost:3001');
    expect(record.department).toBe('ai-core');
    expect(record.lastHeartbeat).toBeDefined();
    expect(record.registeredAt).toBeDefined();
  });

  test('register accepts optional fields', () => {
    const record = registry.register({
      agentId: 'agent-beta',
      name: 'Beta Service',
      url: 'http://localhost:3002',
      healthEndpoint: '/health',
      metadata: { version: '1.0' },
      status: 'degraded',
    });
    expect(record.healthEndpoint).toBe('/health');
    expect(record.metadata).toEqual({ version: '1.0' });
    expect(record.status).toBe('degraded');
    expect(record.capabilities).toEqual([]);
  });

  test('get returns undefined for unknown id', () => {
    expect(registry.get('nonexistent')).toBeUndefined();
  });

  test('get returns the record after registration', () => {
    const record = registry.register(sampleInput());
    const found = registry.get(record.id);
    expect(found).toBeDefined();
    expect(found!.id).toBe(record.id);
  });

  test('deregister removes a service and returns true', () => {
    const record = registry.register(sampleInput());
    expect(registry.deregister(record.id)).toBe(true);
    expect(registry.get(record.id)).toBeUndefined();
  });

  test('deregister returns false for unknown id', () => {
    expect(registry.deregister('nonexistent')).toBe(false);
  });

  test('list returns all registered services', () => {
    expect(registry.list()).toHaveLength(0);
    registry.register(sampleInput());
    registry.register({ agentId: 'agent-beta', name: 'Beta', url: 'http://localhost:3002' });
    expect(registry.list()).toHaveLength(2);
  });

  test('search filters by capability', () => {
    registry.register(sampleInput());
    registry.register({ agentId: 'agent-beta', name: 'Beta', url: 'http://localhost:3002', capabilities: ['search'] });
    const results = registry.search({ capability: 'inference' });
    expect(results).toHaveLength(1);
    expect(results[0].agentId).toBe('agent-alpha');
  });

  test('search filters by status', () => {
    registry.register(sampleInput());
    registry.register({ agentId: 'agent-beta', name: 'Beta', url: 'http://localhost:3002', status: 'inactive' });
    const results = registry.search({ status: 'inactive' });
    expect(results).toHaveLength(1);
    expect(results[0].agentId).toBe('agent-beta');
  });

  test('search filters by department', () => {
    registry.register(sampleInput());
    registry.register({ agentId: 'agent-beta', name: 'Beta', url: 'http://localhost:3002', department: 'search' });
    const results = registry.search({ department: 'ai-core' });
    expect(results).toHaveLength(1);
    expect(results[0].agentId).toBe('agent-alpha');
  });

  test('search filters by agentId', () => {
    registry.register(sampleInput());
    registry.register({ agentId: 'agent-beta', name: 'Beta', url: 'http://localhost:3002' });
    const results = registry.search({ agentId: 'agent-beta' });
    expect(results).toHaveLength(1);
    expect(results[0].name).toBe('Beta');
  });

  test('search combines multiple filters', () => {
    registry.register(sampleInput());
    const results = registry.search({ capability: 'embedding', department: 'ai-core', status: 'active' });
    expect(results).toHaveLength(1);
  });

  test('update modifies specified fields only', () => {
    const record = registry.register(sampleInput());
    const updated = registry.update(record.id, { name: 'Updated Alpha', status: 'maintenance' });
    expect(updated).toBeDefined();
    expect(updated!.name).toBe('Updated Alpha');
    expect(updated!.status).toBe('maintenance');
    expect(updated!.url).toBe(record.url);
    expect(updated!.agentId).toBe(record.agentId);
  });

  test('update returns undefined for unknown id', () => {
    expect(registry.update('nonexistent', { name: 'x' })).toBeUndefined();
  });

  test('updateHeartbeat refreshes the timestamp', async () => {
    const record = registry.register(sampleInput());
    await new Promise((r) => setTimeout(r, 5));
    const updated = registry.updateHeartbeat(record.id);
    expect(updated).toBeDefined();
    expect(updated!.lastHeartbeat).not.toBe(record.lastHeartbeat);
  });

  test('updateHeartbeat returns undefined for unknown id', () => {
    expect(registry.updateHeartbeat('nonexistent')).toBeUndefined();
  });

  test('getStats returns correct counts', () => {
    expect(registry.getStats().total).toBe(0);
    registry.register(sampleInput());
    registry.register({ agentId: 'a', name: 'a', url: 'u1', status: 'inactive' });
    registry.register({ agentId: 'b', name: 'b', url: 'u2', status: 'degraded' });
    registry.register({ agentId: 'c', name: 'c', url: 'u3', status: 'maintenance' });
    const stats = registry.getStats();
    expect(stats.total).toBe(4);
    expect(stats.active).toBe(1);
    expect(stats.inactive).toBe(1);
    expect(stats.degraded).toBe(1);
    expect(stats.maintenance).toBe(1);
    expect(stats.byDepartment['ai-core']).toBe(1);
    expect(stats.totalCapabilities).toBe(2);
  });

  test('health returns healthy when few stale services', () => {
    const record = registry.register(sampleInput());
    registry.updateHeartbeat(record.id);
    const h = registry.health();
    expect(h.status).toBe('healthy');
    expect(h.serviceCount).toBe(1);
  });

  test('exportData returns all records', () => {
    registry.register(sampleInput());
    registry.register({ agentId: 'b', name: 'b', url: 'u' });
    expect(registry.exportData()).toHaveLength(2);
  });

  test('importData loads records and returns count', () => {
    const records = [
      { id: 'svc_imported_1', agentId: 'a', name: 'A', capabilities: [], status: 'active' as const, url: 'u', registeredAt: new Date().toISOString() },
      { id: 'svc_imported_2', agentId: 'b', name: 'B', capabilities: [], status: 'active' as const, url: 'u', registeredAt: new Date().toISOString() },
    ];
    const count = registry.importData(records);
    expect(count).toBe(2);
    expect(registry.list()).toHaveLength(2);
  });

  test('importData skips records without id', () => {
    const records = [
      { id: '', agentId: 'a', name: 'A', capabilities: [], status: 'active' as const, url: 'u', registeredAt: new Date().toISOString() },
    ];
    expect(registry.importData(records)).toBe(0);
  });

  test('singleton is defined', () => {
    expect(serviceRegistry).toBeDefined();
    expect(serviceRegistry).toBeInstanceOf(ServiceRegistry);
  });
});
