import { describe, test, expect, afterAll } from 'bun:test';
import { isConnected, getConnectedServers, getConnectionCount, disconnectAll } from '../client';

describe('MCP Client', () => {
  afterAll(async () => {
    await disconnectAll();
  });

  describe('isConnected', () => {
    test('returns false for unknown server', () => {
      expect(isConnected('nonexistent')).toBe(false);
    });
  });

  describe('getConnectedServers', () => {
    test('returns empty array when nothing connected', () => {
      expect(getConnectedServers()).toEqual([]);
    });
  });

  describe('getConnectionCount', () => {
    test('returns 0 when nothing connected', () => {
      expect(getConnectionCount()).toBe(0);
    });
  });

  describe('disconnectAll', () => {
    test('does not throw when nothing connected', async () => {
      await disconnectAll();
      expect(getConnectionCount()).toBe(0);
    });
  });
});
