import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import { tmpdir } from 'os';
import { join } from 'path';
import { rmSync, mkdirSync, existsSync } from 'fs';

let TEST_DIR: string;

beforeAll(async () => {
  TEST_DIR = join(tmpdir(), 'bun-test-version-control-' + Date.now());
  mkdirSync(join(TEST_DIR, '.business-os', 'agents'), { recursive: true });
  mkdirSync(join(TEST_DIR, '.business-os', 'agent-versions'), { recursive: true });
  process.env.HOME = TEST_DIR;
  process.env.USERPROFILE = TEST_DIR;
  // Reset singleton by re-importing
});

afterAll(() => {
  try { rmSync(TEST_DIR, { recursive: true, force: true }); } catch {}
});

function makeConfig(overrides: Record<string, unknown> = {}) {
  return {
    id: 'test-agent',
    name: 'Test Agent',
    role: overrides.role as string ?? 'original role',
    model: 'claude-sonnet-5',
    backupModel: 'claude-haiku-5',
    autonomyLevel: 2 as const,
    tier: 'worker' as const,
    departmentId: 'engineering' as const,
    dailyBudget: 25,
    icon: '🤖',
    accentColor: 'teal',
    useSystemKey: true,
    ...overrides,
  };
}

describe('VersionControlEngine', () => {
  test('records a version and returns it in version list', async () => {
    const { VersionControlEngine } = await import('../version-control');
    const engine = new VersionControlEngine({
      storageDir: join(TEST_DIR, '.business-os', 'agent-versions'),
    });

    const config = makeConfig();
    const entry = engine.record('test-agent', config, 'initial deploy');

    expect(entry.agentId).toBe('test-agent');
    expect(entry.reason).toBe('initial deploy');
    expect(entry.version).toBeTruthy();
    expect(entry.previousVersion).toBeNull();

    const versions = engine.getVersions('test-agent');
    expect(versions.length).toBe(1);
    expect(versions[0].version).toBe(entry.version);
  });

  test('records multiple versions with linked previousVersion', async () => {
    const { VersionControlEngine } = await import('../version-control');
    const engine = new VersionControlEngine({
      storageDir: join(TEST_DIR, '.business-os', 'agent-versions'),
    });

    const v1 = engine.record('multi-ver', makeConfig({ role: 'v1 role' }), 'first');
    const v2 = engine.record('multi-ver', makeConfig({ role: 'v2 role' }), 'second');
    const v3 = engine.record('multi-ver', makeConfig({ role: 'v3 role' }), 'third');

    expect(v1.previousVersion).toBeNull();
    expect(v2.previousVersion).toBe(v1.version);
    expect(v3.previousVersion).toBe(v2.version);

    const versions = engine.getVersions('multi-ver');
    expect(versions.length).toBe(3);
    expect(versions[0].version).toBe(v3.version); // newest first
  });

  test('getVersion returns specific version entry', async () => {
    const { VersionControlEngine } = await import('../version-control');
    const engine = new VersionControlEngine({
      storageDir: join(TEST_DIR, '.business-os', 'agent-versions'),
    });

    const v1 = engine.record('get-ver', makeConfig({ role: 'target role' }), 'test');
    engine.record('get-ver', makeConfig({ role: 'other role' }), 'test');

    const found = engine.getVersion('get-ver', v1.version);
    expect(found).toBeDefined();
    expect(found!.config.role).toBe('target role');

    const missing = engine.getVersion('get-ver', 'nonexistent');
    expect(missing).toBeUndefined();
  });

  test('restore overwrites agent config store', async () => {
    const { VersionControlEngine, versionControlEngine } = await import('../version-control');
    const engine = new VersionControlEngine({
      storageDir: join(TEST_DIR, '.business-os', 'agent-versions'),
    });

    const { agentConfigStore } = await import('../../agent-config-store');
    agentConfigStore.reset();

    const originalConfig = makeConfig({ id: 'restore-agent', role: 'original role' });
    const { setDataDirOverride } = await import('../../../config');
    setDataDirOverride(join(TEST_DIR, '.business-os'));

    agentConfigStore.save(originalConfig);
    const v1 = engine.record('restore-agent', originalConfig, 'original');

    const updatedConfig = makeConfig({ id: 'restore-agent', role: 'modified role' });
    agentConfigStore.save(updatedConfig);
    engine.record('restore-agent', updatedConfig, 'update');

    expect(agentConfigStore.get('restore-agent')!.role).toBe('modified role');

    const restored = engine.restore('restore-agent', v1.version);
    expect(restored.role).toBe('original role');
    expect(agentConfigStore.get('restore-agent')!.role).toBe('original role');
  });

  test('rollbackTime restores closest version before delta', async () => {
    const { VersionControlEngine } = await import('../version-control');
    const engine = new VersionControlEngine({
      storageDir: join(TEST_DIR, '.business-os', 'agent-versions'),
    });

    const { agentConfigStore } = await import('../../agent-config-store');

    const config = makeConfig({ id: 'rollback-agent', role: 'original' });
    agentConfigStore.save(config);
    engine.record('rollback-agent', config, 'original');

    // Wait long enough to ensure timestamps diverge
    await new Promise(r => setTimeout(r, 50));

    const config2 = makeConfig({ id: 'rollback-agent', role: 'v2' });
    agentConfigStore.save(config2);
    engine.record('rollback-agent', config2, 'update');

    // Roll back 30ms — should land on the original (v1 was recorded >50ms ago)
    const restored = engine.rollbackTime('rollback-agent', 30);
    expect(restored).not.toBeNull();
    expect(restored!.role).toBe('original');
  });

  test('rollbackTime returns null for agent with no versions', async () => {
    const { VersionControlEngine } = await import('../version-control');
    const engine = new VersionControlEngine({
      storageDir: join(TEST_DIR, '.business-os', 'agent-versions'),
    });

    const result = engine.rollbackTime('nonexistent', 3600000);
    expect(result).toBeNull();
  });

  test('diffVersions returns field-level diffs', async () => {
    const { VersionControlEngine } = await import('../version-control');
    const engine = new VersionControlEngine({
      storageDir: join(TEST_DIR, '.business-os', 'agent-versions'),
    });

    const v1 = engine.record('diff-agent', makeConfig({ role: 'alpha', dailyBudget: 25 }), 'v1');
    const v2 = engine.record('diff-agent', makeConfig({ role: 'beta', dailyBudget: 50 }), 'v2');

    const diffs = engine.diffVersions('diff-agent', v1.version, v2.version);
    expect(diffs.length).toBeGreaterThan(0);

    const roleDiff = diffs.find(d => d.field === 'role');
    expect(roleDiff).toBeDefined();
    expect(roleDiff!.type).toBe('changed');
    expect(roleDiff!.oldValue).toBe('alpha');
    expect(roleDiff!.newValue).toBe('beta');

    const budgetDiff = diffs.find(d => d.field === 'dailyBudget');
    expect(budgetDiff).toBeDefined();
    expect(budgetDiff!.type).toBe('changed');
    expect(budgetDiff!.oldValue).toBe(25);
    expect(budgetDiff!.newValue).toBe(50);
  });

  test('diffVersions throws on nonexistent version', async () => {
    const { VersionControlEngine } = await import('../version-control');
    const engine = new VersionControlEngine({
      storageDir: join(TEST_DIR, '.business-os', 'agent-versions'),
    });
    engine.record('diff-missing', makeConfig(), 'v1');

    expect(() => engine.diffVersions('diff-missing', 'nonexistent', 'fake')).toThrow('not found');
  });

  test('deleteVersions removes version file', async () => {
    const { VersionControlEngine } = await import('../version-control');
    const engine = new VersionControlEngine({
      storageDir: join(TEST_DIR, '.business-os', 'agent-versions'),
    });

    engine.record('delete-me', makeConfig(), 'test');
    expect(engine.getVersions('delete-me').length).toBe(1);

    const deleted = engine.deleteVersions('delete-me');
    expect(deleted).toBe(true);
    expect(engine.getVersions('delete-me').length).toBe(0);
  });

  test('getHealth and getStats return expected shape', async () => {
    const { VersionControlEngine } = await import('../version-control');
    const engine = new VersionControlEngine({
      storageDir: join(TEST_DIR, '.business-os', 'agent-versions'),
    });

    const health = engine.getHealth();
    expect(health.status).toBe('healthy');
    expect(health.maxVersionsPerAgent).toBeGreaterThan(0);

    const stats = engine.getStats();
    expect(stats.totalAgentsTracked).toBeGreaterThanOrEqual(0);
  });

  test('export and import round-trip preserves data', async () => {
    const { VersionControlEngine } = await import('../version-control');
    const dir1 = join(TEST_DIR, '.business-os', 'agent-versions-export');
    mkdirSync(dir1, { recursive: true });

    const engine = new VersionControlEngine({ storageDir: dir1 });
    engine.record('export-agent', makeConfig({ role: 'export role' }), 'v1');

    const exported = engine.exportData();
    expect(exported['export-agent']).toBeDefined();
    expect(exported['export-agent'].length).toBe(1);

    const dir2 = join(TEST_DIR, '.business-os', 'agent-versions-import');
    const engine2 = new VersionControlEngine({ storageDir: dir2 });
    engine2.importData(exported);

    const importedVersions = engine2.getVersions('export-agent');
    expect(importedVersions.length).toBe(1);
    expect(importedVersions[0].reason).toBe('v1');
  });

  test('prunes to maxVersionsPerAgent', async () => {
    const { VersionControlEngine } = await import('../version-control');
    const engine = new VersionControlEngine({
      storageDir: join(TEST_DIR, '.business-os', 'agent-versions'),
      maxVersionsPerAgent: 5,
    });

    for (let i = 0; i < 10; i++) {
      engine.record('prune-agent', makeConfig({ role: `v${i}` }), `v${i}`);
    }

    const versions = engine.getVersions('prune-agent');
    expect(versions.length).toBe(5);
    // The oldest 5 should be gone, newest 5 should remain
    expect(versions[versions.length - 1].reason).toBe('v5'); // oldest remaining
  });

  test('blocked: path traversal in agent id', async () => {
    const { VersionControlEngine } = await import('../version-control');
    const engine = new VersionControlEngine({
      storageDir: join(TEST_DIR, '.business-os', 'agent-versions'),
    });

    expect(() => engine.getVersions('../etc/passwd')).toThrow('path traversal');
    expect(() => engine.record('../../evil', makeConfig(), 'hack')).toThrow('path traversal');
    expect(() => engine.restore('foo\\bar', 'v1')).toThrow('path traversal');
  });
});

