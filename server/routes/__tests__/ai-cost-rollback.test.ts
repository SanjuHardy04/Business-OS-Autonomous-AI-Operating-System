import { describe, it, expect, beforeAll, afterAll, mock, vi } from 'bun:test';
import { join } from 'path';
import { rmSync, mkdirSync } from 'fs';
import { setDataDirOverride, getDataDir, readCustomProviders } from '../../config';
import { initKeystore, hasProviderKey } from '../../keystore';

const TEST_ROOT = join('/tmp', '.business-os-test-aicost-rollback');
const DATA_DIR = join(TEST_ROOT, '.business-os');

beforeAll(() => {
  rmSync(TEST_ROOT, { recursive: true, force: true });
  setDataDirOverride(DATA_DIR);
  mkdirSync(getDataDir(), { recursive: true });
  mkdirSync(join(getDataDir(), 'keys'), { recursive: true });
  initKeystore(join(getDataDir(), 'keys'));
});

afterAll(() => {
  try {
    rmSync(TEST_ROOT, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
});

describe('P0-D#8 ai-cost /providers — rollback on registration failure', () => {
  it('worst case: failing provider init rolls back the stored key and never leaks it', async () => {
    mock.module('../ai/router', () => ({
      registerProvider: () => {
        throw new Error('provider init rejected by upstream');
      },
      unregisterProvider: vi.fn(),
      getRegisteredProviders: vi.fn(() => []),
    }));

    const { default: app } = await import('../ai-cost');

    const payload = JSON.stringify({
      name: 'badprovider',
      baseUrl: 'https://x.test/v1',
      apiKey: 'sk-secret-should-not-persist',
    });
    const res = await app.request('/providers', {
      method: 'POST',
      body: payload,
      headers: { 'content-type': 'application/json' },
    });

    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toContain('Provider registration failed');
    expect(body.error).not.toContain('sk-secret');

    // Rollback must remove the key + custom provider entry so we don't leave a dangling secret.
    expect(hasProviderKey('badprovider')).toBe(false);
    expect(readCustomProviders().some((p: any) => p.name === 'badprovider')).toBe(false);
  });
});
