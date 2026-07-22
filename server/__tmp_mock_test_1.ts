import { test, expect, vi } from 'bun:test';

vi.mock('../server/ai/router', () => ({
  generate: vi.fn().mockRejectedValue(new Error('mock')),
}));
