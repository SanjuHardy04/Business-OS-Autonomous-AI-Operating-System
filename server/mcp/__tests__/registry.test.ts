import { describe, test, expect, afterAll } from 'bun:test';
import { disconnectAll } from '../client';
import { stopHealthChecks, getRegistryHealth } from '../registry';

describe('MCP Registry', () => {
  afterAll(async () => {
    stopHealthChecks();
    await disconnectAll();
  });

  describe('getRegistryHealth', () => {
    test('returns health object with expected keys', () => {
      const health = getRegistryHealth();
      expect(health).toHaveProperty('connectedCount');
      expect(health).toHaveProperty('connectedServers');
      expect(health).toHaveProperty('healthCheckRunning');
    });
  });

  describe('stopHealthChecks', () => {
    test('can be called multiple times without error', () => {
      stopHealthChecks();
      stopHealthChecks();
      const health = getRegistryHealth();
      expect(health.healthCheckRunning).toBe(false);
    });
  });
});
