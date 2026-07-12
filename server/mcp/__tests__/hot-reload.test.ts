import { describe, test, expect } from 'bun:test';
import { isHotReloadRunning } from '../hot-reload';

describe('MCP Hot Reload', () => {
  describe('isHotReloadRunning', () => {
    test('returns false initially', () => {
      expect(isHotReloadRunning()).toBe(false);
    });
  });
});
