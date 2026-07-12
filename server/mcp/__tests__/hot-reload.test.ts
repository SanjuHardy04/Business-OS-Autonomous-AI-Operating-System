import { describe, test, expect, beforeAll } from 'bun:test';
import { isHotReloadRunning, stopHotReload } from '../hot-reload';

describe('MCP Hot Reload', () => {
  beforeAll(() => {
    if (isHotReloadRunning()) stopHotReload();
  });

  describe('isHotReloadRunning', () => {
    test('returns false initially', () => {
      expect(isHotReloadRunning()).toBe(false);
    });
  });
});