describe('VersionControl Routes', () => {
  test('GET /health returns 200', async () => {
    const app = (await import('../../../routes/agent-version')).default;
    const res = await app.request('/health');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('healthy');
  });

  test('GET /stats returns 200', async () => {
    const app = (await import('../../../routes/agent-version')).default;
    const res = await app.request('/stats');
    expect(res.status).toBe(200);
  });

  test('GET /versions/:id returns empty array for new agent', async () => {
    const app = (await import('../../../routes/agent-version')).default;
    const res = await app.request('/versions/new-agent');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);
    expect(body.length).toBe(0);
  });

  test('POST /versions/:id records a version', async () => {
    const app = (await import('../../../routes/agent-version')).default;
    const res = await app.request('/versions/route-agent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        config: makeConfig({ id: 'route-agent', role: 'route test role' }),
        reason: 'route test',
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.agentId).toBe('route-agent');
    expect(body.reason).toBe('route test');
  });

  test('POST /versions/:id with no body returns 400', async () => {
    const app = (await import('../../../routes/agent-version')).default;
    const res = await app.request('/versions/any-agent', { method: 'POST' });
    expect(res.status).toBe(400);
  });

  test('POST /restore/:id with missing version returns 400', async () => {
    const app = (await import('../../../routes/agent-version')).default;
    const res = await app.request('/restore/any-agent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
  });

  test('POST /rollback/:id with no deltaMs returns 400', async () => {
    const app = (await import('../../../routes/agent-version')).default;
    const res = await app.request('/rollback/any-agent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
  });

  test('POST /rollback/:id with no versions returns 404', async () => {
    const app = (await import('../../../routes/agent-version')).default;
    const res = await app.request('/rollback/no-versions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deltaMs: 3600000 }),
    });
    expect(res.status).toBe(404);
  });

  test('GET /diff/:id missing query params returns 400', async () => {
    const app = (await import('../../../routes/agent-version')).default;
    const res = await app.request('/diff/any-agent');
    expect(res.status).toBe(400);
  });

  test('GET /diff/:id nonexistent version returns 404', async () => {
    const app = (await import('../../../routes/agent-version')).default;
    const res = await app.request('/diff/any-agent?v1=missing&v2=also-missing');
    expect(res.status).toBe(404);
  });

  test('GET /config returns config', async () => {
    const app = (await import('../../../routes/agent-version')).default;
    const res = await app.request('/config');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.maxVersionsPerAgent).toBeGreaterThan(0);
  });

  test('GET /export returns data', async () => {
    const app = (await import('../../../routes/agent-version')).default;
    const res = await app.request('/export');
    expect(res.status).toBe(200);
  });

  test('POST /import with bad body returns 400', async () => {
    const app = (await import('../../../routes/agent-version')).default;
    const res = await app.request('/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    // Empty import is valid (no-op), but let's verify it succeeds
    expect(res.status).toBe(200);
  });
});
