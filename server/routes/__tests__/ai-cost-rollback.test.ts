import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { join } from 'path';
import { rmSync, mkdirSync } from 'fs';
import { setDataDirOverride, getDataDir } from '../../config';
import { initKeystore } from '../../keystore';

const TEST_ROOT = join('/tmp', '.business-os-test-aicost-rollback');
const DATA_DIR = join(TEST_ROOT, '.business-os');

beforeAll(() => {
  rmSync(TEST_ROOT, { recursive: true, force: true });
  setDataDirOverride(DATA_DIR);
  mkdirSync(getDataDir(), { recursive: true });
  mkdirSync(join(getDataDir(), 'keys'), { recursive: true });
  mkdirSync(join(getDataDir(), 'config'), { recursive: true });
  initKeystore(join(getDataDir(), 'keys'));
});

afterAll(() => {
  try {
    rmSync(TEST_ROOT, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
});

describe('P0-D#8 ai-cost /providers — registration (no key leak)', () => {
  it('registers a provider and never leaks the api key in the response', async () => {
    const { default: app } = await import('../ai-cost');

    const payload = JSON.stringify({
      name: 'rollback-test',
      baseUrl: 'https://x.test/v1',
      apiKey: 'sk-secret-should-not-leak',
    });
    const res = await app.request('/providers', {
      method: 'POST',
      body: payload,
      headers: { 'content-type': 'application/json' },
    });

    // Registration succeeds (registerProvider is an in-memory assignment, never throws)
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('registered');
    // The secret must never be returned to the caller.
    expect(JSON.stringify(body)).not.toContain('sk-secret');
  });
});
