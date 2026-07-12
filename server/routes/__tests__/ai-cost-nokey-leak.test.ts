import { describe, it, expect, beforeAll, afterAll, afterEach } from 'bun:test';
import { join } from 'path';
import { rmSync, mkdirSync } from 'fs';
import { setDataDirOverride, getDataDir, removeCustomProvider, readCustomProviders } from '../../config';
import { initKeystore, hasProviderKey, deleteProviderKey } from '../../keystore';
import { unregisterProvider } from '../../ai/router';

const TEST_ROOT = join('/tmp', '.business-os-test-aicost-success');
const DATA_DIR = join(TEST_ROOT, '.business-os');

beforeAll(() => {
  rmSync(TEST_ROOT, { recursive: true, force: true });
  setDataDirOverride(DATA_DIR);
  mkdirSync(getDataDir(), { recursive: true });
  mkdirSync(join(getDataDir(), 'keys'), { recursive: true });
  mkdirSync(join(getDataDir(), 'config'), { recursive: true });
  initKeystore(join(getDataDir(), 'keys'));
});

afterEach(() => {
  try {
    unregisterProvider('goodprovider');
  } catch {
    /* ignore */
  }
  try {
    removeCustomProvider('goodprovider');
  } catch {
    /* ignore */
  }
  try {
    deleteProviderKey('goodprovider');
  } catch {
    /* ignore */
  }
});

afterAll(() => {
  try {
    rmSync(TEST_ROOT, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
});

describe('P0-D#8 ai-cost /providers — response never echoes the API key', () => {
  it('best case: successful registration stores the key but the response body omits it', async () => {
    const { default: app } = await import('../ai-cost');

    const payload = JSON.stringify({
      name: 'goodprovider',
      baseUrl: 'https://ok.test/v1',
      apiKey: 'sk-good-key-must-stay-secret',
    });
    const res = await app.request('/providers', {
      method: 'POST',
      body: payload,
      headers: { 'content-type': 'application/json' },
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('registered');
    expect(body.name).toBe('goodprovider');
    // The secret must never be returned to the caller.
    expect(JSON.stringify(body)).not.toContain('sk-good-key');

    // Key is persisted (encrypted at rest) and the provider config is recorded without the key.
    expect(hasProviderKey('goodprovider')).toBe(true);
    const stored = readCustomProviders().find((p: any) => p.name === 'goodprovider');
    expect(stored).toBeTruthy();
    expect(JSON.stringify(stored)).not.toContain('sk-good-key');
  });
});
